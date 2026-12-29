// Grocery naming: how much of what, no prep descriptions (Brandon, 2026-12-29).
// "3 slices, uncooked bacon, diced" must shop as "3 slices of bacon".
// Run: node scripts/test-grocery-name.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['groceryName.ts', 'plainWater.ts']);
const { rejoinCommaNoun } = await load('groceryName.js');
const { isPlainWaterIngredient } = await load('plainWater.js');

// The exact reported case + variants: amount, comma, food, comma, prep.
const rejoined = [
  ['3 slices, uncooked bacon, diced', '3 slices of bacon'],
  ['3 slices, bacon, diced', '3 slices of bacon'],
  ['3 slices, diced bacon', '3 slices of bacon'],
  ['8 slices, Canadian bacon', '8 slices of Canadian bacon'],
  ['2 cloves, garlic, minced', '2 cloves of garlic'],
  ['3 cloves, minced garlic', '3 cloves of garlic'],
  ['1 head, garlic', '1 head of garlic'],
  ['1 bunch, fresh cilantro, chopped', '1 bunch of fresh cilantro'],
  ['2 stalks, celery, diced', '2 stalks of celery'],
  ['1/2 stick, unsalted butter, softened', '1/2 stick of unsalted butter'],
  ['½ stick, butter, melted', '½ stick of butter'],
  ['1 1/2 cups, shredded cheddar cheese', '1 1/2 cups of cheddar cheese'],
  ['2 cups, flour, sifted', '2 cups of flour'],
  ['1 lb, ground beef, divided', '1 lb of ground beef'],
  ['2-3 slices, bacon', '2-3 slices of bacon'],
  ['1 can, diced tomatoes, drained', '1 can of diced tomatoes'],
  ['1 (15 oz) can, black beans, drained and rinsed', '1 (15 oz) can of black beans'],
  ['1 package, cream cheese, softened', '1 package of cream cheese'],
  ['3, large eggs, beaten', '3 large eggs'],
  ['2 large, eggs', '2 large eggs'],
  ['3 slices thick-cut, bacon, diced', '3 slices of thick-cut bacon'],
  ['4 pieces, boneless skinless chicken breast', '4 pieces of boneless skinless chicken breast'],
  ['1 cup, cooked rice', '1 cup of rice'],
  // Inverted: food first, amount after the comma.
  ['bacon, 3 slices, diced', '3 slices of bacon'],
  ['garlic, 3 cloves, minced', '3 cloves of garlic'],
];
for (const [input, expected] of rejoined) {
  assert.equal(rejoinCommaNoun(input), expected, input);
}

// Normal lines already carry their noun: untouched.
const untouched = [
  '1 onion, diced',
  '2 cups flour, sifted',
  '3 slices bacon, diced',
  '8 slices Canadian bacon',
  '1 lb ground beef, divided',
  '1 cup milk, divided',
  'salt, to taste',
  '1 (15 oz) can black beans, drained',
  '2 large eggs, beaten',
  '1/2 cup butter, softened',
  'kosher salt and black pepper, to taste',
  '1 cup water, divided',
  '2 cups water',
  'bacon',
  '3 slices',
];
for (const line of untouched) {
  assert.equal(rejoinCommaNoun(line), line, `untouched: ${line}`);
}

// Water filter still sees plain water after rejoining; purchasable stays.
assert.equal(isPlainWaterIngredient(rejoinCommaNoun('2 cups, water')), true);
assert.equal(isPlainWaterIngredient(rejoinCommaNoun('1 cup, coconut water')), false);

// Wiring: groceryTidy (parseIng/smartLines/cleanIngredient path) rejoins,
// and merged count lines read "3 slices of bacon", not "3 slices bacon".
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.ok(/rejoinCommaNoun/.test(app), 'App.tsx uses rejoinCommaNoun');
assert.ok(/function groceryTidy[\s\S]{0,900}rejoinCommaNoun/.test(app),
  'groceryTidy rejoins comma nouns so parseIng/smartLines/merging see the food');
assert.ok(/count:'\)\?' of '/.test(app) || /startsWith\('count:'\)\s*\?\s*' of '/.test(app),
  'merged count-unit lines insert "of"');

assert.ok(/sausage\|bacon\|ham/.test(app), 'bacon/ham classify as Meat, not Pantry');
console.log('grocery-name tests: all passed');
