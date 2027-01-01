// Static PWA checks: manifest installability, SW caching safety rules,
// web-only registration. Run: node scripts/test-pwa.mjs
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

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

// Desktop install banner rules (Brandon, 2027-01-01)
const load = compileLibs(['installBanner.ts']);
const b = await load('installBanner.js');
const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const WIN_EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 Edg/124.0';
const WIN_FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID_TAB = 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

assert.equal(b.installBannerKind(MAC_SAFARI, false), 'safari-dock', 'Mac Safari gets Dock steps');
assert.equal(b.installBannerKind(MAC_CHROME, true), 'prompt', 'Mac Chrome with prompt installs');
assert.equal(b.installBannerKind(MAC_CHROME, false), 'none', 'Mac Chrome without prompt waits');
assert.equal(b.installBannerKind(WIN_EDGE, true), 'prompt', 'Windows Edge with prompt installs');
assert.equal(b.installBannerKind(WIN_FIREFOX, false), 'none', 'Firefox gets no banner');
assert.equal(b.installBannerKind(IPHONE, false), 'none', 'iPhone never');
assert.equal(b.installBannerKind(ANDROID_TAB, true), 'none', 'Android tablet never, prompt or not');
assert.equal(b.installBannerKind('', true), 'none', 'empty UA never');

const base = { native: false, standalone: false, dismissed: false, width: 1440, kind: 'prompt' };
assert.equal(b.shouldShowInstallBanner(base), true, 'desktop web shows');
assert.equal(b.shouldShowInstallBanner({ ...base, native: true }), false, 'native never');
assert.equal(b.shouldShowInstallBanner({ ...base, standalone: true }), false, 'already installed never');
assert.equal(b.shouldShowInstallBanner({ ...base, dismissed: true }), false, 'dismissed never re-nags');
assert.equal(b.shouldShowInstallBanner({ ...base, width: 800 }), false, 'tablet width hides');
assert.equal(b.shouldShowInstallBanner({ ...base, width: 1023 }), false, 'just under desktop hides');
assert.equal(b.shouldShowInstallBanner({ ...base, width: 1024 }), true, 'desktop width shows');
assert.equal(b.shouldShowInstallBanner({ ...base, kind: 'none' }), false, 'no install path hides');
assert.equal(b.shouldShowInstallBanner({ ...base, updateShowing: true }), false, 'update bar wins, never stack');

assert.ok(b.installBannerCopy('mac').includes('Dock'), 'Mac copy says Dock');
assert.ok(b.installBannerCopy('windows').includes('taskbar'), 'Windows copy says taskbar');
assert.ok(b.SAFARI_DOCK_STEPS.includes('Add to Dock'), 'Safari steps present');
assert.equal(b.INSTALL_DISMISSED_KEY, 'piper.install.dismissed', 'shared dismissal key');

// Wiring: banner under header next to update bar, install persists dismissal,
// Spanish strings present for every banner string.
const app = read('src/App.tsx');
assert.ok(app.includes('<UpdateBar/><InstallBanner/>'), 'banner directly under header, after update bar');
assert.ok(pwa.includes('appinstalled') && pwa.includes('INSTALL_DISMISSED_KEY'), 'install hides banner forever');
const banner = read('src/components/InstallPiper.tsx');
assert.ok(banner.includes('maxTouchPoints'), 'iPad desktop-mode Safari excluded');
assert.ok(banner.includes('promptInstall()'), 'Install button triggers captured prompt');
const i18n = read('src/lib/i18n.ts');
assert.equal(b.SAFARI_BUTTON, 'Safari users, click here', 'Safari button copy (Brandon)');
assert.ok(banner.includes('SAFARI_BUTTON') && banner.includes('install-help'), 'Safari button opens in-app popup, no separate page');
for (const s of [b.installBannerCopy('mac'), b.installBannerCopy('windows'), b.installBannerCopy('other'), b.SAFARI_DOCK_STEPS, b.SAFARI_BUTTON, b.SAFARI_POPUP_TITLE, ...b.SAFARI_POPUP_STEPS, b.SAFARI_POPUP_NOTE]) {
  assert.ok(i18n.includes(JSON.stringify(s)), 'Spanish string for: ' + s);
}
const css = read('src/styles.css');
assert.ok(css.includes('.install-bar') && css.includes('max-width:1023px'), 'banner CSS + narrow-width hide');

console.log('test-pwa: all checks pass');
