// Recipe content translation (Spanish, Brandon 2026-12-30): ingredients +
// instructions translate for display, saved recipe never changes, amounts
// and food-safety temps preserved exactly, cache means one AI action per
// recipe, dictionary fallback when AI is unavailable.
// Run: node scripts/test-recipe-translate.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { compileLibs } from './_compile.mjs';

// localStorage shim for cache tests
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
};

const load = compileLibs(['recipeTranslate.ts', 'i18n.ts']);
const {
  recipeContentHash, cachedTranslation, storeTranslation, sanitizeTranslation,
  dictionaryTranslateIngredient, dictionaryTranslateRecipe, looksSpanishRecipe,
  amountsPreserved, numberTokens,
} = await load('recipeTranslate.js');
const { ES } = await load('i18n.js');

const recipe = {
  title: 'Creamy Poblano Chicken',
  ingredients: [
    '2 lb boneless skinless chicken breasts',
    '1 tbsp olive oil',
    '1/2 tsp black pepper',
    '1 1/2 cups heavy cream',
    '3 garlic cloves, minced',
    'Salt to taste',
  ],
  instructions: [
    'Heat oven to 425°F.',
    'Sear chicken 5 to 6 minutes per side, until it reaches 165°F inside.',
    'Simmer 10 minutes. Rest 5 minutes and serve.',
  ],
};
const frozen = JSON.parse(JSON.stringify(recipe));

// Amount tokens: fractions, ranges, temps, decimals
assert.deepEqual(numberTokens('1 1/2 cups at 425°F for 5 to 6 minutes'), ['1', '1/2', '425', '5', '6']);
assert.ok(amountsPreserved('Bake at 350°F for 25 minutes', 'Hornea a 350°F por 25 minutos'));
assert.ok(!amountsPreserved('Cook to 165°F', 'Cocina a 74°C'), 'temp conversion must be rejected');
assert.ok(!amountsPreserved('1/2 tsp salt', '1 cucharadita de sal'), 'changed amount rejected');
assert.ok(!amountsPreserved('2 cups flour', '2 tazas de harina y 1 huevo'), 'added amount rejected');

// Sanitize: good translation passes, original untouched
const good = sanitizeTranslation(recipe, {
  title: 'Pollo cremoso con poblano',
  ingredients: [
    '2 libras de pechugas de pollo sin hueso ni piel',
    '1 cucharada de aceite de oliva',
    '1/2 cucharadita de pimienta negra',
    '1 1/2 tazas de crema espesa',
    '3 dientes de ajo, picado fino',
    'Sal al gusto',
  ],
  instructions: [
    'Calienta el horno a 425°F.',
    'Sella el pollo de 5 a 6 minutos por lado, hasta que llegue a 165°F por dentro.',
    'Cocina a fuego lento 10 minutos. Deja reposar 5 minutos y sirve.',
  ],
});
assert.ok(good);
assert.equal(good.ingredients[1], '1 cucharada de aceite de oliva');
assert.deepEqual(recipe, frozen, 'original recipe must never mutate');

// Sanitize: a line with changed numbers falls back to the original line
const tampered = sanitizeTranslation(recipe, {
  title: 'Pollo',
  ingredients: [...good.ingredients.slice(0, 2), '2 cucharaditas de pimienta negra', ...good.ingredients.slice(3)],
  instructions: ['Calienta el horno a 220°C.', good.instructions[1], good.instructions[2]],
});
assert.equal(tampered.ingredients[2], recipe.ingredients[2], 'altered amount -> original line');
assert.equal(tampered.instructions[0], recipe.instructions[0], 'converted temp -> original line');
assert.equal(tampered.instructions[1], good.instructions[1], 'clean lines still translate');

// Sanitize: wrong line counts reject the whole translation (refund path)
assert.equal(sanitizeTranslation(recipe, { title: 'x', ingredients: ['a'], instructions: good.instructions }), null);
assert.equal(sanitizeTranslation(recipe, null), null);
assert.equal(sanitizeTranslation(recipe, { ingredients: good.ingredients }), null);

// Cache: store once, hit forever, edit busts the hash
assert.equal(cachedTranslation(recipe), null);
storeTranslation(recipe, good);
const hit = cachedTranslation(recipe);
assert.ok(hit && hit.title === good.title, 'cache hit, no second AI action');
const edited = { ...recipe, ingredients: [...recipe.ingredients, '1 lime'] };
assert.equal(cachedTranslation(edited), null, 'edited recipe must not reuse stale translation');
assert.notEqual(recipeContentHash(recipe), recipeContentHash(edited));
assert.equal(recipeContentHash(recipe), recipeContentHash(JSON.parse(JSON.stringify(recipe))), 'hash stable');

// Dictionary fallback: units/foods/prep translate, amounts exact
assert.equal(dictionaryTranslateIngredient('2 tbsp olive oil'), '2 cucharada de aceite de oliva');
assert.ok(dictionaryTranslateIngredient('1/2 tsp black pepper').startsWith('1/2 '));
assert.ok(dictionaryTranslateIngredient('3 garlic cloves, minced').includes('ajo'));
assert.ok(amountsPreserved('1 1/2 cups heavy cream', dictionaryTranslateIngredient('1 1/2 cups heavy cream')));
const basic = dictionaryTranslateRecipe(recipe);
assert.equal(basic.instructions[0], recipe.instructions[0], 'basic mode leaves steps original, labeled in UI');
assert.notEqual(basic.ingredients[1], recipe.ingredients[1]);
assert.deepEqual(recipe, frozen, 'fallback must not mutate original');

// Already-Spanish detection: no button, no wasted AI action
assert.equal(looksSpanishRecipe(recipe), false);
assert.equal(looksSpanishRecipe({
  title: 'Pollo con crema',
  ingredients: ['2 tazas de crema', '1 cucharada de aceite', '1 cebolla picada', 'sal y pimienta al gusto'],
  instructions: ['Calienta el aceite en una sartén.', 'Agrega el pollo y cocina 10 minutos.', 'Mezcla la crema y sirve con arroz.'],
}), true);

// Spanish UI strings for the bar exist
for (const en of ['Translate recipe (uses 1 AI action)', 'Translating…', 'See original', 'See translation',
  'Basic ingredient translation — steps are still in English.']) {
  assert.ok(ES[en] && ES[en] !== en, `missing Spanish for ${en}`);
}

// Wiring: Detail + Cook use the hook, native stays English, explicit tap only
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.ok(app.includes("useRecipeTranslation(recipe,isNative()?'en':resolveLang(prefs.lang),postWorker)"), 'detail gated to web Spanish');
assert.ok(app.includes("lang={isNative()?'en':resolveLang(prefs.lang)}"), 'cook gated to web Spanish');
assert.ok(app.includes('{tr.ingredients.map'), 'detail ingredients translated');
assert.ok(app.includes('{tr.instructions.map'), 'detail instructions translated');
assert.ok(app.includes('const steps=tr.instructions.length'), 'cook steps translated');
const bar = readFileSync(new URL('../src/components/RecipeTranslate.tsx', import.meta.url), 'utf8');
assert.ok(bar.includes('consumeAi'), 'explicit AI metering');
assert.ok(bar.includes('refundAi'), 'failed translation refunds');
assert.ok(bar.includes('cachedTranslation'), 'cache checked before any spend');

// Worker v26: translate action, exact-amount prompt, health flag
const worker = readFileSync(new URL('../worker/src/index.js', import.meta.url), 'utf8');
assert.ok(worker.includes("action === 'translate'"), 'worker translate route');
assert.ok(worker.includes('version: 29'), 'worker version bumped');
assert.ok(worker.includes('translateReady'), 'health flag');
assert.ok(worker.includes('165°F stays 165°F'), 'food-safety temp exact in prompt');
assert.ok(worker.includes('amountsPreserved'), 'worker validates amounts');
const paste = readFileSync(new URL('../worker/piper-worker.js', import.meta.url), 'utf8');
assert.equal(paste, worker, 'dashboard paste copy stays identical');

console.log('test-recipe-translate: all assertions passed');
