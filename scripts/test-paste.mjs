// Title-less paste import: derived titles, never first-ingredient-as-title.
// Run: node scripts/test-paste.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['pasteTitle.ts']);
const { derivePasteTitle, isPlaceholderTitle } = await load('pasteTitle.js');

// Mirepoix-style title-less paste: ingredients first, no title line.
assert.equal(
  derivePasteTitle(
    ['2 chicken breasts', '1 cup rice', '2 tbsp butter', '1 tsp garlic powder'],
    ['Season the chicken.', 'Bake at 375F for 25 minutes.', 'Serve over rice.']),
  'Baked Chicken and Rice');
assert.equal(
  derivePasteTitle(['1 lb ground beef', '1 onion, diced'], ['Brown in a skillet.', 'Simmer 10 minutes.']),
  'Skillet Beef');
assert.equal(
  derivePasteTitle(['2 lbs beef chuck', '4 potatoes'], ['Add to the slow cooker.', 'Cook on low 8 hours.']),
  'Slow Cooker Beef and Potatoes');
assert.equal(
  derivePasteTitle(['1 salmon fillet', '1 lemon'], ['Grill 8 minutes.']),
  'Grilled Salmon and Lemon');
assert.equal(
  derivePasteTitle(['2 chicken thighs', '4 cups broth'], ['Simmer into a soup.']),
  'Chicken Soup');
// Garnish later in the list must not hijack the main.
assert.equal(
  derivePasteTitle(['1 lb shrimp', '2 eggs, beaten'], ['Stir-fry quickly.']),
  'Shrimp Stir-Fry');
// Nothing recognizable -> empty, caller keeps its fallback.
assert.equal(derivePasteTitle(['1 tsp salt', '2 tbsp oil'], ['Mix well.']), '');
assert.equal(derivePasteTitle([], []), '');

assert.equal(isPlaceholderTitle(''), true);
assert.equal(isPlaceholderTitle('Imported Recipe'), true);
assert.equal(isPlaceholderTitle('  untitled '), true);
assert.equal(isPlaceholderTitle('Grandma’s Chicken'), false);

// Wiring: local paste + AI-organized paths both derive before the placeholder.
const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/App.tsx', 'utf8');
assert.ok(app.includes('derivePasteTitle(p.ingredients,p.instructions)'), 'local paste derives title');
assert.ok(app.includes('isPlaceholderTitle(d.title)'), 'AI placeholder title replaced');
console.log('test-paste: all checks pass');
