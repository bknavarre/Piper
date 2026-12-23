// Smart pantry / make-ahead / swaps tests.
// Run: npx tsc src/lib/smartPantry.ts src/lib/concludeTrip.ts --module esnext --moduleResolution bundler --target es2022 --outDir /tmp/piper-test (then add .js to the smartPantry import in /tmp/piper-test/concludeTrip.js) && node scripts/test-smart.mjs
import assert from 'node:assert';
import { autoOn, learnCadence, purchasePatch, dueWeeklyStaple, makeAheadSignal, commonSwaps, DAY } from '/tmp/piper-test/smartPantry.js';
import { concludeTripToPantry } from '/tmp/piper-test/concludeTrip.js';

const now = Date.UTC(2026, 11, 23);
// weekly staples: opt-in per item + global toggle
assert.equal(autoOn({ weeklyAuto: true }, true), true);
assert.equal(autoOn({}, true), false, 'not opted in = no auto-add');
assert.equal(autoOn({ weeklyAuto: true }, false), false, 'global off');
assert.equal(learnCadence([now - 14 * DAY, now - 7 * DAY, now]), 7);
const bread = { name: 'Bread', inStock: false, weeklyAuto: true, lastAutoAdded: now - 8 * DAY };
assert.equal(dueWeeklyStaple(bread, true, new Set(), now), true, 'week elapsed = due');
assert.equal(dueWeeklyStaple({ ...bread, lastAutoAdded: now - 2 * DAY }, true, new Set(), now), false, 'not yet a week');
assert.equal(dueWeeklyStaple(bread, true, new Set(['bread']), now), false, 'already on grocery list');
assert.equal(dueWeeklyStaple({ name: 'Milk', inStock: false, weeklyAuto: true }, true, new Set(), now), true, 'never added = due');
assert.equal(dueWeeklyStaple({ ...bread, weeklyAuto: false }, true, new Set(), now), false);
const pp = purchasePatch({ weeklyAuto: true, buyDates: [now - 7 * DAY] }, true, now);
assert.equal(pp.lastBought, now); assert.equal(pp.lastAutoAdded, now, 'buying resets the week');
// conclude trip: global off adds nothing; opt-out item untouched; existing flips to have + learns
const pantry = [
  { id: 'p1', name: 'Milk', category: 'Dairy', inStock: true, store: 'H-E-B', price: 4, buyDates: [now - 7 * DAY] },
  { id: 'p2', name: 'Ketchup', category: 'Pantry', inStock: true, store: 'H-E-B', price: 3, auto: false },
];
const cart = [{ name: '2 gallons milk' }, { name: 'Ketchup' }, { name: 'Eggs' }];
const make = (name, from) => ({ id: 'n-' + name, name, category: from.category || 'Pantry', inStock: true, store: 'H-E-B', price: 1 });
const off = concludeTripToPantry(cart, pantry, make, { autoEnabled: false, now });
assert.equal(off.added.length, 0); assert.equal(off.pantry, pantry);
const res = concludeTripToPantry(cart, pantry, make, { autoEnabled: true, now });
assert.deepEqual(res.added.map(x => x.name), ['Eggs']);
assert.equal(res.updated, 2);
const m = res.pantry.find(p => p.id === 'p1');
assert.equal(m.inStock, false); assert.equal(m.cadenceDays, 7); assert.equal(m.lastBought, now);
const k = res.pantry.find(p => p.id === 'p2');
assert.equal(k.inStock, false, 'conclude choice adds regardless of weekly toggle'); assert.equal(k.lastBought, now);
// make-ahead signals
assert.equal(makeAheadSignal({ instructions: ['Marinate the chicken overnight in the fridge.'] }).label, 'Marinate ahead');
assert.equal(makeAheadSignal({ instructions: ['Thaw the turkey in the refrigerator.'] }).label, 'Thaw ahead');
assert.equal(makeAheadSignal({ instructions: ['Soak beans overnight, then drain.'] }).label, 'Soak ahead');
assert.equal(makeAheadSignal({ instructions: ['Chill overnight before slicing.'] }).label, 'Make ahead');
assert.equal(makeAheadSignal({ instructions: ['Marinate for 30 minutes.', 'Bake 20 minutes.'] }), null, 'short marinade is not make-ahead');
assert.equal(makeAheadSignal({ title: 'Weeknight Pasta', instructions: ['Boil pasta.', 'Toss with sauce.'] }), null);
// swaps
assert.ok(commonSwaps('2 tbsp butter').includes('Olive oil'));
assert.ok(commonSwaps('1 cup milk').length >= 2);
assert.deepEqual(commonSwaps('1 tsp smoked paprika'), []);
console.log('smart tests: all passed');
