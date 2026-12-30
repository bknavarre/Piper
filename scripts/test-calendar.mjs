// Calendar planner Variant C (Brandon Dec 30 2026): show-meal toggle
// guard, shared-ingredient apportioning, enabled-only totals, ~ estimate
// style (no "about"), and grocery staying full-plan.
// Run: node scripts/test-calendar.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { compileLibs } from './_compile.mjs';
const load = compileLibs(['calendarPlan.ts', 'i18n.ts']);
const {
  normalizeShownMeals, toggleShownMeal, apportionLinePrices, slotPrice,
  dayEnabledTotal, weekEnabledTotal, sumKcal, formatTildePrice,
  tildeRange, budgetCardLabel, disabledMealsHint,
} = await load('calendarPlan.js');
const { ES, translateText } = await load('i18n.js');

// Normalize: canonical order, junk dropped, empty -> all (never stranded)
assert.deepEqual(normalizeShownMeals(['Dinner', 'Breakfast']), ['Breakfast', 'Dinner']);
assert.deepEqual(normalizeShownMeals([]), ['Breakfast', 'Lunch', 'Dinner']);
assert.deepEqual(normalizeShownMeals(undefined), ['Breakfast', 'Lunch', 'Dinner']);
assert.deepEqual(normalizeShownMeals(['Brunch']), ['Breakfast', 'Lunch', 'Dinner']);

// Toggle + last-enabled guard
assert.deepEqual(toggleShownMeal(['Breakfast', 'Lunch', 'Dinner'], 'Breakfast'), ['Lunch', 'Dinner']);
assert.deepEqual(toggleShownMeal(['Dinner'], 'Dinner'), ['Dinner']); // can't turn last off
assert.deepEqual(toggleShownMeal(['Dinner'], 'Lunch'), ['Lunch', 'Dinner']);
assert.deepEqual(toggleShownMeal(['Breakfast', 'Dinner'], 'Lunch'), ['Breakfast', 'Lunch', 'Dinner']);

// Apportioning: shared rice line split across two dinners, chicken line
// wholly Monday's, manual line (no plan members) ignored.
const prices = apportionLinePrices([
  { price: 4, memberSlots: ['w0:Mon:Dinner', 'w0:Tue:Dinner'] },
  { price: 12, memberSlots: ['w0:Mon:Dinner'] },
  { price: 3, memberSlots: ['w0:Mon:Breakfast'] },
  { price: 9, memberSlots: [] },
]);
assert.equal(slotPrice(prices, 'w0', 'Mon', 'Dinner'), 14);
assert.equal(slotPrice(prices, 'w0', 'Tue', 'Dinner'), 2);
assert.equal(slotPrice(prices, 'w0', 'Mon', 'Breakfast'), 3);

// Enabled-only totals recompute when meals hide
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
assert.equal(dayEnabledTotal(prices, 'w0', 'Mon', ['Breakfast', 'Lunch', 'Dinner']), 17);
assert.equal(dayEnabledTotal(prices, 'w0', 'Mon', ['Dinner']), 14);
assert.equal(weekEnabledTotal(prices, 'w0', days, ['Breakfast', 'Lunch', 'Dinner']), 19);
assert.equal(weekEnabledTotal(prices, 'w0', days, ['Dinner']), 16);

// Kcal: complete only when every planned meal has nutrition
assert.deepEqual(sumKcal([410, 890]), { kcal: 1300, complete: true });
assert.deepEqual(sumKcal([410, undefined]), { kcal: 410, complete: false });
assert.deepEqual(sumKcal([]), { kcal: 0, complete: false });

// ~ house style, never "about"
assert.equal(formatTildePrice(13.6), '~$14');
assert.equal(formatTildePrice(0), '~$0');
assert.equal(tildeRange(140).label, '~$123–$157');
assert.equal(budgetCardLabel(['Breakfast', 'Lunch', 'Dinner'], 140, 160), 'Week ~$123–$157 of $160');
assert.equal(budgetCardLabel(['Dinner'], 85, 160), 'Dinners ~$75–$95 of $160');
assert.ok(!budgetCardLabel(['Dinner'], 85, 160).includes('about'));
assert.equal(disabledMealsHint(['Dinner']), 'Breakfast & lunch off — turn on above');
assert.equal(disabledMealsHint(['Breakfast', 'Dinner']), 'Lunch off — turn on above');
assert.equal(disabledMealsHint(['Breakfast', 'Lunch', 'Dinner']), '');

// Grocery stays full-plan: toggling shown meals must not filter the
// grocery derivation, and the calendar wiring must not mutate the plan.
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.ok(app.includes("plannedEntries(recipes,plan,activeScope,favoriteStores[0])"),
  'grocery plannedEntries must stay unfiltered by shown meals');
assert.ok(!/plannedEntries\([^)]*shown/.test(app), 'shown meals leaked into grocery derivation');
assert.ok(app.includes('toggleShownMeal'), 'calendar toggle wiring missing');
assert.ok(app.includes('Estimates — scan your receipt for your real prices'),
  'honest estimate line missing');
assert.ok(!app.includes('Week about $') && !app.includes('Dinners about $'),
  '"about" estimate wording must not return');

// Spanish for the new calendar strings
for (const en of ['Week', 'Calendar', 'Show meals',
  'Estimates — scan your receipt for your real prices']) {
  assert.ok(ES[en] && ES[en] !== en, `missing Spanish for: ${en}`);
}
assert.ok(translateText('Dinners ~$80–$90 of $160', 'es').includes('Cenas'));
assert.ok(translateText('Breakfast & lunch off — turn on above', 'es').includes('Desayuno'));

console.log('test-calendar: all checks pass');
