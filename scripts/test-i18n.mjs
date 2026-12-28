// Spanish first pass (Brandon, 2026-12-28): i18n foundation + dictionary.
// Run: node scripts/test-i18n.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['i18n.ts']);
const { ES, resolveLang, translateText, t } = await load('i18n.js');

// Locale guess + saved choice wins
assert.equal(resolveLang(undefined, 'es-MX'), 'es');
assert.equal(resolveLang(undefined, 'es-ES'), 'es');
assert.equal(resolveLang(undefined, 'en-US'), 'en');
assert.equal(resolveLang('en', 'es-MX'), 'en');
assert.equal(resolveLang('es', 'en-US'), 'es');
assert.equal(resolveLang(null, 'fr-FR'), 'en');

// English identical, always
for (const en of Object.keys(ES)) assert.equal(translateText(en, 'en'), en);

// Core flows translated
for (const en of ['Recipes','Planner','Grocery','Pantry','Discover','My Account',
  'Welcome to Piper','Ingredients','Instructions','Make Recipe','Shopping Mode',
  'Weekly staples','Choose your Piper plan','Sign out','Measurements','Language']) {
  assert.ok(ES[en] && ES[en] !== en, `missing Spanish for ${en}`);
}
assert.equal(t('Recipes', 'es'), 'Recetas');
assert.equal(t('Good food, made easier', 'es'), 'Buena comida, más fácil');

// Fallback: untranslated stays English, never blank
assert.equal(translateText('Some long-tail string nobody translated', 'es'),
  'Some long-tail string nobody translated');
assert.equal(translateText('', 'es'), '');
assert.equal(translateText('   ', 'es'), '   ');

// Whitespace preserved around exact matches
assert.equal(translateText(' Recipes ', 'es'), ' Recetas ');

// Dynamic patterns
assert.equal(translateText('3 of 10', 'es'), '3 de 10');
assert.equal(translateText('45 minutes', 'es'), '45 minutos');
assert.equal(translateText('Serves 4', 'es'), 'Rinde 4 porciones');
assert.equal(translateText("Brandon's Meal Plan", 'es'), 'Plan de comidas de Brandon');
assert.equal(translateText('Shared by Lisa', 'es'), 'Compartida por Lisa');
assert.equal(translateText('Add to Mon Dinner', 'es'), 'Agregar a lun. · Cena');

// User content is not a dictionary key (exact-match only protects recipes)
assert.equal(translateText('1 tsp kosher salt', 'es'), '1 tsp kosher salt');
assert.equal(translateText('Creamy Poblano Chicken', 'es'), 'Creamy Poblano Chicken');

// Dictionary sanity: no empty values, no leftover English placeholders
for (const [en, es] of Object.entries(ES)) {
  assert.ok(es.trim().length > 0, `empty Spanish for ${en}`);
}
assert.ok(Object.keys(ES).length >= 400, 'dictionary should cover core flows');

// Wiring: toggle + effect + DOM layer present, user-content exclusions present
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.ok(app.includes("startLocalization(isNative()?'en':(urlLangRef.current??resolveLang(prefs.lang)))"),'web URL lang wins; native English (1.3.5 gate)');
assert.ok(app.includes('lang:urlLangRef.current'),'cloud prefs must not overwrite URL lang');
assert.ok(app.includes("lang:'es'") && app.includes("lang:'en'"));
assert.ok(app.includes('lang?:Lang'));
const dom = readFileSync(new URL('../src/lib/localizeDom.ts', import.meta.url), 'utf8');
assert.ok(dom.includes('.ingredients') && dom.includes('.instructions'));
assert.ok(dom.includes('documentElement.lang'));

// Auth modal first-visit strings (Brandon /es incognito screenshot Dec 28)
for (const s of ['Create your Piper account','Save your recipes and use them on any device.','Confirm password','Create account','Already have an account? Sign in','Continue without an account','My Account','Continue']) {
  assert.notEqual(translateText(s, 'es'), s, `auth string untranslated: ${s}`);
}
assert.equal(translateText('At least ', 'es').trim(), 'Al menos');
assert.equal(translateText(' characters', 'es').trim(), 'caracteres');

console.log(`i18n ok (${Object.keys(ES).length} strings)`);
