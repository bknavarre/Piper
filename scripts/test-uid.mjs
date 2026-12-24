// crypto.randomUUID crash regression (Capacitor localhost, older WKWebView):
// uid() must work when randomUUID is missing, throws, or crypto is absent.
// Run: npx tsc src/lib/uid.ts --outDir /tmp/piper-test --module nodenext --target es2022 --moduleResolution nodenext --skipLibCheck
// then node scripts/test-uid.mjs
import assert from 'node:assert';
const { uid, randomCode } = await import('/tmp/piper-test/uid.js');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// Native path used when present
assert.equal(uid({ randomUUID: () => 'native-id' }), 'native-id');

// THE CRASH: getRandomValues exists, randomUUID does not (older WKWebView)
const oldWebView = { getRandomValues: a => { for (let i = 0; i < a.length; i++) a[i] = (i * 37 + 11) % 256; return a; } };
assert.match(uid(oldWebView), UUID);

// randomUUID present but throws (non-secure context)
assert.match(uid({ randomUUID: () => { throw new Error('not a function'); }, ...oldWebView }), UUID);

// No crypto at all / null / empty object -> Math fallback, still UUID-shaped
for (const src of [null, {}, { randomUUID: 'nope', getRandomValues: 42 }]) assert.match(uid(src), UUID);

// Uniqueness in bulk (grocery adds, bulk import) even if Math.random repeats
const realRandom = Math.random;
Math.random = () => 0.5;
try {
  const ids = new Set(Array.from({ length: 5000 }, () => uid(null)));
  assert.equal(ids.size, 5000);
} finally { Math.random = realRandom; }

// Default source (real global crypto) works
assert.match(uid(), UUID);

// Invite codes without crypto
const code = randomCode('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 8, null);
assert.equal(code.length, 8);
assert.match(code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
assert.equal(randomCode('AB', 4, oldWebView).length, 4);

console.log('test-uid: all passed');
