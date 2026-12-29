import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';
const load = compileLibs(['planMove.ts']);
const { moveMealSlot } = await load('planMove.js');

// Move Monday dinner -> empty Tuesday dinner
let r = moveMealSlot({ 'w0:Mon:Dinner': ['tacos'] }, 'w0:Mon:Dinner', 'w0:Tue:Dinner');
assert.equal(r.kind, 'move');
assert.deepEqual(r.next, { 'w0:Tue:Dinner': ['tacos'] });

// Swap with an occupied slot — nothing lost
r = moveMealSlot(
  { 'w0:Mon:Dinner': ['tacos'], 'w0:Tue:Dinner': ['soup'], 'w0:Wed:Lunch': ['salad'] },
  'w0:Mon:Dinner', 'w0:Tue:Dinner');
assert.equal(r.kind, 'swap');
assert.deepEqual(r.next['w0:Mon:Dinner'], ['soup']);
assert.deepEqual(r.next['w0:Tue:Dinner'], ['tacos']);
assert.deepEqual(r.next['w0:Wed:Lunch'], ['salad']); // untouched

// Within-day reorder (breakfast <-> dinner) is the same swap
r = moveMealSlot(
  { 'w0:Mon:Breakfast': ['eggs'], 'w0:Mon:Dinner': ['tacos'] },
  'w0:Mon:Breakfast', 'w0:Mon:Dinner');
assert.equal(r.kind, 'swap');
assert.deepEqual(r.next['w0:Mon:Dinner'], ['eggs']);
assert.deepEqual(r.next['w0:Mon:Breakfast'], ['tacos']);

// Specials (Leftovers / Eating Out) move like recipes
r = moveMealSlot({ 'w0:Fri:Dinner': ['Leftovers'] }, 'w0:Fri:Dinner', 'w0:Sat:Dinner');
assert.equal(r.kind, 'move');
assert.deepEqual(r.next, { 'w0:Sat:Dinner': ['Leftovers'] });

// No-ops: same slot, empty source, empty-array source
const base = { 'w0:Mon:Dinner': ['tacos'], 'w0:Tue:Dinner': [] };
assert.equal(moveMealSlot(base, 'w0:Mon:Dinner', 'w0:Mon:Dinner').kind, 'noop');
assert.equal(moveMealSlot(base, 'w0:Tue:Dinner', 'w0:Mon:Dinner').kind, 'noop');
assert.equal(moveMealSlot(base, 'w0:Thu:Dinner', 'w0:Mon:Dinner').kind, 'noop');
assert.equal(moveMealSlot(base, 'w0:Mon:Dinner', 'w0:Mon:Dinner').next, base);

// Original plan object is never mutated
const orig = { 'w0:Mon:Dinner': ['tacos'], 'w0:Tue:Dinner': ['soup'] };
moveMealSlot(orig, 'w0:Mon:Dinner', 'w0:Tue:Dinner');
assert.deepEqual(orig, { 'w0:Mon:Dinner': ['tacos'], 'w0:Tue:Dinner': ['soup'] });

// Cross-week keys work the same (menu only offers same week, lib doesn't care)
r = moveMealSlot({ 'w0:Sun:Dinner': ['roast'] }, 'w0:Sun:Dinner', 'w1:Mon:Dinner');
assert.equal(r.kind, 'move');
assert.deepEqual(r.next, { 'w1:Mon:Dinner': ['roast'] });

console.log('test-planmove: all checks pass');
