/* Recipe content translation (Spanish, Brandon 2026-12-30).
   Ingredients + instructions stayed English in the Spanish UI because recipe
   content is user data and was deliberately excluded from the UI dictionary.
   This layer translates a recipe for DISPLAY only: the saved recipe is never
   mutated. Full translation comes from the Worker AI (explicit tap, 1 AI
   action, cached by content hash so each recipe is paid for once per
   device); a small dictionary covers ingredient lines when AI is
   unavailable (Worker not pasted yet, offline, limit reached). */

export type TranslatableRecipe = { title: string; ingredients: string[]; instructions: string[] };
export type TranslatedRecipe = { title: string; ingredients: string[]; instructions: string[]; at: number };

const CACHE_KEY = 'piper.recipeTranslations.v1';
const CACHE_CAP = 200;

/** Stable content hash (FNV-1a) — same recipe text, same cache entry,
    even after re-import or on a family copy. Editing the recipe changes
    the hash, so a stale translation can never attach to new text. */
export function recipeContentHash(r: TranslatableRecipe): string {
  const s = [r.title, ...r.ingredients, '--', ...r.instructions].join('\n');
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return h1.toString(36) + '-' + h2.toString(36) + '-' + s.length.toString(36);
}

type CacheMap = Record<string, TranslatedRecipe>;

function readCache(): CacheMap {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}

export function cachedTranslation(r: TranslatableRecipe): TranslatedRecipe | null {
  const hit = readCache()[recipeContentHash(r)];
  if (!hit || !Array.isArray(hit.ingredients) || !Array.isArray(hit.instructions)) return null;
  if (hit.ingredients.length !== r.ingredients.length || hit.instructions.length !== r.instructions.length) return null;
  return hit;
}

export function storeTranslation(r: TranslatableRecipe, t: TranslatedRecipe): void {
  try {
    const cache = readCache();
    cache[recipeContentHash(r)] = t;
    const keys = Object.keys(cache);
    if (keys.length > CACHE_CAP) {
      keys.sort((a, b) => (cache[a].at || 0) - (cache[b].at || 0));
      for (const k of keys.slice(0, keys.length - CACHE_CAP)) delete cache[k];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch { /* cache is best-effort; translation still shows this session */ }
}

/** Every number-ish token in a line: amounts, fractions, ranges, temps,
    times. Translation must keep these EXACTLY — a changed 165°F or 1/2 tsp
    is a safety/quality bug, not a style choice. */
export function numberTokens(s: string): string[] {
  return (String(s || '').match(/\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞]/g) || [])
    .map(x => x.replace(/\s+/g, '').replace(',', '.'));
}

export function amountsPreserved(original: string, translated: string): boolean {
  const a = numberTokens(original), b = numberTokens(translated);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** Validate an AI translation against the original. Wrong line counts
    reject the whole thing (caller refunds + falls back). A single line
    whose numbers changed falls back to the original line — never show a
    silently altered amount or temperature. */
export function sanitizeTranslation(
  original: TranslatableRecipe,
  raw: any,
): TranslatedRecipe | null {
  if (!raw || typeof raw !== 'object') return null;
  const ings = Array.isArray(raw.ingredients) ? raw.ingredients : null;
  const steps = Array.isArray(raw.instructions) ? raw.instructions : null;
  if (!ings || !steps) return null;
  if (ings.length !== original.ingredients.length || steps.length !== original.instructions.length) return null;
  const cleanLine = (orig: string, next: any) => {
    const s = String(next ?? '').replace(/\s+/g, ' ').trim();
    if (!s || !amountsPreserved(orig, s)) return orig;
    return s;
  };
  const title = String(raw.title ?? '').replace(/\s+/g, ' ').trim();
  return {
    title: title && amountsPreserved(original.title, title) ? title : original.title,
    ingredients: original.ingredients.map((o, i) => cleanLine(o, ings[i])),
    instructions: original.instructions.map((o, i) => cleanLine(o, steps[i])),
    at: Date.now(),
  };
}

/* ---- Dictionary fallback (ingredients only) ----
   Word/phrase substitution for units, common foods and prep words.
   Amounts are never touched. Instructions are NOT dictionary-translated:
   word-swapping steps reads as broken Spanish and risks meaning; the
   basic mode says so plainly and keeps the full-translate button. */

const PHRASES: [RegExp, string][] = [
  [/\bboneless skinless chicken breasts?\b/gi, 'pechugas de pollo sin hueso ni piel'],
  [/\bgarlic cloves?\b/gi, 'dientes de ajo'],
  [/\bground cumin\b/gi, 'comino molido'],
  [/\byellow onions?\b/gi, 'cebolla amarilla'],
  [/\bwhite onions?\b/gi, 'cebolla blanca'],
  [/\bred onions?\b/gi, 'cebolla morada'],
  [/\bchopped cilantro\b/gi, 'cilantro picado'],
  [/\bchopped parsley\b/gi, 'perejil picado'],
  [/\bshredded cheese\b/gi, 'queso rallado'],
  [/\bcheese, shredded\b/gi, 'queso rallado'],
  [/\bchicken breasts?\b/gi, 'pechuga de pollo'],
  [/\bchicken thighs?\b/gi, 'muslos de pollo'],
  [/\bground beef\b/gi, 'carne molida de res'],
  [/\bground turkey\b/gi, 'pavo molido'],
  [/\bground pork\b/gi, 'cerdo molido'],
  [/\bolive oil\b/gi, 'aceite de oliva'],
  [/\bvegetable oil\b/gi, 'aceite vegetal'],
  [/\bsesame oil\b/gi, 'aceite de sésamo'],
  [/\bcoconut oil\b/gi, 'aceite de coco'],
  [/\bheavy cream\b/gi, 'crema espesa'],
  [/\bsour cream\b/gi, 'crema agria'],
  [/\bcream cheese\b/gi, 'queso crema'],
  [/\bchicken broth\b/gi, 'caldo de pollo'],
  [/\bbeef broth\b/gi, 'caldo de res'],
  [/\bvegetable broth\b/gi, 'caldo de verduras'],
  [/\bkosher salt\b/gi, 'sal kosher'],
  [/\bsea salt\b/gi, 'sal marina'],
  [/\bblack pepper\b/gi, 'pimienta negra'],
  [/\bbaking powder\b/gi, 'polvo de hornear'],
  [/\bbaking soda\b/gi, 'bicarbonato de sodio'],
  [/\ball-purpose flour\b/gi, 'harina común'],
  [/\bbrown sugar\b/gi, 'azúcar morena'],
  [/\bpowdered sugar\b/gi, 'azúcar glas'],
  [/\bgranulated sugar\b/gi, 'azúcar granulada'],
  [/\bpeanut butter\b/gi, 'mantequilla de maní'],
  [/\bsoy sauce\b/gi, 'salsa de soya'],
  [/\bhot sauce\b/gi, 'salsa picante'],
  [/\btomato sauce\b/gi, 'salsa de tomate'],
  [/\bcrushed tomatoes\b/gi, 'tomates triturados'],
  [/\bdiced tomatoes\b/gi, 'tomates en cubos'],
  [/\bcherry tomatoes\b/gi, 'tomates cherry'],
  [/\bgreen onions?\b/gi, 'cebollines'],
  [/\bbell peppers?\b/gi, 'pimientos'],
  [/\bsweet potatoes?\b/gi, 'batatas'],
  [/\bgarlic powder\b/gi, 'ajo en polvo'],
  [/\bonion powder\b/gi, 'cebolla en polvo'],
  [/\bchili powder\b/gi, 'chile en polvo'],
  [/\bitalian seasoning\b/gi, 'condimento italiano'],
  [/\bvanilla extract\b/gi, 'extracto de vainilla'],
  [/\blemon juice\b/gi, 'jugo de limón'],
  [/\blime juice\b/gi, 'jugo de lima'],
  [/\bto taste\b/gi, 'al gusto'],
  [/\broom temperature\b/gi, 'a temperatura ambiente'],
];

const WORDS: Record<string, string> = {
  cup: 'taza', cups: 'tazas', tablespoon: 'cucharada', tablespoons: 'cucharadas',
  tbsp: 'cucharada', teaspoon: 'cucharadita', teaspoons: 'cucharaditas', tsp: 'cucharadita',
  ounce: 'onza', ounces: 'onzas', oz: 'onza', pound: 'libra', pounds: 'libras', lb: 'libra', lbs: 'libras',
  clove: 'diente', cloves: 'dientes', can: 'lata', cans: 'latas', package: 'paquete', packages: 'paquetes',
  slice: 'rebanada', slices: 'rebanadas', bunch: 'manojo', head: 'cabeza', stalk: 'tallo', stalks: 'tallos',
  sprig: 'ramita', sprigs: 'ramitas', pinch: 'pizca', dash: 'pizca', stick: 'barra', sticks: 'barras',
  chicken: 'pollo', beef: 'res', pork: 'cerdo', turkey: 'pavo', salmon: 'salmón', shrimp: 'camarones',
  fish: 'pescado', egg: 'huevo', eggs: 'huevos', milk: 'leche', butter: 'mantequilla', cheese: 'queso',
  cream: 'crema', yogurt: 'yogur', flour: 'harina', sugar: 'azúcar', salt: 'sal', pepper: 'pimienta',
  oil: 'aceite', water: 'agua', rice: 'arroz', pasta: 'pasta', noodles: 'fideos', bread: 'pan',
  onion: 'cebolla', onions: 'cebollas', garlic: 'ajo', tomato: 'tomate', tomatoes: 'tomates',
  potato: 'papa', potatoes: 'papas', carrot: 'zanahoria', carrots: 'zanahorias', celery: 'apio',
  spinach: 'espinaca', lettuce: 'lechuga', cucumber: 'pepino', avocado: 'aguacate', avocados: 'aguacates',
  lemon: 'limón', lemons: 'limones', lime: 'lima', limes: 'limas', apple: 'manzana', banana: 'plátano',
  cilantro: 'cilantro', parsley: 'perejil', basil: 'albahaca', oregano: 'orégano', cumin: 'comino',
  paprika: 'pimentón', cinnamon: 'canela', ginger: 'jengibre', honey: 'miel', vinegar: 'vinagre',
  beans: 'frijoles', corn: 'maíz', peas: 'guisantes', mushrooms: 'champiñones', bacon: 'tocino',
  ham: 'jamón', sausage: 'salchicha', tortillas: 'tortillas', broth: 'caldo', sauce: 'salsa',
  diced: 'en cubos', chopped: 'picado', minced: 'picado fino', sliced: 'en rebanadas',
  shredded: 'rallado', grated: 'rallado', melted: 'derretido', softened: 'ablandado',
  fresh: 'fresco', dried: 'seco', ground: 'molido', cooked: 'cocido', uncooked: 'crudo',
  large: 'grande', small: 'pequeño', medium: 'mediano', finely: 'finamente', roughly: 'en trozos grandes',
  divided: 'dividido', optional: 'opcional', plus: 'más', more: 'más', for: 'para', and: 'y',
  of: 'de', with: 'con', without: 'sin', drained: 'escurrido', rinsed: 'enjuagado',
  peeled: 'pelado', seeded: 'sin semillas', halved: 'en mitades', quartered: 'en cuartos',
  beaten: 'batido', warm: 'tibio', cold: 'frío', hot: 'caliente', frozen: 'congelado',
  unsalted: 'sin sal', salted: 'con sal', boneless: 'sin hueso', skinless: 'sin piel',
};

export function dictionaryTranslateIngredient(line: string): string {
  let s = String(line || '');
  for (const [re, es] of PHRASES) s = s.replace(re, es);
  s = s.replace(/[A-Za-zÀ-ÿ]+/g, (w) => {
    const hit = WORDS[w.toLowerCase()];
    if (!hit) return w;
    return w[0] === w[0].toUpperCase() && w.length > 1 ? hit[0].toUpperCase() + hit.slice(1) : hit;
  });
  // Spanish units take "de": 2 cucharadas de aceite, 1 taza de harina.
  s = s.replace(/\b(tazas?|cucharadas?|cucharaditas?|onzas?|libras?|dientes?|latas?|paquetes?|rebanadas?|manojos?|barras?)\s+(?!de\b)([A-Za-zÀ-ÿ])/gi,
    '$1 de $2');
  return s;
}

/** Basic fallback: ingredients via dictionary, title/instructions original. */
export function dictionaryTranslateRecipe(r: TranslatableRecipe): TranslatedRecipe {
  return {
    title: r.title,
    ingredients: r.ingredients.map(dictionaryTranslateIngredient),
    instructions: [...r.instructions],
    at: Date.now(),
  };
}

const ES_MARKERS = /\b(de|la|el|los|las|una|con|para|taza|tazas|cucharada|cucharadita|pollo|cebolla|ajo|sal|pimienta|aceite|horno|minutos|agrega|mezcla|cocina)\b/gi;
const EN_MARKERS = /\b(the|and|with|cup|cups|tablespoon|teaspoon|chicken|onion|garlic|salt|pepper|oil|oven|minutes|add|mix|cook|stir|heat)\b/gi;

/** Already-Spanish recipes don't need the button (and shouldn't burn an
    AI action re-translating Spanish into Spanish). */
export function looksSpanishRecipe(r: TranslatableRecipe): boolean {
  const text = [r.title, ...r.ingredients, ...r.instructions].join(' ');
  const es = (text.match(ES_MARKERS) || []).length;
  const en = (text.match(EN_MARKERS) || []).length;
  return es >= 4 && es > en;
}
