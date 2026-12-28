// OCR garble + amount-preservation (Brandon, 2026-12-27 cookbook photo).
// Run: node scripts/test-ocr.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['ocrQuality.ts']);
const { assessOcr, hasAmount, amountLines, missingAmounts } = await load('ocrQuality.js');

// Brandon's actual garbled OCR must be flagged.
const garbled = `~ i 25 minutes A se: 10 mi
(7 ¢ ref Lae: 10 minutes I Serves 4 (makes 8 halves)
Bcc NOTION
1SSIC COOSIBERE allel
I a dish that = ; oh Fla en room service whenever we
traveled as a family or
Is band, Van Halen. He called it Eggy Benny, and I
considered doing the same here`;
assert.equal(assessOcr(garbled, 42).garbled, true, 'Brandon sample garbled');
assert.equal(assessOcr(garbled).garbled, true, 'garbled even without confidence');

// Clean recipe text must not be flagged.
const clean = `Classic Eggs Benedict
Prep: 10 minutes Cook: 25 minutes Serves 4 (makes 8 halves)
Ingredients
1 stick (8 tablespoons) unsalted butter
1 tablespoon freshly squeezed lemon juice
3 large egg yolks
1 teaspoon Dijon mustard
Kosher salt
¼ teaspoon cayenne pepper
2 tablespoons distilled white vinegar
8 large eggs
8 slices Canadian bacon
4 English muffins, split and lightly toasted
2 tablespoons chopped parsley, for garnish
Directions
Toast the muffins until golden. Poach the eggs in simmering water
for 3 minutes, then assemble and spoon the hollandaise over top.`;
assert.equal(assessOcr(clean, 92).garbled, false, 'clean recipe not garbled');
assert.equal(assessOcr(clean).garbled, false, 'clean without confidence');
assert.equal(assessOcr('').garbled, false, 'empty is not garbled, just empty');

// Amount detection incl. fractions at line starts (the dropped-amount bug).
for (const line of [
  '2 cups flour', '1 1/2 teaspoons baking powder', '½ cup butter',
  '1½ lb chicken thighs', '1/4 teaspoon cayenne', '400g spaghetti',
  '2-3 cloves garlic, minced', '8 large eggs', 'one onion, diced',
  'a pinch of salt', '• 3 tablespoons olive oil', '1 (14 oz) can tomatoes',
  '¾ cup sugar', '2.5 cups milk',
]) assert.equal(hasAmount(line), true, `amount: ${line}`);
for (const line of [
  'Salt to taste', 'Eggs', 'Canadian bacon', 'Fresh parsley, chopped',
  'Preheat the oven to 350 degrees', '',
]) assert.equal(hasAmount(line), false, `no amount: ${line}`);

assert.ok(amountLines(clean).length >= 5, 'quantity lines found in clean text');

// Organize dropping amounts must be caught; keeping them must pass.
assert.equal(missingAmounts(
  ['English muffins', 'Canadian bacon', 'Eggs', 'Butter', 'Lemon juice', 'Egg yolks', 'Dijon mustard', 'Vinegar', 'Parsley'], clean),
  true, 'amount-less organize from quantity source flagged');
assert.equal(missingAmounts(
  ['4 English muffins', '8 slices Canadian bacon', '8 large eggs',
   '1/2 cup butter', 'Salt to taste'], clean),
  false, 'amounts preserved passes');
assert.equal(missingAmounts(['Eggs', 'Bacon', 'Muffins'], garbled),
  true, 'zero amounts at all flagged');
assert.equal(missingAmounts(['2 eggs', 'Salt to taste'], clean),
  false, 'tiny lists not flagged');

// Wiring in App.tsx.
const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/App.tsx', 'utf8');
assert.ok(app.includes('lib/ocrQuality'), 'App imports ocrQuality');
assert.ok(/tessedit_pageseg_mode/.test(app), 'PSM set explicitly');
assert.ok(/preserve_interword_spaces/.test(app), 'interword spaces preserved');
assert.ok(/preprocessForOcr/.test(app), 'image preprocessed before OCR');
assert.ok(/missingAmounts\(/.test(app), 'organize validates amounts');
assert.ok(/read the photo instead/i.test(app), 'AI-read offer shown, not silent');

console.log('test-ocr: garble, amounts, missing-amount and wiring cases pass');
