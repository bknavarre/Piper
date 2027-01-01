// Combined welcome + verify email (2027-01-01): Worker action=welcome
// + client helper. Mocks Firebase keys, service-account OAuth,
// Identity Toolkit link minting + Resend; no network, no real email.
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['welcomeEmail.ts']);
const { requestWelcomeEmail } = await load('welcomeEmail.js');

// --- client: fire-and-forget, never throws, never blocks sign-up ---
{
  let called = null;
  const ok = await requestWelcomeEmail(
    { getIdToken: async () => 'tok123' },
    { baseUrl: 'https://worker.example/', fetchFn: async (url, opts) => { called = { url, opts }; return { ok: true }; } },
  );
  assert.equal(ok, true);
  assert.equal(called.url, 'https://worker.example?action=welcome');
  assert.equal(called.opts.headers.Authorization, 'Bearer tok123');
  // failures are silent false, not exceptions
  assert.equal(await requestWelcomeEmail({ getIdToken: async () => { throw new Error('x'); } }, { baseUrl: 'https://w' }), false);
  assert.equal(await requestWelcomeEmail({ getIdToken: async () => 't' }, { baseUrl: 'https://w', fetchFn: async () => { throw new Error('down'); } }), false);
  assert.equal(await requestWelcomeEmail(null, { baseUrl: 'https://w' }), false);
  // non-OK Worker (missing secret / link failure) -> false = fallback
  assert.equal(await requestWelcomeEmail(
    { getIdToken: async () => 't' },
    { baseUrl: 'https://w', fetchFn: async () => ({ ok: false, status: 503 }) }), false);
  assert.equal(await requestWelcomeEmail({ getIdToken: async () => 't' }, { baseUrl: '' }), false);
}

// --- worker: signed JWT, dedupe, name fallback, bad token ---
const worker = (await import('../worker/src/index.js')).default;

const pair = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
jwk.kid = 'test-kid';

// Fake service account: real RSA key so Worker JWT signing runs for real.
const saPair = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true, ['sign', 'verify']);
const pkcs8 = await crypto.subtle.exportKey('pkcs8', saPair.privateKey);
const pemBody = Buffer.from(pkcs8).toString('base64').replace(/(.{64})/g, '$1\n');
const serviceAccount = JSON.stringify({
  type: 'service_account', project_id: 'piper-app-4e58f',
  client_email: 'firebase-adminsdk@test.iam.gserviceaccount.com',
  private_key: '-----BEGIN PRIVATE KEY-----\n' + pemBody + '\n-----END PRIVATE KEY-----\n',
  token_uri: 'https://oauth2.googleapis.com/token',
});
let linkMode = 'ok'; // ok | fail
const oobCalls = [];

const b64url = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function mint(claims) {
  const head = b64url(JSON.stringify({ alg: 'RS256', kid: 'test-kid', typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head + '.' + body));
  return head + '.' + body + '.' + b64url(sig);
}
const now = Math.floor(Date.now() / 1000);
const baseClaims = {
  aud: 'piper-app-4e58f', iss: 'https://securetoken.google.com/piper-app-4e58f',
  sub: 'uid-welcome-1', email: 'newcook@example.com', iat: now - 10, exp: now + 3600,
};

const sent = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('googleapis.com/service_accounts')) {
    return new Response(JSON.stringify({ keys: [jwk] }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=3600' } });
  }
  if (u === 'https://oauth2.googleapis.com/token') {
    assert.ok(String(opts.body).includes('jwt-bearer'));
    return new Response(JSON.stringify({ access_token: 'sa-access-token', expires_in: 3600 }),
      { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  if (u === 'https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode') {
    const body = JSON.parse(opts.body);
    oobCalls.push({ headers: opts.headers, body });
    if (linkMode === 'fail') return new Response(JSON.stringify({ error: { message: 'NOPE' } }), { status: 400 });
    return new Response(JSON.stringify({
      email: body.email,
      oobLink: 'https://piper-app-4e58f.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=TESTCODE',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  if (u === 'https://api.resend.com/emails') {
    sent.push({ headers: opts.headers, body: JSON.parse(opts.body) });
    return new Response(JSON.stringify({ id: 'test-id' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  throw new Error('unexpected fetch ' + u);
};

const kv = new Map();
const env = {
  FIREBASE_SERVICE_ACCOUNT: serviceAccount,
  RESEND_API_KEY: 'test-key-not-real',
  LIMITS: {
    get: async k => kv.get(k) ?? null,
    put: async (k, v) => { kv.set(k, v); },
  },
};
const call = (token, body = {}) => worker.fetch(new Request('https://worker.example/?action=welcome', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: 'https://mypiperapp.com', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body),
}), env);

try {
  // no token -> 401, nothing sent
  let r = await call(null);
  assert.equal(r.status, 401);
  // bad token -> 401, nothing sent
  r = await call('not.a.jwt');
  assert.equal(r.status, 401);
  assert.equal(sent.length, 0);

  // first call, no name anywhere -> "Hi there,", honest copy, right sender
  const tok = await mint(baseClaims);
  r = await call(tok);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, sent: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].body.from, 'Brandon at Piper <support@mypiperapp.com>');
  assert.deepEqual(sent[0].body.to, ['newcook@example.com']);
  assert.equal(sent[0].body.subject, 'Welcome to Piper — dinner just got easier');
  assert.ok(sent[0].body.html.includes('Hi there,'));
  assert.ok(sent[0].body.html.includes('background:#FAF6EE'));
  assert.ok(sent[0].body.html.includes('https://mypiperapp.com/piper-logo.png'));
  assert.ok(sent[0].body.html.includes('background:#2F4A3C'));
  assert.ok(sent[0].body.html.includes('>Open Piper</span>'));
  assert.ok(sent[0].body.html.includes('Make your kitchen smarter.'));
  assert.ok(sent[0].body.html.includes('mailto:support@mypiperapp.com?subject=Remove%20me'));
  assert.ok(sent[0].body.html.includes('>Unsubscribe</a>'));
  assert.equal(sent[0].body.headers['List-Unsubscribe'], '<mailto:support@mypiperapp.com?subject=Remove%20me>');
  assert.ok(sent[0].body.html.includes('>Rate Piper on iPhone</a>'));
  assert.ok(sent[0].body.html.includes('>Rate Piper on Android</a>'));
  assert.ok(sent[0].body.html.includes('id6837469096?action=write-review'));
  assert.ok(sent[0].body.html.includes("isn't five stars for you yet"));
  // combined email: verify button + plain link, no separate-email line
  assert.ok(sent[0].body.html.includes('>Verify my email</a>'));
  assert.ok(sent[0].body.html.includes('oobCode=TESTCODE'));
  assert.equal(sent[0].body.html.split('oobCode=TESTCODE').length - 1, 1, 'verify URL only in button href, no long plain link');
  assert.ok(sent[0].body.html.includes('Right-click it (or long-press on your phone), choose Copy Link'));
  assert.ok(!sent[0].body.html.includes('separate email'));
  assert.ok(sent[0].body.text.includes('oobCode=TESTCODE'));
  assert.ok(!sent[0].body.text.includes('separate email'));
  // link minted link-only: returnOobLink true (Firebase sends nothing)
  assert.equal(oobCalls.length, 1);
  assert.equal(oobCalls[0].body.requestType, 'VERIFY_EMAIL');
  assert.equal(oobCalls[0].body.returnOobLink, true);
  assert.equal(oobCalls[0].body.continueUrl, 'https://mypiperapp.com/', 'verified page continues back to Piper');
  assert.equal(oobCalls[0].body.email, 'newcook@example.com');
  assert.equal(oobCalls[0].headers.Authorization, 'Bearer sa-access-token');
  assert.ok(sent[0].body.text.includes('Free holds 15 saved recipes'));
  assert.ok(sent[0].body.text.includes('free month'));
  assert.equal(sent[0].headers['Idempotency-Key'], 'piper-welcome-uid-welcome-1');

  // second call same uid -> dedupe, no second send (even with a name)
  r = await call(tok, { name: 'Lisa' });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, already: true });
  assert.equal(sent.length, 1);

  // different uid with a name in token claims -> greeted by first name
  const tok2 = await mint({ ...baseClaims, sub: 'uid-welcome-2', email: 'lisa@example.com', name: 'Lisa Navarre' });
  r = await call(tok2);
  assert.equal(r.status, 200);
  assert.equal(sent.length, 2);
  assert.ok(sent[1].body.html.includes('Hi Lisa,'));

  // hostile name is sanitized to "there", never injected
  const tok3 = await mint({ ...baseClaims, sub: 'uid-welcome-3', email: 'x@example.com' });
  r = await call(tok3, { name: '<script>alert(1)</script>' });
  assert.equal(r.status, 200);
  assert.ok(sent[2].body.html.includes('Hi there,'));
  assert.ok(!sent[2].body.html.includes('<script>'));

  // missing Resend key -> 503 and NOT marked sent (retry stays possible)
  const tok4 = await mint({ ...baseClaims, sub: 'uid-welcome-4', email: 'y@example.com' });
  r = await worker.fetch(new Request('https://worker.example/?action=welcome', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://mypiperapp.com', Authorization: 'Bearer ' + tok4 },
    body: '{}',
  }), { LIMITS: env.LIMITS });
  assert.equal(r.status, 503);
  assert.equal(kv.has('welcome:uid-welcome-4'), false);
  // missing service-account secret -> 503, nothing sent, not marked
  // (client then falls back to Firebase sendEmailVerification)
  const tok5 = await mint({ ...baseClaims, sub: 'uid-welcome-5', email: 'z@example.com' });
  const sentBefore = sent.length;
  r = await worker.fetch(new Request('https://worker.example/?action=welcome', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://mypiperapp.com', Authorization: 'Bearer ' + tok5 },
    body: '{}',
  }), { RESEND_API_KEY: 're_test_key', LIMITS: env.LIMITS });
  assert.equal(r.status, 503);
  assert.equal(sent.length, sentBefore);
  assert.equal(kv.has('welcome:uid-welcome-5'), false);

  // link minting fails -> 502, no welcome sent, not marked (fallback path)
  linkMode = 'fail';
  r = await call(tok5);
  assert.equal(r.status, 502);
  assert.equal(sent.length, sentBefore);
  assert.equal(kv.has('welcome:uid-welcome-5'), false);
  linkMode = 'ok';
  // retry after failure succeeds (dedupe only marks on accepted send)
  r = await call(tok5);
  assert.equal(r.status, 200);
  assert.equal(sent.length, sentBefore + 1);
} finally {
  globalThis.fetch = realFetch;
}

console.log('test-welcome: ok');
