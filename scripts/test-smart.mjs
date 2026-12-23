// Smart pantry / make-ahead / swaps tests.
// Run: npx tsc src/lib/smartPantry.ts src/lib/concludeTrip.ts --module esnext --moduleResolution bundler --target es2022 --outDir /tmp/piper-test (then add .js to the smartPantry import in /tmp/piper-test/concludeTrip.js) && node scripts/test-smart.mjs
import assert from 'node:assert';
import { autoOn, snoozePatch, isSnoozed, learnCadence, purchasePatch, dueForRestock, makeAheadSignal, commonSwaps, DAY } from '/tmp/piper-test/smartPantry.js';
import { concludeTripToPantry } from '/tmp/piper-test/concludeTrip.js';

const now = Date.UTC(2026, 11, 23);
// global / per-item control
assert.equal(autoOn({}, true), true);
assert.equal(autoOn({ auto: false }, true), false);
assert.equal(autoOn({ auto: true }, false), false);
// snooze ~1 week, only when auto applies
assert.equal(snoozePatch({}, true, now).snoozeUntil, now + 7 * DAY);
assert.deepEqual(snoozePatch({ auto: false }, true, now), {});
assert.deepEqual(snoozePatch({}, false, now), {});
assert.equal(isSnoozed({ snoozeUntil: now + DAY }, now), true);
assert.equal(isSnoozed({ snoozeUntil: now - DAY }, now), false);
// cadence learning
assert.equal(learnCadence([now]), undefined);
assert.equal(learnCadence([now - 14 * DAY, now - 7 * DAY, now]), 7);
assert.equal(learnCadence([now - 30 * DAY, now]), 30);
// purchase patch respects opt-out
assert.deepEqual(purchasePatch({ auto: false }, true, now), {});
const pp = purchasePatch({ buyDates: [now - 7 * DAY] }, true, now);
assert.equal(pp.lastBought, now); assert.equal(pp.cadenceDays, 7);
// due for restock
const milk = { inStock: false, cadenceDays: 7, lastBought: now - 8 * DAY };
assert.equal(dueForRestock(milk, true, now), true);
assert.equal(dueForRestock(milk, false, now), false, 'global off = no auto');
assert.equal(dueForRestock({ ...milk, auto: false }, true, now), false, 'per-item opt-out');
assert.equal(dueForRestock({ ...milk, snoozeUntil: now + DAY }, true, now), false, 'snoozed');
assert.equal(dueForRestock({ ...milk, inStock: true }, true, now), false, 'already need it');
assert.equal(dueForRestock({ inStock: false, lastBought: now - 30 * DAY }, true, now), false, 'no cadence learned yet');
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
assert.equal(res.updated, 1);
const m = res.pantry.find(p => p.id === 'p1');
assert.equal(m.inStock, false); assert.equal(m.cadenceDays, 7); assert.equal(m.lastBought, now);
const k = res.pantry.find(p => p.id === 'p2');
assert.equal(k.inStock, true, 'opted-out item untouched'); assert.equal(k.lastBought, undefined);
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
