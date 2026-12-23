/* Smart pantry + make-ahead + one-cook swaps. Pure logic, testable.
   Pantry semantics: inStock=true means "Need it", inStock=false means "Have it". */
export type SmartPantryItem = {
  inStock: boolean; low?: boolean;
  auto?: boolean;            // per-item opt in/out; undefined = follow global toggle
  snoozeUntil?: number;      // "Have it" snooze: no restock reminders until then
  lastBought?: number;       // ms epoch of last conclude-trip purchase
  buyDates?: number[];       // recent purchase dates (capped), for cadence learning
  cadenceDays?: number;      // learned typical days between purchases
};
export const DAY = 86400000;
export const SNOOZE_MS = 7 * DAY;

export const autoOn = (item: SmartPantryItem, globalOn: boolean) => globalOn && item.auto !== false;
export const isSnoozed = (item: SmartPantryItem, now = Date.now()) => !!item.snoozeUntil && item.snoozeUntil > now;

/** Marking "Have it" snoozes restock reminders ~1 week (when auto applies). */
export function snoozePatch(item: SmartPantryItem, globalOn: boolean, now = Date.now()): Partial<SmartPantryItem> {
  return autoOn(item, globalOn) ? { snoozeUntil: now + SNOOZE_MS } : {};
}

/** Learn cadence from purchase dates: median gap, only with >=2 gaps worth trusting (>=3 buys or 2 buys far apart). */
export function learnCadence(dates: number[]): number | undefined {
  const d = [...dates].filter(Boolean).sort((a, b) => a - b);
  if (d.length < 2) return undefined;
  const gaps: number[] = [];
  for (let i = 1; i < d.length; i++) { const g = (d[i] - d[i - 1]) / DAY; if (g >= 1) gaps.push(g); }
  if (!gaps.length) return undefined;
  gaps.sort((a, b) => a - b);
  const med = gaps[Math.floor(gaps.length / 2)];
  return Math.max(2, Math.min(90, Math.round(med)));
}

/** Record a purchase (conclude trip). Returns patch; empty when auto is off for this item. */
export function purchasePatch(item: SmartPantryItem, globalOn: boolean, now = Date.now()): Partial<SmartPantryItem> {
  if (!autoOn(item, globalOn)) return {};
  const dates = [...(item.buyDates || []), now].slice(-8);
  return { lastBought: now, buyDates: dates, cadenceDays: learnCadence(dates) ?? item.cadenceDays, snoozeUntil: undefined };
}

/** Due to restock: has it, learned cadence elapsed, not snoozed, auto applies. */
export function dueForRestock(item: SmartPantryItem, globalOn: boolean, now = Date.now()): boolean {
  if (!autoOn(item, globalOn) || item.inStock || isSnoozed(item, now)) return false;
  if (!item.cadenceDays || !item.lastBought) return false;
  return now - item.lastBought >= item.cadenceDays * DAY;
}

/* ---------- Make-ahead signals ---------- */
export type MakeAhead = { label: string; tonight: string };
const SIGNALS: { re: RegExp; label: string; tonight: string }[] = [
  { re: /\b(marinate|marinating)\b[^.]{0,60}\b(overnight|night before|at least (4|6|8|12)|up to (24|48))/i, label: 'Marinate ahead', tonight: 'Start the marinade tonight' },
  { re: /\b(brine|brining)\b[^.]{0,60}\b(overnight|night before|at least (4|6|8|12)|up to (24|48))/i, label: 'Brine ahead', tonight: 'Start the brine tonight' },
  { re: /\b(thaw|defrost)\b/i, label: 'Thaw ahead', tonight: 'Move it to the fridge to thaw tonight' },
  { re: /\b(soak|soaking)\b[^.]{0,60}\b(overnight|night before|at least (4|6|8|12))/i, label: 'Soak ahead', tonight: 'Start soaking tonight' },
  { re: /\b(chill|refrigerate|rest|rise|proof|ferment|set)\b[^.]{0,60}\b(overnight|night before)/i, label: 'Make ahead', tonight: 'Start it tonight — it needs the night' },
  { re: /\b(make[- ]ahead|day ahead|night before|prepare (the )?night before|overnight)\b/i, label: 'Make ahead', tonight: 'A head start tonight will help' },
];
export function makeAheadSignal(recipe: { title?: string; instructions?: string[]; notes?: string; tags?: string[]; description?: string }): MakeAhead | null {
  const text = [recipe.title || '', recipe.description || '', (recipe.tags || []).join(' '), recipe.notes || '', ...(recipe.instructions || [])].join('. ');
  for (const s of SIGNALS) if (s.re.test(text)) return { label: s.label, tonight: s.tonight };
  return null;
}

/* ---------- One-cook ingredient swaps ---------- */
const SWAPS: [RegExp, string[]][] = [
  [/\bbutter\b/i, ['Olive oil', 'Coconut oil', 'Margarine', 'Greek yogurt']],
  [/\bmilk\b/i, ['Oat milk', 'Almond milk', 'Half-and-half', 'Water + a splash of cream']],
  [/\beggs?\b/i, ['Flax egg (1 tbsp ground flax + 3 tbsp water)', 'Applesauce (¼ cup per egg)', 'Mashed banana (¼ cup per egg)']],
  [/\bsour cream\b/i, ['Greek yogurt', 'Crème fraîche']],
  [/\bheavy cream\b/i, ['Half-and-half', 'Coconut cream', 'Evaporated milk']],
  [/\bcheese\b/i, ['Nutritional yeast', 'A different cheese you have']],
  [/\bbreadcrumbs?\b/i, ['Crushed crackers', 'Panko', 'Rolled oats']],
  [/\bsoy sauce\b/i, ['Tamari', 'Coconut aminos']],
  [/\bhoney\b/i, ['Maple syrup', 'Agave', 'Sugar']],
  [/\bsugar\b/i, ['Honey', 'Maple syrup', 'Brown sugar']],
  [/\bflour\b/i, ['Gluten-free flour blend', 'Almond flour (denser result)']],
  [/\bchicken broth|stock\b/i, ['Vegetable broth', 'Water + bouillon']],
  [/\blemon\b/i, ['Lime', 'White wine vinegar (half as much)']],
  [/\bgarlic\b/i, ['Garlic powder (⅛ tsp per clove)', 'Shallot']],
  [/\bonion\b/i, ['Shallot', 'Green onions', 'Onion powder (1 tsp)']],
  [/\bpeanut butter\b/i, ['Almond butter', 'Sunflower seed butter']],
];
export function commonSwaps(ingredient: string): string[] {
  const s = String(ingredient || '');
  for (const [re, list] of SWAPS) if (re.test(s)) return list;
  return [];
}
