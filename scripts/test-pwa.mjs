// Static PWA checks: manifest installability, SW caching safety rules,
// web-only registration. Run: node scripts/test-pwa.mjs
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert';

const root = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(root + p, 'utf8');

const manifest = JSON.parse(read('public/manifest.webmanifest'));
assert.equal(manifest.short_name, 'Piper');
assert.ok(manifest.name.includes('Piper'));
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.start_url, '/');
assert.ok(manifest.theme_color && manifest.background_color);
const sizes = manifest.icons.map(i => i.sizes);
assert.ok(sizes.includes('192x192') && sizes.includes('512x512'), '192+512 icons required');
assert.ok(manifest.icons.some(i => i.purpose === 'maskable'), 'maskable icon required');
for (const icon of manifest.icons) {
  assert.ok(existsSync(root + 'public' + icon.src), 'icon exists: ' + icon.src);
}

const sw = read('public/sw.js');
assert.ok(!sw.includes('/Piper/'), 'SW must use root scope, not old /Piper/ subpath');
assert.ok(sw.includes("request.method !== 'GET'"), 'non-GET never cached');
assert.ok(sw.includes('url.origin !== self.location.origin'), 'cross-origin never cached');
assert.ok(sw.includes("'/api/'"), 'api paths never cached');
assert.ok(sw.includes('url.search'), 'query-string requests never cached');
assert.ok(sw.includes("request.mode === 'navigate'"), 'navigation fallback present');
assert.ok(sw.includes('skipWaiting') && sw.includes('clients.claim'), 'update takeover present');
assert.ok(!/allSettled|structuredClone|randomUUID/.test(sw), 'old-WebView-safe SW');

const pwa = read('src/lib/pwa.ts');
assert.ok(pwa.includes('isNativeApp()'), 'SW registration excluded on native');
assert.ok(pwa.includes("MODE === 'native'"), 'native build excluded');
assert.ok(pwa.includes('beforeinstallprompt'), 'install prompt captured');
assert.ok(pwa.includes('controllerchange'), 'stale-shell reload guard present');

const index = read('index.html');
assert.ok(index.includes('rel="manifest"'), 'manifest linked');
assert.ok(!index.includes('serviceWorker.register'), 'no duplicate inline SW registration');

console.log('test-pwa: all checks pass');
