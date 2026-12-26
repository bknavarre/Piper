// Hosting menu: guest scaling caps, shareable text, grocery lines.
// Run: node scripts/test-hosting.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['hostingMenu.ts']);
const h = await load('hostingMenu.js');

assert.equal(h.hostingScale(8, 4), 2);
assert.equal(h.hostingScale(4, 4), 1);
assert.equal(h.hostingScale(6, 4), 1.5);
assert.equal(h.hostingScale(2, 4), 0.5);
assert.equal(h.hostingScale(1, 8), 0.5, 'floor 0.5x');
assert.equal(h.hostingScale(40, 4), 4, 'cap 4x');
assert.equal(h.hostingScale(8, undefined), 2, 'default serves 4');
assert.equal(h.scaleLabel(1), 'as written');
assert.equal(h.scaleLabel(2), '2× recipe');

const scaleLine = (line, s) => (s === 1 ? line : line + ' [x' + s + ']');
const recipes = [
  { id: 'a', title: 'Baked Chicken', servings: 4, time: 45, ingredients: ['2 chicken breasts', '1 cup rice'] },
  { id: 'b', title: 'Green Beans', servings: 8, ingredients: ['1 lb green beans'] },
];
const text = h.hostingMenuText(recipes, 8, scaleLine, 'Brandon');
assert.ok(text.includes('Brandon’s menu · 8 guests'));
assert.ok(text.includes('Baked Chicken (2× recipe, 45 min)'));
assert.ok(text.includes('• 2 chicken breasts [x2]'));
assert.ok(text.includes('Green Beans (as written)'));
assert.ok(text.includes('mypiperapp.com'));
assert.deepEqual(h.hostingGroceryLines(recipes, 8, scaleLine),
  ['2 chicken breasts [x2]', '1 cup rice [x2]', '1 lb green beans']);

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/App.tsx', 'utf8');
assert.ok(app.includes('Plan a gathering'), 'planner entry point');
assert.ok(app.includes('scaleLine={scaleIngredient}'), 'uses real ingredient scaler');
const comp = readFileSync(root + 'src/components/HostingMenu.tsx', 'utf8');
assert.ok(comp.includes('Add to grocery list') && comp.includes('Share menu'));
assert.ok(!/randomUUID|structuredClone|allSettled/.test(comp), 'old-WebView safe');
console.log('test-hosting: all checks pass');
