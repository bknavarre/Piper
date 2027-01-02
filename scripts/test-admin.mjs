// Admin real delete + OS info (2027-01-01): device parsing/formatting,
// client delete guards, and Worker action=admindelete against mocked
// Firebase keys / service-account OAuth / Identity Toolkit / Firestore
// REST. No network, nothing real deleted.
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['deviceInfo.ts', 'adminDelete.ts', 'plans.ts']);
const { parseUserAgent, deviceInfo, formatDevice } = await load('deviceInfo.js');
const { adminDeleteGuard, requestAdminDelete } = await load('adminDelete.js');

// --- OS info ---
assert.deepEqual(
  parseUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15', 'ios'),
  { osName: 'iOS', osVersion: '26.1' });
assert.deepEqual(
  parseUserAgent('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36', 'android'),
  { osName: 'Android', osVersion: '15' });
assert.deepEqual(
  parseUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 'web'),
  { osName: 'macOS', osVersion: '10.15.7' });
assert.equal(parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'web').osName, 'Windows');
assert.equal(formatDevice(deviceInfo('ios', 'iPhone OS 26_1', '1.3.7')), 'iOS 26.1 · app 1.3.7');
assert.equal(formatDevice(deviceInfo('android', 'Android 15;', '1.3.7')), 'Android 15 · app 1.3.7');
assert.equal(formatDevice(deviceInfo('web', 'Mac OS X 15_2', '9.9.9')), 'Web · macOS 15.2', 'web never claims a store version');
assert.equal(formatDevice(undefined), '—', 'existing users show — until next open');
assert.equal(formatDevice({}), '—');
assert.equal(formatDevice({ platform: 'ios' }), 'iOS');

// --- client delete guards ---
const admin = { uid: 'admin-uid', email: 'bknavarre@gmail.com' };
const hello = { uid: 'hello-uid', email: 'hello@hello.com' };
assert.equal(adminDeleteGuard(admin, hello, 'hello@hello.com'), null);
assert.equal(adminDeleteGuard(admin, hello, ' Hello@Hello.com '), null, 'case/space tolerant');
assert.ok(adminDeleteGuard(admin, hello, 'hello2@hello.com'), 'typed email must match');
assert.ok(adminDeleteGuard(admin, { uid: 'admin-uid', email: 'other@x.com' }, 'other@x.com'), 'never self');
assert.ok(adminDeleteGuard(admin, { uid: 'x', email: 'bknavarre@gmail.com' }, 'bknavarre@gmail.com'), 'never admin email');
assert.ok(adminDeleteGuard({ uid: 'u', email: 'someone@x.com' }, hello, 'hello@hello.com'), 'admin only');
{
  let called = null;
  const r = await requestAdminDelete(
    { ...admin, getIdToken: async () => 'tok' }, hello, 'hello@hello.com',
    { baseUrl: 'https://worker.example/', fetchFn: async (url, opts) => {
        called = { url, opts };
        return { ok: true, json: async () => ({ ok: true, authDeleted: true, email: 'hello@hello.com' }) };
      } });
  assert.equal(r.authDeleted, true);
  assert.equal(called.url, 'https://worker.example?action=admindelete');
  assert.deepEqual(JSON.parse(called.opts.body), { uid: 'hello-uid', confirmEmail: 'hello@hello.com' });
  await assert.rejects(
    requestAdminDelete({ ...admin, getIdToken: async () => 't' }, hello, 'wrong@x.com', { baseUrl: 'https://w' }),
    /Type the account email/);
}

// --- worker admindelete ---
const worker = (await import('../worker/src/index.js')).default;
const pair = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
jwk.kid = 'test-kid';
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
const b64url = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function mint(claims) {
  const head = b64url(JSON.stringify({ alg: 'RS256', kid: 'test-kid', typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head + '.' + body));
  return head + '.' + body + '.' + b64url(sig);
}
const now = Math.floor(Date.now() / 1000);
const claimsFor = (sub, email) => ({
  aud: 'piper-app-4e58f', iss: 'https://securetoken.google.com/piper-app-4e58f',
  sub, email, iat: now - 10, exp: now + 3600,
});

// In-memory Firestore: path -> fields; Auth: uid -> email.
const docs = new Map();
const authUsers = new Map([['hello-uid', 'hello@hello.com'], ['admin-uid', 'bknavarre@gmail.com']]);
const seed = () => {
  docs.clear();
  const put = (p, fields = {}) => docs.set(p, fields);
  put('users/hello-uid'); put('users/hello-uid/recipes/r1'); put('users/hello-uid/recipes/r2');
  put('users/hello-uid/state/main'); put('users/hello-uid/usage/2027-01');
  put('members/hello-uid', { email: { stringValue: 'hello@hello.com' } });
  put('entitlements/hello-uid'); put('memberships/hello-uid', { householdId: { stringValue: 'owner-uid' } });
  put('households/owner-uid', {
    members: { arrayValue: { values: [{ stringValue: 'owner-uid' }, { stringValue: 'hello-uid' }] } },
    memberInfo: { mapValue: { fields: { 'hello-uid': { mapValue: { fields: {} } }, 'owner-uid': { mapValue: { fields: {} } } } } },
  });
  put('betaFeedback/f1', { uid: { stringValue: 'hello-uid' } });
  put('betaFeedback/f2', { uid: { stringValue: 'someone-else' } });
  put('users/admin-uid'); put('members/admin-uid');
};
seed();
const jsonRes = (obj, status = 200) => new Response(JSON.stringify(obj),
  { status, headers: { 'Content-Type': 'application/json' } });
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('googleapis.com/service_accounts')) {
    return new Response(JSON.stringify({ keys: [jwk] }),
      { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=3600' } });
  }
  if (u === 'https://oauth2.googleapis.com/token') return jsonRes({ access_token: 'sa-token', expires_in: 3600 });
  if (u === 'https://identitytoolkit.googleapis.com/v1/accounts:lookup') {
    const { localId } = JSON.parse(opts.body);
    const email = authUsers.get(localId[0]);
    return jsonRes(email ? { users: [{ localId: localId[0], email }] } : { users: [] });
  }
  if (u === 'https://identitytoolkit.googleapis.com/v1/accounts:delete') {
    const { localId } = JSON.parse(opts.body);
    authUsers.delete(localId);
    return jsonRes({});
  }
  const fs = u.match(/firestore\.googleapis\.com\/v1\/projects\/[^/]+\/databases\/\(default\)\/documents(.*)$/);
  if (fs) {
    assert.equal(opts.headers.Authorization, 'Bearer sa-token');
    let rest = decodeURIComponent(fs[1]);
    const [pathPart] = rest.split('?');
    if (pathPart === ':runQuery') {
      const q = JSON.parse(opts.body).structuredQuery;
      const coll = q.from[0].collectionId, field = q.where.fieldFilter.field.fieldPath;
      const val = q.where.fieldFilter.value.stringValue;
      const hits = [...docs.entries()]
        .filter(([p, f]) => p.startsWith(coll + '/') && p.split('/').length === 2 && f[field]?.stringValue === val)
        .map(([p]) => ({ document: { name: 'projects/x/databases/(default)/documents/' + p } }));
      return jsonRes(hits);
    }
    const path = pathPart.replace(/^\//, '');
    if (path.endsWith(':listCollectionIds')) {
      const docPath = path.slice(0, -':listCollectionIds'.length);
      const ids = new Set();
      for (const p of docs.keys()) {
        if (p.startsWith(docPath + '/')) ids.add(p.slice(docPath.length + 1).split('/')[0]);
      }
      return jsonRes({ collectionIds: [...ids] });
    }
    const method = opts.method || 'GET';
    if (method === 'GET') {
      if (docs.has(path)) return jsonRes({ name: 'projects/x/databases/(default)/documents/' + path, fields: docs.get(path) });
      // collection list
      const inColl = [...docs.keys()].filter(p => p.startsWith(path + '/') && p.split('/').length === path.split('/').length + 1);
      if (inColl.length) return jsonRes({ documents: inColl.map(p => ({ name: 'projects/x/databases/(default)/documents/' + p })) });
      return jsonRes({ error: { status: 'NOT_FOUND' } }, 404);
    }
    if (method === 'DELETE') { docs.delete(path); return jsonRes({}); }
    if (method === 'PATCH') {
      const cur = docs.get(path) || {};
      docs.set(path, { ...cur, ...JSON.parse(opts.body).fields });
      return jsonRes({});
    }
  }
  throw new Error('unexpected fetch ' + u);
};
const env = { FIREBASE_SERVICE_ACCOUNT: serviceAccount };
const call = (token, body) => worker.fetch(new Request('https://worker.example/?action=admindelete', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: 'https://mypiperapp.com', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body),
}), env);

try {
  const adminTok = await mint(claimsFor('admin-uid', 'bknavarre@gmail.com'));
  const userTok = await mint(claimsFor('hello-uid', 'hello@hello.com'));

  assert.equal((await call(null, { uid: 'hello-uid', confirmEmail: 'hello@hello.com' })).status, 401, 'no token');
  assert.equal((await call(userTok, { uid: 'hello-uid', confirmEmail: 'hello@hello.com' })).status, 403, 'non-admin refused');
  assert.equal((await call(adminTok, { uid: 'admin-uid', confirmEmail: 'bknavarre@gmail.com' })).status, 400, 'self-delete refused');
  assert.equal((await call(adminTok, { uid: 'hello-uid', confirmEmail: 'wrong@hello.com' })).status, 400, 'email mismatch refused');
  assert.ok(docs.has('users/hello-uid/recipes/r1'), 'nothing deleted on refused calls');
  assert.ok(authUsers.has('hello-uid'));

  const r = await call(adminTok, { uid: 'hello-uid', confirmEmail: 'hello@hello.com' });
  assert.equal(r.status, 200);
  const data = await r.json();
  assert.equal(data.ok, true);
  assert.equal(data.authDeleted, true, 'Firebase Auth sign-in deleted');
  assert.equal(authUsers.has('hello-uid'), false);
  for (const p of ['users/hello-uid', 'users/hello-uid/recipes/r1', 'users/hello-uid/recipes/r2',
    'users/hello-uid/state/main', 'users/hello-uid/usage/2027-01', 'members/hello-uid',
    'entitlements/hello-uid', 'memberships/hello-uid', 'betaFeedback/f1']) {
    assert.equal(docs.has(p), false, p + ' deleted');
  }
  assert.ok(docs.has('betaFeedback/f2'), "other people's feedback untouched");
  assert.ok(docs.has('users/admin-uid') && docs.has('members/admin-uid'), 'admin data untouched');
  const hh = docs.get('households/owner-uid');
  assert.deepEqual(hh.members.arrayValue.values.map(v => v.stringValue), ['owner-uid'], 'removed from family');
  assert.equal(hh.memberInfo.mapValue.fields['hello-uid'], undefined, 'family info removed');

  // Already-gone sign-in: leftover data still cleans up, authDeleted true.
  docs.set('members/ghost-uid', {}); docs.set('users/ghost-uid/recipes/r9', {});
  const r2 = await call(adminTok, { uid: 'ghost-uid', confirmEmail: 'ghost@hello.com' });
  assert.equal(r2.status, 200);
  assert.equal((await r2.json()).authDeleted, true);
  assert.equal(docs.has('members/ghost-uid'), false);
} finally {
  globalThis.fetch = realFetch;
}

console.log('admin: all pass');
