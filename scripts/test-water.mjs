// Plain water never goes on the grocery list (Brandon, 2026-12-26).
// Purchasable waters stay. Manual/imported items are not filtered.
// Run: node scripts/test-water.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['plainWater.ts']);
const { isPlainWaterIngredient } = await load('plainWater.js');

const plain = [
  'water',
  'Water',
  '2 cups water',
  '1 cup warm water',
  '½ cup cold water',
  '1 1/2 cups water',
  '2-3 cups water',
  '1 cup plus 2 tablespoons water',
  'hot water',
  'lukewarm water (110°F)',
  'room temperature water',
  'room-temp water'.replace('temp', 'temperature'),
  'tap water',
  'filtered water',
  'ice water',
  'ice-cold water',
  'boiling water',
  'water for boiling',
  'water for boiling the pasta',
  '4 quarts water, for cooking pasta',
  'water, divided',
  '1 cup water, divided',
  '1 cup water, plus more as needed',
  'water as needed',
  'additional water if needed',
  'more water as needed',
  'enough water to cover the chicken',
  'water to cover',
  'reserved pasta water',
  '1 cup reserved pasta cooking water',
  'salted water',
  'about 2 cups water',
  '750 ml water',
  '1 liter water',
  'water, at room temperature',
  '2 cups, water',
  '2 cups of water',
];
for (const line of plain) {
  assert.equal(isPlainWaterIngredient(line), true, `plain: ${line}`);
}

const keep = [
  'coconut water',
  '1 cup coconut water',
  'sparkling water',
  'soda water',
  'tonic water',
  'mineral water',
  'rose water',
  '1 tsp rose water',
  'orange blossom water',
  'bottled water',
  '1 bottle water',
  'a bottle of water',
  'case of water',
  'distilled water',
  'flavored water',
  'water chestnuts',
  '1 can water chestnuts, drained',
  'watercress',
  'watermelon juice',
  'chicken broth',
  '1 cup water and 1 tsp salt',
  'chicken broth or water',
  '2 chicken breasts',
  '',
  'salt',
];
for (const line of keep) {
  assert.equal(isPlainWaterIngredient(line), false, `keep: ${line}`);
}

// Wiring: every ingredient -> grocery path filters plain water, while
// manual/imported list entry points do not.
const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/App.tsx', 'utf8');
assert.ok(app.includes("lib/plainWater"), 'App imports plainWater');
assert.ok(/function addToGrocery[\s\S]{0,400}isPlainWaterIngredient/.test(app),
  'addToGrocery (hosting/discover/pantry-missing) filters water');
assert.ok(/addGroceries=[\s\S]{0,400}isPlainWaterIngredient/.test(app),
  'recipe-detail add filters water');
assert.ok(/function plannedEntries[\s\S]{0,600}isPlainWaterIngredient/.test(app),
  'planner entries filter water');
assert.ok(/function smartLines[\s\S]{0,2000}isPlainWaterIngredient/.test(app),
  'smartLines (display of saved recipe items) filters water');
assert.ok(!/function addImported[\s\S]{0,300}isPlainWaterIngredient/.test(app),
  'grocery import (user-typed list) is NOT filtered');

console.log(`test-water: ${plain.length} plain + ${keep.length} keep cases pass`);
