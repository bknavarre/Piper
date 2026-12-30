// Fully-auto grocery (Brandon, 2026-12-30): no Send-to-Grocery button;
// planned meals derive into Grocery, unplan reconciles with undo,
// manual/staple/checked kept, Reset still works.
// Run: node scripts/test-auto-grocery.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../src/lib/i18n.ts', import.meta.url), 'utf8');

// No send button anywhere; quiet auto line in planner actions (Week+Calendar share it)
assert.ok(!app.includes('Send to Grocery'), 'send button label gone');
assert.ok(!app.includes('planner-send') && !css.includes('planner-send'), 'send button class gone');
assert.ok(app.includes('Grocery list updates as you plan'), 'quiet auto line present');
assert.equal((app.match(/renderPlannerActions\(\)/g) || []).length >= 2, true, 'actions used in week + calendar');
assert.ok(i18n.includes('La lista de compras se actualiza mientras planificas'), 'Spanish auto line');
assert.ok(!i18n.includes('"Send to Grocery"'), 'Spanish send string gone');
// Kept paths: manual add, import, reset, finish shopping, hosting + pantry-search explicit adds
for (const keep of ['Reset to this week', 'Finish shopping', 'Import list'])
  assert.ok(app.includes(keep), `kept: ${keep}`);
const hosting = readFileSync(new URL('../src/components/HostingMenu.tsx', import.meta.url), 'utf8');
assert.ok(hosting.includes('Add to grocery list'), 'hosting explicit add kept (unplanned event)');
assert.ok(app.includes('Add missing to Grocery'), 'pantry-search explicit add kept (unplanned recipe)');

// Behavior: plan change derives; unplan removes explicit items, keeps manual/staple/checked
const load = compileLibs(['groceryReconcile.ts']);
const { plannedRecipeIds, reconcileAfterPlanChange, resetRecipeItems } = await load('groceryReconcile.js');
const item = (id, source, extra = {}) => ({ id, name: id, source, checked: false, ...extra });
const before = { 'w0:Mon:Dinner': ['tacos'] };
const after = {}; // unplanned, no button pressed
const removedIds = new Set([...plannedRecipeIds(before)].filter((id) => !plannedRecipeIds(after).has(id)));
const list = [
  item('tortillas', 'Tacos', { sourceRecipeId: 'tacos' }),
  item('paper towels', 'Manual'),
  item('milk', 'Pantry'),
  item('cheese', 'Tacos', { sourceRecipeId: 'tacos', checked: true }),
];
const { kept, removed } = reconcileAfterPlanChange(list, removedIds, new Set(['Tacos']));
assert.deepEqual(removed.map((x) => x.id), ['tortillas']);
assert.deepEqual(kept.map((x) => x.id), ['paper towels', 'milk', 'cheese']);
// Undo = removed items restorable (caller re-adds `removed`)
assert.equal(removed[0].name, 'tortillas');
// Reset still rebuilds from plan: recipe items out, manual + staple stay
assert.deepEqual(resetRecipeItems(list).kept.map((x) => x.id), ['paper towels', 'milk']);
console.log('test-auto-grocery: all assertions passed');
// Pantry-covered section at top of Grocery (Brandon, 2026-12-30)
const budgetAt = app.indexOf('friendly-budget');
const coveredAt = app.indexOf('covered-top');
const buyAt = app.indexOf('best-mix-columns');
assert.ok(budgetAt !== -1 && coveredAt > budgetAt && coveredAt < buyAt, 'covered section below budget, above buy list');
assert.ok(app.includes('In your pantry ({covered.length}) — left off'), 'covered one-line label');
assert.ok(app.includes('showCovered??false'), 'covered collapsed by default, one line');
assert.ok(app.includes('Need it anyway'), 'override moves item to buy list');
assert.ok(i18n.includes('En tu despensa') && i18n.includes('Lo necesito de todos modos'), 'Spanish covered strings');
console.log('test-auto-grocery pantry-top: passed');

// Declutter (Brandon, 2026-12-30): chip row, no explanations, import moved into row
assert.ok(app.includes('className="grocery-tools"'), 'tools chip row');
for (const chip of ['>Reset</button>', 'Scan receipt', 'Import list'])
  assert.ok(app.includes(chip), `chip: ${chip}`);
assert.ok(!app.includes('Changed the plan? Rebuild'), 'reset explanation removed (dialog keeps semantics)');
assert.ok(!app.includes('After shopping, scan the receipt so prices match'), 'receipt explanation removed');
assert.ok(!app.includes('grocery-import-btn'), 'header import button moved into chip row');
assert.ok(app.includes("title:'Reset to this week?'"), 'reset confirm dialog keeps plain semantics');
assert.ok(css.includes('.grocery-tool{') && css.includes('min-height:44px'), 'chips 44px targets');
assert.ok(i18n.includes('"Reset":"Reiniciar"') && i18n.includes('fuera de tu lista'), 'Spanish declutter strings');
console.log('test-auto-grocery declutter: passed');
