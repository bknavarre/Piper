import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { usePro } from '../context/ProContext';
import { Billing, PaidPlan, Plan, PRICES, PRIVACY_URL, ProReason, TERMS_URL } from '../lib/plans';
import { purchase } from '../lib/purchases';
import './Pro.css';

type Props = { reason: ProReason; initialPlan: PaidPlan; currentPlan: Plan; onClose: () => void; onSignIn?: () => void };
const WHY: Record<ProReason, string> = {
  general: 'Unlock Piper’s complete kitchen toolkit.', ai: 'Keep creating with Piper AI.',
  recipes: 'Keep every recipe active.', bulkImport: 'Import your whole recipe collection.',
  socialImport: 'Organize recipes from social posts.', family: 'Give your household Piper Pro.',
};

export default function PaywallModal({ reason, initialPlan, currentPlan, onClose, onSignIn }: Props) {
  const pro = usePro();
  const [plan, setPlan] = useState<PaidPlan>(initialPlan);
  const [billing, setBilling] = useState<Billing>('annual');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const p = PRICES[plan][billing];
  const platform = Capacitor.isNativePlatform() ? Capacitor.getPlatform() : 'web';
  const storeName = platform === 'ios' ? 'the App Store' : platform === 'android' ? 'Google Play' : 'your store account';
  const accountName = platform === 'ios' ? 'your Apple Account' : platform === 'android' ? 'your Google Play account' : 'your store account';
  async function buy() {
    setBusy(true); setMsg('');
    const r = await purchase(plan, billing, pro.user);
    setBusy(false);
    if (r.ok) { setMsg(`${plan === 'family' ? 'Piper Family' : 'Piper Pro'} is ready.`); setTimeout(onClose, 700); }
    else setMsg(r.message || 'The purchase could not be completed.');
  }
  return <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pw-title" onMouseDown={e => {
    if (e.target === e.currentTarget && !busy) onClose();
    }}
>
    <div className="modal-card pw-card">
    <button className="pw-close" aria-label="Close" onClick={onClose}>X</button>
    <span className="premium">1 MONTH FREE</span>
    <h2 id="pw-title">Choose your Piper plan</h2><p>{WHY[reason]}</p>
    <div className="pw-plan-tabs" role="radiogroup" aria-label="Plan">
      <button role="radio" aria-checked={plan==='pro'} className={plan==='pro'?'on':''} onClick={()=>setPlan('pro')}><b>Piper Pro</b><small>For one person</small></button>
      <button role="radio" aria-checked={plan==='family'} className={plan==='family'?'on':''} onClick={()=>setPlan('family')}><b>Piper Family</b><small>Pro for up to 5 people</small></button>
    </div>
    <ul className="pw-features"><li>✓ Unlimited recipes</li><li>✓ Piper’s Chef and 100 AI actions/month</li><li>✓ Handwritten cards, social imports and pantry scanning</li>{plan==='family'&&<><li>✓ Pro access for up to 5 people</li><li>✓ Shared recipes and optional shared groceries</li></>}</ul>
    <div className="pw-billing" role="radiogroup" aria-label="Billing">
      {(['annual','monthly'] as Billing[]).map(b=><button key={b} role="radio" aria-checked={billing===b} className={billing===b?'on':''} onClick={()=>setBilling(b)}><b>{PRICES[plan][b].price}</b><small>{PRICES[plan][b].perMonth||'Billed monthly'}</small>{PRICES[plan][b].badge&&<em>{PRICES[plan][b].badge}</em>}</button>)}
    </div>
    <button className="pw-cta" disabled={busy} onClick={()=>{ if (!pro.user) { onSignIn?.(); return; } void buy(); }}>{busy?`Opening ${storeName}…`:!pro.user?'Sign in to start free trial':currentPlan==='free'?'Start 1 Month Free':plan==='family'?'Upgrade to Family':'Choose Pro'}</button>
    {!pro.user&&<p className="pw-msg">Sign in to Piper first, then return here to subscribe.</p>}
    {msg&&<p className="pw-msg" role="status">{msg}</p>}
    <button type="button" className="pw-free" disabled={busy} onClick={onClose}>Not now</button>  
    <small className="pw-terms">{p.trial} Payment is charged to {accountName}. The subscription renews unless canceled at least 24 hours before the end of the current period. Manage or cancel in your {platform==='ios'?'Apple Account':platform==='android'?'Google Play':''} subscriptions.</small>
    <div className="pw-links"><a href={TERMS_URL} target="_blank" rel="noreferrer">Terms of Use</a> · <a href={PRIVACY_URL} target="_blank" rel="noreferrer">Privacy Policy</a></div>
  </div></div>;
}
