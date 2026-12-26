// Update-available bar logic + wiring. Run: node scripts/test-update.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['updateCheck.ts']);
const u = await load('updateCheck.js');

// Version parsing / comparison
assert.deepEqual(u.parseVersion('1.3.3'), [1, 3, 3]);
assert.deepEqual(u.parseVersion('v1.3'), [1, 3, 0]);
assert.deepEqual(u.parseVersion('1.3.3 (17)'), [1, 3, 3]);
assert.equal(u.parseVersion('banana'), null);
assert.equal(u.parseVersion(''), null);
assert.equal(u.parseVersion(null), null);
assert.equal(u.compareVersions('1.3.2', '1.3.3'), -1);
assert.equal(u.compareVersions('1.3.3', '1.3.3'), 0);
assert.equal(u.compareVersions('1.4.0', '1.3.9'), 1);
assert.equal(u.compareVersions('2.0', '1.9.9'), 1);
assert.equal(u.compareVersions('x', '1.0.0'), null);

// version.json shape: latest + per-platform override
assert.equal(u.latestFor({ latest: '1.3.4' }, 'ios'), '1.3.4');
assert.equal(u.latestFor({ latest: '1.3.4', ios: '1.3.5' }, 'ios'), '1.3.5');
assert.equal(u.latestFor({ latest: '1.3.4', ios: '1.3.5' }, 'android'), '1.3.4');
assert.equal(u.latestFor({ latest: 'nope' }, 'ios'), null);
assert.equal(u.latestFor(null, 'ios'), null);
assert.equal(u.latestFor({}, 'android'), null);

// Show / hide rules
const base = { native: true, current: '1.3.2', latest: '1.3.3', dismissed: null };
assert.equal(u.shouldShowUpdate(base), true, 'newer native shows');
assert.equal(u.shouldShowUpdate({ ...base, native: false }), false, 'web/PWA never shows');
assert.equal(u.shouldShowUpdate({ ...base, current: '1.3.3' }), false, 'up to date hides');
assert.equal(u.shouldShowUpdate({ ...base, current: '1.4.0' }), false, 'ahead of file hides');
assert.equal(u.shouldShowUpdate({ ...base, dismissed: '1.3.3' }), false, 'dismissed version does not re-nag');
assert.equal(u.shouldShowUpdate({ ...base, latest: '1.3.4', dismissed: '1.3.3' }), true, 'next release shows again');
assert.equal(u.shouldShowUpdate({ ...base, latest: 'junk' }), false, 'bad latest hides');
assert.equal(u.shouldShowUpdate({ ...base, current: '' }), false, 'bad current hides');

// Store links are Brandon's exact listings
assert.equal(u.APP_STORE_URL, 'https://apps.apple.com/us/app/piper-your-kitchen-smarter/id6837469096');
assert.equal(u.PLAY_STORE_URL, 'https://play.google.com/store/apps/details?id=com.mypiperapp.piper');
assert.equal(u.storeUrlFor('android'), u.PLAY_STORE_URL);
assert.equal(u.storeUrlFor('ios'), u.APP_STORE_URL);

// Repo version.json is valid and current
const root = new URL('..', import.meta.url).pathname;
const file = JSON.parse(readFileSync(root + 'public/version.json', 'utf8'));
assert.equal(file.latest, '1.3.3');
assert.ok(String(file._instructions).includes('LIVE'), 'flip instructions included');

// Wiring: component is native-gated, dismiss persists, App renders it under header
const bar = readFileSync(root + 'src/components/UpdateBar.tsx', 'utf8');
assert.ok(bar.includes('isNativePlatform'), 'native-only gate');
assert.ok(bar.includes('DISMISSED_KEY'), 'dismissal persisted');
assert.ok(bar.includes('getInfo'), 'Capacitor app version used');
assert.ok(!/randomUUID|structuredClone|allSettled|Array\.at|Object\.hasOwn/.test(bar), 'old-WebView safe');
const app = readFileSync(root + 'src/App.tsx', 'utf8');
assert.ok(app.includes('<UpdateBar/>'), 'rendered in App');
assert.ok(app.indexOf('<AppHeader') < app.indexOf('<UpdateBar/>'), 'under the header');
const css = readFileSync(root + 'src/styles.css', 'utf8');
assert.ok(css.includes('.update-bar'), 'bar styled');

console.log('test-update: all checks pass');
