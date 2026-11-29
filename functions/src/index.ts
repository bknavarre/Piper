import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

initializeApp();
const webhookSecret = defineSecret('REVENUECAT_WEBHOOK_SECRET');

const planFrom = (event: any): 'pro' | 'family' | null => {
  const ids = Array.isArray(event.entitlement_ids) ? event.entitlement_ids : [];
  if (ids.includes('family') || String(event.product_id || '').includes('.family.')) return 'family';
  if (ids.includes('pro') || String(event.product_id || '').includes('.pro.')) return 'pro';
  return null;
};

// RevenueCat Dashboard -> Integrations -> Webhooks points to this function URL.
// Set its Authorization header to: Bearer <the same secret stored in Firebase Secret Manager>.
export const revenueCatWebhook = onRequest({ region: 'us-central1', secrets: [webhookSecret] }, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).send('POST only'); return; }
  if (req.get('authorization') !== `Bearer ${webhookSecret.value()}`) { res.status(401).send('Unauthorized'); return; }
  const event = req.body?.event;
  if (!event?.app_user_id || String(event.app_user_id).startsWith('$RCAnonymousID:')) { res.status(200).send('Ignored'); return; }

  const uid = String(event.app_user_id);
  const plan = planFrom(event);
  const expirationMs = Number(event.expiration_at_ms || 0);
  const ended = ['EXPIRATION'].includes(String(event.type || '')) || (expirationMs > 0 && expirationMs <= Date.now());
  const active = !!plan && !ended;
  const ref = getFirestore().doc(`entitlements/${uid}`);
  await ref.set({
    active, plan: plan || 'pro', source: 'apple',
    productId: String(event.product_id || ''), entitlementIds: event.entitlement_ids || [],
    expiresAt: expirationMs ? Timestamp.fromMillis(expirationMs) : null,
    environment: String(event.environment || ''), store: String(event.store || ''),
    willRenew: event.will_renew ?? null, eventType: String(event.type || ''),
    originalAppUserId: String(event.original_app_user_id || uid), updatedAt: Timestamp.now(),
  }, { merge: true });
  res.status(200).send('OK');
});
