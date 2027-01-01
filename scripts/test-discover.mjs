// Discover session persistence tests.
// Run: node scripts/test-discover.mjs (self-contained; compiles its TS libs)
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';
const load = compileLibs(['discoverSession.ts']);
const {  getDiscoverSession, setDiscoverSession, clearDiscoverSession, savedMatchFor  } = await load('discoverSession.js');

clearDiscoverSession();
assert.equal(getDiscoverSession(), null);
// search runs -> session stored
setDiscoverSession({ q: 'ramsay chicken', focus: 'Any', results: [{ url: 'a' }, { url: 'b' }], because: 'chef', page: 1, chefFound: 'Gordon Ramsay', usePantry: false });
// scroll tracked without wiping results
setDiscoverSession({ scrollY: 640 });
let s = getDiscoverSession();
assert.equal(s.results.length, 2); assert.equal(s.q, 'ramsay chicken'); assert.equal(s.scrollY, 640);
assert.equal(s.chefFound, 'Gordon Ramsay'); assert.equal(s.page, 1);
// new search replaces list, keeps query context fields it sets
setDiscoverSession({ q: 'tacos', results: [{ url: 'c' }], page: 0, chefFound: '', because: '' });
s = getDiscoverSession();
assert.deepEqual(s.results, [{ url: 'c' }]); assert.equal(s.q, 'tacos');
// leaving Discover clears
clearDiscoverSession();
assert.equal(getDiscoverSession(), null);
// saved marking: by sourceUrl, else normalized title
const norm = x => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const saved = [{ title: 'Honey Chicken!', sourceUrl: 'https://x/1' }, { title: 'Soup' }];
assert.equal(savedMatchFor(saved, 'https://x/1', 'Other', norm).title, 'Honey Chicken!');
// QA fix (572c8ea): same title at a DIFFERENT url is not proof it's saved
// (false-positive guard); title matching only applies with no urls.
assert.equal(savedMatchFor(saved, 'https://y/2', 'honey chicken', norm), undefined);
assert.equal(savedMatchFor([{ title: 'Soup' }], '', 'soup', norm).title, 'Soup');
assert.equal(savedMatchFor(saved, 'https://y/2', 'Salad', norm), undefined);
console.log('discover session tests passed');

// Preview & Save regression: preview must open immediately (placeholder),
// before the scrape resolves, and scrape errors must surface in the modal,
// not the off-screen status line above the results.
import { readFileSync } from 'node:fs';
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const fn = app.slice(app.indexOf('async function previewResult'), app.indexOf('function saveAndOpen'));
assert.ok(fn.indexOf('setPreview(placeholder)') > -1, 'placeholder preview set');
assert.ok(fn.indexOf('setPreview(placeholder)') < fn.indexOf('await scrapeRecipe'), 'preview opens before scrape');
assert.ok(fn.includes('setPreviewError('), 'error goes to preview modal');
assert.ok(!fn.includes('setStatus('), 'no off-screen status error');
assert.ok(app.includes('previewToken.current++'), 'closing preview cancels late scrape');
console.log('discover preview tests passed');

// Gluten-Free everywhere (Brandon 2027-01-01): planner autofill, onboarding
// goals, picker chip, query/dish/screen wiring, Worker focus tag.
assert.ok(/AUTOFILL_FOCUS=\[[^\]]*'Gluten-Free'/.test(app), 'planner Kind of meals includes Gluten-Free');
assert.ok(app.includes("'Vegetarian','Gluten-Free','Family Friendly','Budget Friendly'"), 'onboarding goals include Gluten-Free');
assert.ok(/PICK_CHIPS=\[[^\]]*'Gluten-Free'/.test(app), 'picker chips include Gluten-Free');
assert.ok(app.includes("'Gluten-Free':'gluten free'"), 'AF_QUERY/AF_FOCUS_Q gluten free');
assert.ok(app.includes("'Gluten-Free':['chicken'"), 'AF_FOCUS_DISH gluten-free dishes');
assert.ok(app.includes("f==='Gluten-Free'&&gfHas(p.title)"), 'afScreenTitle screens gluten titles');
const worker = readFileSync(new URL('../worker/src/index.js', import.meta.url), 'utf8');
assert.ok(worker.includes("'gluten-free': 'gf'"), 'worker FOCUS_TAG gf');
assert.ok(worker.includes("'family gf'"), 'Mama Knows Gluten Free tagged gf');
console.log('gluten-free sweep tests passed');
