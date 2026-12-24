// Link import / meal assignment / year recap tests.
// Run: npx tsc src/lib/linkImport.ts src/lib/mealAssign.ts src/lib/yearRecap.ts --module esnext --moduleResolution bundler --target es2022 --outDir /tmp/piper-test && node scripts/test-link.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import { detectLinkImport } from '/tmp/piper-test/linkImport.js';
import { assignmentLabel, assignmentShareText, hasAssignment, knownNames, setAssignment } from '/tmp/piper-test/mealAssign.js';
import { yearRecap, recapRows } from '/tmp/piper-test/yearRecap.js';

// --- detection
assert.deepEqual(detectLinkImport('https://chatgpt.com/share/abc-123'), { kind: 'aichat', source: 'ChatGPT' });
assert.deepEqual(detectLinkImport('https://chat.openai.com/share/abc'), { kind: 'aichat', source: 'ChatGPT' });
assert.deepEqual(detectLinkImport('https://claude.ai/share/xyz'), { kind: 'aichat', source: 'Claude' });
assert.deepEqual(detectLinkImport('https://gemini.google.com/share/xyz'), { kind: 'aichat', source: 'Gemini' });
assert.deepEqual(detectLinkImport('https://g.co/gemini/share/xyz'), { kind: 'aichat', source: 'Gemini' });
assert.deepEqual(detectLinkImport('https://www.instagram.com/reel/ABC123/'), { kind: 'reel', source: 'Instagram' });
assert.deepEqual(detectLinkImport('https://www.facebook.com/reel/123'), { kind: 'reel', source: 'Facebook' });
assert.deepEqual(detectLinkImport('https://fb.watch/abc/'), { kind: 'reel', source: 'Facebook' });
assert.equal(detectLinkImport('https://chatgpt.com/c/abc'), null, 'non-share chat is not importable');
assert.equal(detectLinkImport('https://example.com/recipe'), null);
assert.equal(detectLinkImport('not a url'), null);
assert.equal(detectLinkImport('javascript:alert(1)'), null);

// --- assignment
let map = {};
map = setAssignment(map, 'w0:Fri:Dinner', { cook: ' Brandon ', cleanup: 'Lisa' });
assert.deepEqual(map['w0:Fri:Dinner'], { cook: 'Brandon', cleanup: 'Lisa' });
assert.equal(assignmentLabel(map['w0:Fri:Dinner']), '👩‍🍳 Brandon cooks · 🧽 Lisa cleans up');
assert.equal(hasAssignment({}), false);
map = setAssignment(map, 'w0:Fri:Dinner', { cook: '', cleanup: '' });
assert.equal(map['w0:Fri:Dinner'], undefined, 'empty assignment removes key');
map = setAssignment(map, 'w0:Sat:Dinner', { cook: 'Abbie' });
assert.deepEqual(knownNames(map, ['Brandon', 'abbie']), ['Brandon', 'abbie']);
const txt = assignmentShareText([
  { day: 'Fri', meal: 'Dinner', title: 'Tacos', assignment: { cook: 'Brandon', cleanup: 'Lisa' } },
  { day: 'Sat', meal: 'Dinner', title: 'Pizza', assignment: {} },
], '12/25–12/31');
assert.ok(txt.includes('Fri Dinner: Tacos') && txt.includes('Cook: Brandon · Cleanup: Lisa'));
assert.ok(!txt.includes('Pizza'), 'unassigned meals omitted');

// --- recap (honest stats only)
const y = 2026;
const recipes = [
  { id: 'a', title: 'Tacos', favorite: true, madeCount: 5, savedAt: Date.UTC(y, 2, 1) },
  { id: 'b', title: 'Soup', madeCount: 2, savedAt: Date.UTC(y - 1, 5, 1) },
  { id: 'r1', title: 'Seed', madeCount: 99, savedAt: Date.UTC(y, 0, 1) },
  { id: 't', title: 'Trial', trial: true, madeCount: 7 },
];
const plan = { 'w0:Fri:Dinner': ['a'], 'w0:Sat:Dinner': ['b'], 'w1:Mon:Dinner': ['a'], 'w2:Tue:Dinner': [] };
const r = yearRecap(recipes, plan, { year: y, count: 3 }, y);
assert.equal(r.recipesSavedThisYear, 1);
assert.equal(r.totalRecipes, 3);
assert.equal(r.mostCooked.title, 'Tacos'); assert.equal(r.mostCooked.count, 5);
assert.equal(r.totalCooks, 7, 'seed/trial cooks excluded');
assert.equal(r.weeksPlanned, 2); assert.equal(r.mealsPlanned, 3);
assert.equal(r.tripsConcluded, 3);
const bare = yearRecap([{ id: 'x', title: 'X' }], {}, null, y);
assert.equal(bare.recipesSavedThisYear, null); assert.equal(bare.mostCooked, null);
assert.equal(bare.weeksPlanned, null); assert.equal(bare.tripsConcluded, null);
assert.ok(recapRows(bare).length >= 1 && recapRows(r).length <= 6);

// --- worker extraction (load worker source in a VM, grab internals)
const src = fs.readFileSync(new URL('../worker/src/index.js', import.meta.url), 'utf8')
  .replace('export default {', 'const __default = {');
const ctx = { console, URL, fetch: async () => { throw new Error('no net in tests'); }, setTimeout, clearTimeout, AbortController, Response, crypto };
vm.createContext(ctx);
vm.runInContext(src + '\n;this.__api = { detectLinkImport, extractLinkText, cleanReelCaption, metaContent };', ctx);
const w = ctx.__api;
assert.equal(w.detectLinkImport(new URL('https://claude.ai/share/x')).source, 'Claude');
assert.equal(w.detectLinkImport(new URL('https://www.instagram.com/reel/x')).kind, 'reel');
assert.equal(w.detectLinkImport(new URL('https://example.com/')), null);

// Instagram og:description caption
const igHtml = `<html><head><meta property="og:title" content="x"><meta property="og:description" content="1,234 likes, 56 comments - cookmom on December 20, 2026: &quot;Creamy Garlic Chicken! Ingredients: 2 lb chicken, 1 cup cream, 4 cloves garlic. Instructions: sear chicken, add garlic and cream, simmer 10 minutes and serve over rice tonight.&quot;"></head></html>`;
const igText = w.extractLinkText(igHtml, { kind: 'reel', source: 'Instagram' });
assert.ok(igText.startsWith('Creamy Garlic Chicken'), igText.slice(0, 60));
assert.ok(!igText.includes('likes'), 'like/comment prefix stripped');

// ChatGPT share: recipe embedded in JSON chunks, boilerplate ignored
const recipeChunk = 'Here is your recipe!\\n\\nGarlic Butter Pasta\\nIngredients:\\n- 12 oz pasta\\n- 4 tbsp butter\\n- 3 cloves garlic, minced\\n- 1/2 cup parmesan\\nInstructions:\\n1. Boil pasta in salted water.\\n2. Melt butter, add garlic, stir for 1 minute.\\n3. Toss pasta with sauce and parmesan, then serve.';
const chatHtml = `<html><head><meta property="og:title" content="ChatGPT"></head><body><script>self.__data={"a":"Log in to ChatGPT to save this conversation and see your history across devices and platforms today","b":"${recipeChunk}"}</script></body></html>`;
const chatText = w.extractLinkText(chatHtml, { kind: 'aichat', source: 'ChatGPT' });
assert.ok(chatText.includes('Garlic Butter Pasta'), chatText.slice(0, 80));
assert.ok(!chatText.includes('Log in to ChatGPT'), 'boilerplate chunk dropped');

// Login wall / empty page yields short text (app then falls back gracefully)
const wall = w.extractLinkText('<html><head><meta property="og:title" content="Log in • Instagram"></head><body>Log in</body></html>', { kind: 'reel', source: 'Instagram' });
assert.ok(wall.length < 120);

console.log('test-link: all passed');
