// Grocery stale-items fix (Brandon, 2026-12-29): Lisa changed the week's
// recipes but the old recipes' items stayed on the grocery list.
// Run: node scripts/test-grocery-reconcile.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['groceryReconcile.ts']);
const { plannedRecipeIds, reconcileAfterPlanChange, resetRecipeItems, resetCompletedIds, isRecipeSourced } =
  await load('groceryReconcile.js');

const item = (id, source, extra = {}) => ({ id, name: id, source, checked: false, ...extra });

// --- Lisa scenario -------------------------------------------------------
// Week had Tacos + Lasagna; explicit items for both were on the list.
// Lisa swaps Lasagna -> Stir Fry. Lasagna items must go, Tacos stay.
const before = { 'w0:Mon:Dinner': ['tacos'], 'w0:Tue:Dinner': ['lasagna'] };
const after = { 'w0:Mon:Dinner': ['tacos'], 'w0:Tue:Dinner': ['stirfry'] };
const titles = { tacos: 'Tacos', lasagna: 'Lasagna', stirfry: 'Stir Fry' };
const prevIds = plannedRecipeIds(before);
const nowIds = plannedRecipeIds(after);
const removedIds = new Set([...prevIds].filter((id) => !nowIds.has(id)));
const removedTitles = new Set([...removedIds].map((id) => titles[id]));
assert.deepEqual([...removedIds], ['lasagna']);

const list = [
  item('tortillas', 'Tacos', { sourceRecipeId: 'tacos' }),
  item('ricotta', 'Lasagna', { sourceRecipeId: 'lasagna' }),
  item('noodles', 'Lasagna'), // legacy item, title only
  item('paper towels', 'Manual'),
  item('milk', 'Pantry'), // weekly staple
  item('parmesan', 'Lasagna', { sourceRecipeId: 'lasagna', checked: true }), // already bought
  item('saffron', 'Paella'), // added from a recipe never planned: keep
  item('party dip', 'Hosting menu'),
];
const { kept, removed } = reconcileAfterPlanChange(list, removedIds, removedTitles);
assert.deepEqual(removed.map((x) => x.id), ['ricotta', 'noodles']);
assert.deepEqual(
  kept.map((x) => x.id),
  ['tortillas', 'paper towels', 'milk', 'parmesan', 'saffron', 'party dip'],
);

// Same recipe still planned another day/week: nothing removed.
const moved = { 'w0:Mon:Dinner': ['tacos'], 'w1:Tue:Dinner': ['lasagna'] };
const stillIds = plannedRecipeIds(moved);
const noneRemoved = new Set([...prevIds].filter((id) => !stillIds.has(id)));
assert.equal(reconcileAfterPlanChange(list, noneRemoved, new Set()).removed.length, 0);

// Drag Monday -> Tuesday (same ids): no reconcile churn.
const dragged = { 'w0:Tue:Dinner': ['tacos'], 'w0:Mon:Dinner': ['lasagna'] };
const dragRemoved = new Set([...prevIds].filter((id) => !plannedRecipeIds(dragged).has(id)));
assert.equal(dragRemoved.size, 0);

// --- Reset to this week --------------------------------------------------
// All recipe-sourced base items go (checked too); manual + staples stay.
const reset = resetRecipeItems(list);
assert.deepEqual(
  reset.kept.map((x) => x.id),
  ['paper towels', 'milk'],
);
assert.equal(reset.removed.length, list.length - 2);
assert.equal(isRecipeSourced(item('x', 'Manual')), false);
assert.equal(isRecipeSourced(item('x', undefined)), false);

// Completed: this week's checked-off planned items come back unchecked;
// other weeks' completed ids are untouched.
assert.deepEqual(
  resetCompletedIds(['plan|w0:Mon:Dinner|tacos|0', 'plan|w1:Mon:Dinner|soup|1', 'abc#2'], 'w0'),
  ['plan|w1:Mon:Dinner|soup|1', 'abc#2'],
);

// --- Wiring --------------------------------------------------------------
const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/App.tsx', 'utf8');
assert.ok(app.includes('lib/groceryReconcile'), 'App imports groceryReconcile');
assert.ok(/reconcileAfterPlanChange/.test(app), 'auto-reconcile wired');
assert.ok(app.includes('Reset to this week'), 'reset button present');
assert.ok(/sourceRecipeId/.test(app), 'explicit items carry sourceRecipeId');

console.log('test-grocery-reconcile: Lisa scenario, reset, completed, wiring pass');
