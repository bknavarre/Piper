import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot, runTransaction, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { FREE_RECIPE_LIMIT, LIMITS, monthKey, PaidPlan, Plan, ProReason } from '../lib/plans';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { deviceInfo } from '../lib/deviceInfo';
import { configurePurchases, getStoreEntitlement, logoutPurchases, PURCHASES_CHANGED, StoreEntitlement } from '../lib/purchases';
import PaywallModal from '../components/PaywallModal';
import { historyDepth, pushSheet, replaceSheet, sheetParam } from '../navigation';

export type Source = 'none' | 'apple' | 'comp' | 'beta' | 'family';
export type AiGate = 'ok' | 'limit' | 'signin';

export type ProState = {
  user: User | null;
  loading: boolean;
  plan: Plan;
  isPro: boolean;
  source: Source;
  expiresAt: Date | null;
  isFamilyOwner: boolean;
  isFamilyMember: boolean;
  householdId: string | null;
  aiUsed: number; aiLimit: number; aiRemaining: number;
  recipeLimit: number;
  recipeCounts: { active: number; archived: number };
  keepOpen: boolean;
};

type Ctx = ProState & {
  openPaywall: (reason?: ProReason, plan?: PaidPlan) => void;
  /** App reports how many recipes are active / archived (from its own recipe state). */
  reportRecipes: (active: number, archived: number) => void;
  /** App reports the optional My Account display name (prefs.name) so the
      admin list can show it; email sign-up never sets Firebase displayName. */
  reportDisplayName: (name: string) => void;
  openKeepPicker: () => void;
  closeKeepPicker: (dismiss: boolean) => void;
  /** true = allowed. Otherwise opens the paywall. */
  guardRecipeAdd: (currentActiveCount: number, adding?: number) => boolean;
  guardFeature: (f: 'bulkImport' | 'socialImport') => boolean;
  /** Uses 1 AI action. 'limit' opens the paywall; 'signin' means no account. */
  consumeAi: () => Promise<AiGate>;
  /** Gives back 1 AI action when a request was rejected/failed with no result (e.g. rate limit). */
  refundAi: () => Promise<void>;
};

const ProCtx = createContext<Ctx | null>(null);

// Pass 24: all signed-in beta testers receive Piper Pro.
// Set to false when the beta-wide Pro period ends.
const BETA_PRO = false; // Pass 30: real App Store entitlements now control launch access.

const entActive = (e: any) => {
  if (!e || e.active !== true) return false;
  const exp = e.expiresAt instanceof Timestamp ? e.expiresAt.toDate() : null;
  return !exp || exp > new Date();
};

export function ProProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ownEnt, setOwnEnt] = useState<any>(null);
  const [storeEnt, setStoreEnt] = useState<StoreEntitlement>(null);
  const [ownLoaded, setOwnLoaded] = useState(false);
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [memLoaded, setMemLoaded] = useState(false);
  const [famEnt, setFamEnt] = useState<any>(null);
  const [aiUsed, setAiUsed] = useState(0);
  const [counts, setCounts] = useState({ active: 0, archived: 0 });
  // null = App has not reported yet (cloud prefs still loading); do not
  // blank a previously mirrored name in that window.
  const [reportedName, setReportedName] = useState<string | null>(null);
  // OS/platform/app version for the admin list (coarse only, no ids).
  const [device, setDevice] = useState(() => deviceInfo(
    Capacitor.isNativePlatform() ? Capacitor.getPlatform() : 'web',
    typeof navigator !== 'undefined' ? navigator.userAgent : ''));
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    App.getInfo().then(info => {
      if (info?.version) setDevice(d => (d.appVersion === info.version ? d : { ...d, appVersion: info.version }));
    }).catch(() => {});
  }, []);
  const [countsReady, setCountsReady] = useState(false);
  const [paywall, setPaywall] = useState<{ reason: ProReason; plan: PaidPlan } | null>(null);
  const [keepOpen, setKeepOpen] = useState(false);
  const [keepDismissed, setKeepDismissed] = useState(false);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  // Native iPhone: RevenueCat/StoreKit is authoritative immediately. The secure webhook mirrors
  // the same access to entitlements/{uid}, which is what the web app and family members read.
  useEffect(() => {
    let live = true;
    async function refresh() {
      if (!user) { setStoreEnt(null); await logoutPurchases(); return; }
      try { await configurePurchases(user); const e = await getStoreEntitlement(user); if (live) setStoreEnt(e); }
      catch (e) { console.warn('Piper subscription check skipped', e); if (live) setStoreEnt(null); }
    }
    void refresh();
    const onChanged = () => void refresh();
    window.addEventListener(PURCHASES_CHANGED, onChanged);
    document.addEventListener('visibilitychange', onChanged);
    return () => { live = false; window.removeEventListener(PURCHASES_CHANGED, onChanged); document.removeEventListener('visibilitychange', onChanged); };
  }, [user]);

  useEffect(() => {
    setOwnEnt(null); setHouseholdId(null); setAiUsed(0); setKeepDismissed(false); setKeepOpen(false); setCountsReady(false); setReportedName(null);
    if (!user) { setOwnLoaded(true); setMemLoaded(true); return; }
    setOwnLoaded(false); setMemLoaded(false);
    const subs = [
      onSnapshot(doc(db, 'entitlements', user.uid),
        s => { setOwnEnt(s.exists() ? s.data() : null); setOwnLoaded(true); },
        () => setOwnLoaded(true)),
      onSnapshot(doc(db, 'memberships', user.uid),
        s => { setHouseholdId(s.exists() ? (s.data().householdId as string) : null); setMemLoaded(true); },
        () => setMemLoaded(true)),
      onSnapshot(doc(db, 'users', user.uid, 'usage', monthKey()),
        s => setAiUsed((s.data()?.aiActions as number) ?? 0), () => {}),
    ];
    return () => subs.forEach(u => u());
  }, [user]);

  useEffect(() => {
    setFamEnt(null);
    if (!user || !householdId) return;
    return onSnapshot(doc(db, 'entitlements', householdId),
      s => setFamEnt(s.exists() ? s.data() : null), () => setFamEnt(null));
  }, [user, householdId]);

  const state = useMemo<ProState>(() => {
    const firestorePlan: PaidPlan | null = entActive(ownEnt) ? (ownEnt.plan === 'family' ? 'family' : 'pro') : null;
    const ownPlan: PaidPlan | null = storeEnt?.plan ?? firestorePlan;
    const viaFamily = !!householdId && entActive(famEnt) && famEnt.plan === 'family';
    const betaPro = BETA_PRO && !!user && !ownPlan && !viaFamily;
    const plan: Plan = ownPlan ?? (viaFamily ? 'family' : betaPro ? 'pro' : 'free');
    const expTs = storeEnt ? storeEnt.expiresAt : firestorePlan ? ownEnt.expiresAt : viaFamily ? famEnt.expiresAt : null;
    const aiLimit = LIMITS[plan].aiPerMonth;
    return {
      user, loading: !(ownLoaded && memLoaded), plan, isPro: plan !== 'free',
      source: ownPlan
       ? (storeEnt ? 'apple' : ((ownEnt.source as Source) ?? 'comp'))
       : viaFamily
        ? 'family'
        : betaPro
          ? 'beta'
          : 'none',
      expiresAt: expTs instanceof Date ? expTs : expTs instanceof Timestamp ? expTs.toDate() : null,
      isFamilyOwner: ownPlan === 'family',
      isFamilyMember: !ownPlan && viaFamily,
      householdId,
      aiUsed, aiLimit, aiRemaining: Math.max(aiLimit - aiUsed, 0),
      recipeLimit: LIMITS[plan].recipes, recipeCounts: counts, keepOpen,
    };
  }, [user, ownEnt, storeEnt, ownLoaded, memLoaded, householdId, famEnt, aiUsed, counts, keepOpen]);

  // Reporting mirror on members/{uid} (display only; access always comes from entitlements)
  // Name: prefer the optional My Account display name App reports
  // (prefs.name); Firebase displayName is blank for email sign-up.
  useEffect(() => {
    if (!user || state.loading) return;
    const displayName = reportedName === null
      ? (user.displayName || null)
      : (reportedName.trim().slice(0, 40) || user.displayName || '');
    setDoc(doc(db, 'members', user.uid), {
      email: user.email ?? '',
      ...(displayName === null ? {} : { displayName }),
      plan: state.plan, planSource: state.source,
      householdId: state.isFamilyOwner ? user.uid : state.householdId ?? null,
      familyRole: state.isFamilyOwner ? 'owner' : state.isFamilyMember ? 'member' : null,
      recipesActive: counts.active, recipesArchived: counts.archived,
      aiUsedThisMonth: aiUsed, lastSeen: serverTimestamp(),
      platform: device.platform, osName: device.osName,
      osVersion: device.osVersion, appVersion: device.appVersion,
    }, { merge: true }).catch(() => {});
  }, [user, state.loading, state.plan, state.source, state.householdId, state.isFamilyOwner, state.isFamilyMember, counts.active, counts.archived, aiUsed, reportedName, device]);

  // On Free with more than 50 active recipes → ask them to choose their 50
  useEffect(() => {
    // Existing recipes remain accessible; exceeding the Free cap never opens an archive picker.
    setKeepOpen(false);
  }, [user, countsReady, state.loading, state.isPro, counts.active, keepDismissed]);

  const reportRecipes = useCallback((active: number, archived: number) => {
    setCounts(c => (c.active === active && c.archived === archived ? c : { active, archived }));
    setCountsReady(true);
  }, []);

  const reportDisplayName = useCallback((name: string) => {
    const next = (name || '').trim().slice(0, 40);
    setReportedName(prev => (prev === next ? prev : next));
  }, []);

  const openPaywall = useCallback((reason: ProReason = 'general', plan: PaidPlan = 'pro') => {
    pushSheet('paywall'); // Back closes the paywall before navigating underneath
    setPaywall({ reason, plan: reason === 'family' ? 'family' : plan });
  }, []);
  const closePaywall = useCallback(() => {
    if (sheetParam() === 'paywall' && historyDepth() > 0) window.history.back();
    else { if (sheetParam() === 'paywall') replaceSheet(null); setPaywall(null); }
  }, []);
  useEffect(() => { // Back/Forward: paywall follows ?sheet=paywall in the hash
    const onPop = () => { if (sheetParam() !== 'paywall') setPaywall(null); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const paywallSignIn = useCallback(() => {
    replaceSheet('auth'); setPaywall(null);
    window.dispatchEvent(new Event('piper:open-auth'));
  }, []);

  const guardRecipeAdd = useCallback((current: number, adding = 1) => {
    if ((state as any).loading) return true; if (current + adding <= state.recipeLimit) return true;
    openPaywall(adding > 1 ? 'bulkImport' : 'recipes'); return false;
  }, [state.recipeLimit, openPaywall]);

  const guardFeature = useCallback((f: 'bulkImport' | 'socialImport') => {
    if ((state as any).loading) return true; if (LIMITS[state.plan][f]) return true;
    openPaywall(f); return false;
  }, [state.plan, openPaywall]);

  const consumeAi = useCallback(async (): Promise<AiGate> => {
    if (!user) return 'signin';
    const ref = doc(db, 'users', user.uid, 'usage', monthKey());
    try {
      const ok = await runTransaction(db, async tx => {
        const cur = ((await tx.get(ref)).data()?.aiActions as number) ?? 0;
        if (cur >= state.aiLimit) return false;
        tx.set(ref, { aiActions: cur + 1, updatedAt: serverTimestamp() }, { merge: true });
        return true;
      });
      if (!ok) { openPaywall('ai'); return 'limit'; }
      return 'ok';
    } catch { openPaywall('ai'); return 'limit'; }
  }, [user, state.aiLimit, openPaywall]);

  const refundAi = useCallback(async (): Promise<void> => {
    if (!user) return;
    const ref = doc(db, 'users', user.uid, 'usage', monthKey());
    try {
      await runTransaction(db, async tx => {
        const cur = ((await tx.get(ref)).data()?.aiActions as number) ?? 0;
        if (cur > 0) tx.set(ref, { aiActions: cur - 1, updatedAt: serverTimestamp() }, { merge: true });
      });
    } catch { /* best effort: never block the user on a refund */ }
  }, [user]);

  return (
    <ProCtx.Provider value={{
      ...state, openPaywall, reportRecipes, reportDisplayName,
      openKeepPicker: () => setKeepOpen(true),
      closeKeepPicker: (dismiss: boolean) => { setKeepOpen(false); if (dismiss) setKeepDismissed(true); },
      guardRecipeAdd, guardFeature, consumeAi, refundAi,
    }}>
      {children}
      {paywall && (
        <PaywallModal reason={paywall.reason} initialPlan={paywall.plan} currentPlan={state.plan}
          onClose={closePaywall} onSignIn={paywallSignIn} />
      )}
    </ProCtx.Provider>
  );
}

export function usePro() {
  const c = useContext(ProCtx);
  if (!c) throw new Error('usePro must be used inside <ProProvider>');
  return c;
}
