import { Capacitor } from '@capacitor/core';
import type { User } from 'firebase/auth';
import { Billing, ENTITLEMENT_IDS, PaidPlan, PRICES, PRODUCT_IDS } from './plans';

export type PurchaseResult = { ok: boolean; message?: string };
export type StoreEntitlement = { plan: PaidPlan; expiresAt: Date | null; productId?: string } | null;
export const PURCHASES_CHANGED = 'piper:purchases-changed';

let configuredFor = '';
let configuring: Promise<void> | null = null;
const nativeIOS = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';

async function sdk() { return import('@revenuecat/purchases-capacitor'); }
function apiKey() { return String(import.meta.env.VITE_REVENUECAT_IOS_API_KEY || '').trim(); }

export async function configurePurchases(user: User | null): Promise<void> {
  if (!nativeIOS() || !user) return;
  if (!apiKey()) throw new Error('Subscriptions aren’t available right now. Please try again later.');
  if (configuredFor === user.uid) return;
  if (configuring) return configuring;
  configuring = (async () => {
    const { Purchases, LOG_LEVEL } = await sdk();
    try { await Purchases.setLogLevel({ level: LOG_LEVEL.WARN }); } catch { /* older SDK */ }
    if (!configuredFor) await Purchases.configure({ apiKey: apiKey(), appUserID: user.uid });
    else await Purchases.logIn({ appUserID: user.uid });
    configuredFor = user.uid;
  })().finally(() => { configuring = null; });
  return configuring;
}

export async function logoutPurchases(): Promise<void> {
  if (!nativeIOS() || !configuredFor) return;
  try { const { Purchases } = await sdk(); await Purchases.logOut(); } catch { /* best effort */ }
  configuredFor = '';
}

function entitlementFromCustomerInfo(info: any): StoreEntitlement {
  const active = info?.entitlements?.active || {};
  const family = active[ENTITLEMENT_IDS.family];
  const pro = active[ENTITLEMENT_IDS.pro];
  const e = family || pro;
  if (!e) return null;
  const raw = e.expirationDate || e.expiration_date || null;
  const expiresAt = raw ? new Date(raw) : null;
  return { plan: family ? 'family' : 'pro', expiresAt: expiresAt && !isNaN(+expiresAt) ? expiresAt : null,
    productId: e.productIdentifier || e.product_identifier };
}

export async function getStoreEntitlement(user: User | null): Promise<StoreEntitlement> {
  if (!nativeIOS() || !user) return null;
  await configurePurchases(user);
  const { Purchases } = await sdk();
  const r: any = await Purchases.getCustomerInfo();
  return entitlementFromCustomerInfo(r.customerInfo || r);
}

function friendly(e: any): string {
  const s = String(e?.message || e || '');
  if (/cancel/i.test(s) || e?.userCancelled) return 'Purchase canceled.';
  if (/network|offline/i.test(s)) return 'Piper could not reach the App Store. Check your connection and try again.';
  if (/not found|product|offering/i.test(s)) return 'That subscription isn’t available right now. Please try again in a few minutes.';
  return s && s.length < 220 ? s : 'The App Store could not complete that purchase. Please try again.';
}

export async function purchase(plan: PaidPlan, billing: Billing, user?: User | null): Promise<PurchaseResult> {
  if (!nativeIOS()) return { ok: false, message: 'Subscriptions can be purchased in the Piper iPhone app.' };
  if (!user) return { ok: false, message: 'Sign in to Piper before starting a subscription.' };
  try {
    await configurePurchases(user);
    const { Purchases, PRODUCT_CATEGORY } = await sdk();
    const id = PRICES[plan][billing].productId;
    const products: any = await Purchases.getProducts({ productIdentifiers: [id], type: PRODUCT_CATEGORY.SUBSCRIPTION });
    const product = (products.products || products || []).find((p: any) => p.identifier === id || p.productIdentifier === id);
    if (!product) throw new Error('The App Store product was not found.');
    const result: any = await Purchases.purchaseStoreProduct({ product });
    const ent = entitlementFromCustomerInfo(result.customerInfo || result);
    if (!ent || (plan === 'family' && ent.plan !== 'family')) throw new Error('The purchase completed but Piper could not confirm access. Tap Restore Purchases.');
    window.dispatchEvent(new CustomEvent(PURCHASES_CHANGED));
    return { ok: true };
  } catch (e) { return { ok: false, message: friendly(e) }; }
}

export async function restorePurchases(user?: User | null): Promise<PurchaseResult> {
  if (!nativeIOS()) return { ok: false, message: 'Restore Purchases is available in the Piper iPhone app.' };
  if (!user) return { ok: false, message: 'Sign in to Piper before restoring purchases.' };
  try {
    await configurePurchases(user);
    const { Purchases } = await sdk();
    const r: any = await Purchases.restorePurchases();
    const ent = entitlementFromCustomerInfo(r.customerInfo || r);
    window.dispatchEvent(new CustomEvent(PURCHASES_CHANGED));
    return ent ? { ok: true } : { ok: false, message: 'No active Piper subscription was found for this Apple Account.' };
  } catch (e) { return { ok: false, message: friendly(e) }; }
}

export async function preflightProducts(user: User | null): Promise<{ ok: boolean; missing: string[]; message?: string }> {
  if (!nativeIOS()) return { ok: true, missing: [] };
  try {
    await configurePurchases(user);
    const { Purchases, PRODUCT_CATEGORY } = await sdk();
    const r: any = await Purchases.getProducts({ productIdentifiers: PRODUCT_IDS, type: PRODUCT_CATEGORY.SUBSCRIPTION });
    const found = new Set((r.products || r || []).map((p: any) => p.identifier || p.productIdentifier));
    return { ok: PRODUCT_IDS.every(id => found.has(id)), missing: PRODUCT_IDS.filter(id => !found.has(id)) };
  } catch (e) { return { ok: false, missing: [...PRODUCT_IDS], message: friendly(e) }; }
}

export function openManageSubscriptions() {
  if (nativeIOS()) window.location.href = 'itms-apps://apps.apple.com/account/subscriptions';
  else window.open('https://apps.apple.com/account/subscriptions', '_blank', 'noopener,noreferrer');
}
