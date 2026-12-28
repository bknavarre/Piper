// Measurement conversion toggle (Brandon, 2026-12-28): US <-> Metric display
// conversion for UK/NZ/IE expansion. Display only — saved recipes unchanged.
// Run: node scripts/test-units.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['units.ts']);
const { convertMeasurements, defaultUnitSystem, resolveUnitSystem } = await load('units.js');
const M = t => convertMeasurements(t, 'metric');
const U = t => convertMeasurements(t, 'us');

// Locale guess + saved choice wins
assert.equal(defaultUnitSystem('en-US'), 'us');
assert.equal(defaultUnitSystem('en-GB'), 'metric');
assert.equal(defaultUnitSystem('en-AU'), 'metric');
assert.equal(defaultUnitSystem('en-NZ'), 'metric');
assert.equal(defaultUnitSystem('en-IE'), 'metric');
assert.equal(defaultUnitSystem('en-CA'), 'metric');
assert.equal(defaultUnitSystem('en'), 'us');
assert.equal(resolveUnitSystem('metric', 'en-US'), 'metric');
assert.equal(resolveUnitSystem('us', 'en-GB'), 'us');
assert.equal(resolveUnitSystem(undefined, 'en-GB'), 'metric');
assert.equal(resolveUnitSystem('bogus', 'en-US'), 'us');

// US -> Metric: volume
assert.equal(M('1 cup flour'), '240 ml flour');
assert.equal(M('2 cups flour'), '480 ml flour');
assert.equal(M('1/2 cup sugar'), '120 ml sugar');
assert.equal(M('½ cup sugar'), '120 ml sugar');
assert.equal(M('1 1/2 cups milk'), '360 ml milk');
assert.equal(M('1½ cups milk'), '360 ml milk');
assert.equal(M('1/3 cup oil'), '80 ml oil');
assert.equal(M('1/4 cup cocoa'), '60 ml cocoa');
assert.equal(M('1 tablespoon olive oil'), '15 ml olive oil');
assert.equal(M('2 tbsp olive oil'), '30 ml olive oil');
assert.equal(M('1 teaspoon salt'), '5 ml salt');
assert.equal(M('1/2 tsp baking soda'), '2.5 ml baking soda');
assert.equal(M('1/4 teaspoon cayenne pepper'), '1.25 ml cayenne pepper');
assert.equal(M('8 fl oz milk'), '240 ml milk');
assert.equal(M('1 pint cream'), '475 ml cream');
assert.equal(M('1 quart stock'), '950 ml stock');
assert.equal(M('1 gallon milk'), '3.8 l milk');
assert.equal(M('5 cups water'), '1.2 l water');

// US -> Metric: weight
assert.equal(M('1 oz cheese'), '30 g cheese');
assert.equal(M('8 ounces cream cheese'), '230 g cream cheese');
assert.equal(M('1 lb ground beef'), '450 g ground beef');
assert.equal(M('1.5 lb chicken'), '680 g chicken');
assert.equal(M('2 lbs potatoes'), '910 g potatoes');
assert.equal(M('2.2 lb flour'), '1 kg flour');
assert.equal(M('1 (14 oz) can diced tomatoes'), '1 (400 g) can diced tomatoes');
assert.equal(M('8-ounce steak'), '230 g steak');

// Butter stick is a package size; celery stick is not
assert.equal(M('1 stick (8 tablespoons) unsalted butter'), '115 g unsalted butter');
assert.equal(M('1 stick butter, melted'), '115 g butter, melted');
assert.equal(M('1/2 stick butter'), '55 g butter');
assert.equal(M('2 sticks celery, chopped'), '2 sticks celery, chopped');
assert.equal(U('115 g butter'), '4 oz butter');

// Ranges share one converted unit
assert.equal(M('1-2 cups stock'), '240–480 ml stock');
assert.equal(M('2 to 3 tablespoons oil'), '30–45 ml oil');
assert.equal(U('100-200 ml milk'), '3½–7 fl oz milk');
assert.equal(M('350-375°F'), '180–190°C');

// Temperatures: oven chart values, food temps to the degree
assert.equal(M('Bake at 350°F for 30 minutes'), 'Bake at 180°C for 30 minutes');
assert.equal(M('Preheat to 325 degrees F'), 'Preheat to 165°C');
assert.equal(M('Cook chicken to 165°F'), 'Cook chicken to 74°C');
assert.equal(M('Warm water (110°F)'), 'Warm water (43°C)');
assert.equal(U('Bake at 180°C'), 'Bake at 350°F');
assert.equal(U('Bake at 200°C (180°C fan)'), 'Bake at 400°F (350°F fan)');
assert.equal(U('Cook to 74°C'), 'Cook to 165°F');
assert.equal(U('Gas mark 4'), '350°F');
assert.equal(M('Gas mark 4'), 'Gas mark 4');

// Length / pans
assert.equal(M('9x13-inch baking dish'), '23x33 cm baking dish');
assert.equal(M('9-inch pie pan'), '23 cm pie pan');
assert.equal(M('Cut into 2-inch pieces'), 'Cut into 5 cm pieces');
assert.equal(U('23x33 cm tin'), '9x13 inches tin');
assert.equal(U('20 cm cake tin'), '8 inches cake tin');

// Metric -> US: spoons, cups, fractions preserved
assert.equal(U('5 ml vanilla'), '1 tsp vanilla');
assert.equal(U('2.5 ml baking soda'), '½ tsp baking soda');
assert.equal(U('15 ml olive oil'), '1 tbsp olive oil');
assert.equal(U('30 ml olive oil'), '2 tbsp olive oil');
assert.equal(U('240 ml flour'), '1 cup flour');
assert.equal(U('480 ml milk'), '2 cups milk');
assert.equal(U('120 ml sugar'), '½ cup sugar');
assert.equal(U('80 ml oil'), '⅓ cup oil');
assert.equal(U('500 ml stock'), '2 cups stock');
assert.equal(U('1 l stock'), '4¼ cups stock');
assert.equal(U('100 ml milk'), '3½ fl oz milk');
assert.equal(U('225 g cheese'), '8 oz cheese');
assert.equal(U('400 g diced tomatoes'), '14 oz diced tomatoes');
assert.equal(U('500 g ground beef'), '1.1 lb ground beef');
assert.equal(U('1 kg flour'), '2.2 lb flour');
assert.equal(U('250g butter'), '9 oz butter');
assert.equal(U('250ml cream'), '1 cup cream');

// Already in the target system: untouched, formatting preserved
assert.equal(M('240 ml flour'), '240 ml flour');
assert.equal(M('500 g beef'), '500 g beef');
assert.equal(M('Bake at 180°C'), 'Bake at 180°C');
assert.equal(U('1 cup flour'), '1 cup flour');
assert.equal(U('1 1/2 cups milk'), '1 1/2 cups milk');
assert.equal(U('Bake at 350°F'), 'Bake at 350°F');

// Parenthetical equivalents collapse instead of duplicating
assert.equal(M('2 cups (500 ml) flour'), '500 ml flour');
assert.equal(U('2 cups (500 ml) flour'), '2 cups flour');
assert.equal(M('8 oz (225 g) cream cheese'), '225 g cream cheese');
assert.equal(U('225 g (8 oz) cream cheese'), '8 oz cream cheese');
assert.equal(M('1 cup (240 ml) milk'), '240 ml milk');

// No quantity+unit, no conversion
for (const t of [
  'Pinch of salt', '1 pinch cayenne', 'Dash of hot sauce', '2 cans black beans',
  '1 package yeast', '3 cloves garlic', '8 slices Canadian bacon', 'Salt to taste',
  'Serves 4 (makes 8 halves)', 'Bake 30 minutes', '1 lemon, juiced', '2 garlic bulbs',
  '1 cupcake liner', 'Add 1 to the bowl', 'Cooking spray', 'Freshly ground black pepper',
]) {
  assert.equal(M(t), t, `metric should not change: ${t}`);
  assert.equal(U(t), t, `us should not change: ${t}`);
}

// Whole recipe lines (the Eggs Benedict page Brandon photographed)
assert.equal(M('1 tablespoon freshly squeezed lemon juice'), '15 ml freshly squeezed lemon juice');
assert.equal(M('3 large egg yolks'), '3 large egg yolks');
assert.equal(M('2 tablespoons distilled white vinegar'), '30 ml distilled white vinegar');
assert.equal(M('8 large eggs'), '8 large eggs');
assert.equal(M('2 tablespoons chopped parsley, for garnish'), '30 ml chopped parsley, for garnish');

// Wiring: toggle in onboarding + Prefs, display surfaces convert, editor and
// saved text do not.
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.match(app, /units\?:UnitSystem/, 'prefs carry the saved choice');
assert.match(app, /How do you measure\?/, 'onboarding asks');
assert.match(app, /US · cups &amp; ounces/, 'onboarding/Prefs US choice');
assert.match(app, /Metric · grams &amp; ml/, 'onboarding/Prefs metric choice');
assert.match(app, /convertMeasurements\(scaleIngredient\(x,scale\),units\)/, 'recipe detail converts after scaling');
assert.match(app, /convertMeasurements\(x,units\)/, 'instructions convert (temps)');
assert.match(app, /<Cook recipe=\{cooking\} scale=\{cookScale\} units=\{resolveUnitSystem\(prefs\.units\)\}/, 'cook mode gets units');
assert.match(app, /convertMeasurements\(steps\[step\],units\)/, 'cook step converts');
assert.match(app, /convertMeasurements\(tidyIngredient\(item\.name\),units\)/, 'grocery list converts');
assert.ok(!/convertMeasurements\([^)]*setRecipes/.test(app), 'conversion never writes saved recipes');

console.log('test-units: all checks pass');
