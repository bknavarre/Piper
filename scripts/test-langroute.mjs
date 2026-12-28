// Shareable language links (Brandon, 2026-12-28): #/es, #/spanish, #/en
// + GitHub Pages public/404.html fallback for real /es paths.
// Run: node scripts/test-langroute.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['i18n.ts', 'langRoute.ts']);
const { parseLangRoute } = await load('langRoute.js');

assert.deepEqual(parseLangRoute('#/es'), { lang: 'es', hash: '#/recipes' });
assert.deepEqual(parseLangRoute('#/spanish'), { lang: 'es', hash: '#/recipes' });
assert.deepEqual(parseLangRoute('#/ES'), { lang: 'es', hash: '#/recipes' });
assert.deepEqual(parseLangRoute('#/es/planner'), { lang: 'es', hash: '#/planner' });
assert.deepEqual(parseLangRoute('#/spanish/grocery?sheet=add'),
  { lang: 'es', hash: '#/grocery?sheet=add' });
assert.deepEqual(parseLangRoute('#/en'), { lang: 'en', hash: '#/recipes' });
assert.deepEqual(parseLangRoute('#/english/settings'), { lang: 'en', hash: '#/settings' });
// Normal routes untouched
for (const h of ['#/recipes', '#/planner', '#/shared/abc', '', '#/discover'])
  assert.equal(parseLangRoute(h), null, h);

// 404.html: maps real paths to hash routes, unknown goes home
const html = readFileSync(new URL('../public/404.html', import.meta.url), 'utf8');
for (const k of ['es', 'spanish', 'en', 'english']) assert.ok(html.includes(k), k);
assert.ok(html.includes("location.replace"), 'redirects');
assert.ok(html.includes('/#/recipes'), 'unknown path home');

// App wiring: URL forces + persists, hash replaced not pushed
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.ok(app.includes('parseLangRoute(window.location.hash)'));
assert.ok(app.includes('lang:r.lang'), 'persists to prefs');
console.log('test-langroute ok');
// Spanish web-only gate for 1.3.5: native forces English, hides toggle, ignores route
assert.ok(app.includes("startLocalization(isNative()?'en':"), 'native forces English');
assert.ok(app.includes("!isNative()&&typeof window"), 'native ignores URL lang');
assert.ok(app.includes("useEffect(()=>{if(isNative())return;const apply"), 'native ignores lang route, pref preserved');
assert.equal((app.match(/\{!isNative\(\)&&/g)||[]).length, 2, 'language UI hidden native (Prefs + Welcome)');
console.log('spanish web-only gate ok');
