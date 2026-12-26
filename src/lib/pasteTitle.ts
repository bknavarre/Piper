// Title-less paste import: derive a sensible working title from the
// ingredients/steps instead of saving "Imported Recipe" (or worse, using
// the first ingredient line as the title). The user lands in the editor
// and can rename; this just needs to be recognizable in their list.

const MAINS: [RegExp, string][] = [
  [/chicken breast|chicken thigh|chicken wing|whole chicken|\bchicken\b/i, 'Chicken'],
  [/ground beef|beef chuck|steak|beef/i, 'Beef'],
  [/ground turkey|turkey/i, 'Turkey'],
  [/pork chop|pork loin|pork shoulder|ground pork|bacon|ham\b|pork/i, 'Pork'],
  [/salmon/i, 'Salmon'],
  [/shrimp|prawn/i, 'Shrimp'],
  [/tilapia|cod\b|halibut|tuna|fish/i, 'Fish'],
  [/sausage|kielbasa|andouille/i, 'Sausage'],
  [/tofu/i, 'Tofu'],
  [/lentil/i, 'Lentil'],
  [/black bean|chickpea|white bean|kidney bean|beans?\b/i, 'Bean'],
  [/pasta|spaghetti|penne|noodle|macaroni/i, 'Pasta'],
  [/potato/i, 'Potato'],
  [/egg/i, 'Egg'],
  [/rice/i, 'Rice'],
];

const METHODS: [RegExp, string][] = [
  [/slow cooker|crock ?pot/i, 'Slow Cooker'],
  [/air fry/i, 'Air Fryer'],
  [/instant pot|pressure cook/i, 'Instant Pot'],
  [/\bbake[ds]?\b|\broast/i, 'Baked'],
  [/grill/i, 'Grilled'],
  [/skillet|pan[- ]?sear|sear/i, 'Skillet'],
  [/sheet pan/i, 'Sheet Pan'],
  [/soup|stew|chili/i, 'Soup'],
  [/casserole/i, 'Casserole'],
  [/stir[- ]?fry/i, 'Stir-Fry'],
  [/simmer/i, 'Simmered'],
];

const SIDES: [RegExp, string][] = [
  [/\brice\b/i, 'Rice'],
  [/potato/i, 'Potatoes'],
  [/pasta|noodle/i, 'Pasta'],
  [/broccoli/i, 'Broccoli'],
  [/green beans?/i, 'Green Beans'],
  [/carrots?\b/i, 'Carrots'],
  [/corn\b/i, 'Corn'],
  [/spinach/i, 'Spinach'],
  [/mushrooms?\b/i, 'Mushrooms'],
  [/cheese|cheddar|mozzarella|parmesan/i, 'Cheese'],
  [/tomato/i, 'Tomato'],
  [/lemon/i, 'Lemon'],
  [/garlic/i, 'Garlic'],
];

function firstMatch(list: [RegExp, string][], text: string, skip?: string): string | null {
  for (const [re, label] of list) {
    if (label !== skip && re.test(text)) return label;
  }
  return null;
}

/**
 * Derive a title like "Baked Chicken and Rice" / "Slow Cooker Beef".
 * Returns '' when nothing recognizable is found (caller keeps its fallback).
 */
export function derivePasteTitle(ingredients: string[], instructions: string[]): string {
  const ingText = (ingredients || []).join('\n');
  const stepText = (instructions || []).join('\n');
  if (!ingText.trim() && !stepText.trim()) return '';
  // Main ingredient: prefer the earliest ingredient line that names one,
  // so a garnish mentioned later does not hijack the title.
  let main: string | null = null;
  for (const line of ingredients || []) {
    main = firstMatch(MAINS, line);
    if (main) break;
  }
  if (!main) main = firstMatch(MAINS, stepText);
  const method = firstMatch(METHODS, stepText) || firstMatch(METHODS, ingText);
  if (!main) return method ? method + ' Recipe' : '';
  // Soup/stew/chili reads better as "Chicken Soup" than "Soup Chicken".
  if (method === 'Soup' || method === 'Casserole' || method === 'Stir-Fry') {
    return main + ' ' + method;
  }
  const side = firstMatch(SIDES, ingText, main === 'Rice' ? 'Rice' : main);
  const core = side && side !== main ? main + ' and ' + side : main;
  return method ? method + ' ' + core : core;
}

/** True for placeholder titles that should be replaced by a derived one. */
export function isPlaceholderTitle(title: unknown): boolean {
  const t = String(title == null ? '' : title).trim().toLowerCase();
  return !t || t === 'imported recipe' || t === 'untitled' || t === 'untitled recipe' || t === 'recipe';
}
