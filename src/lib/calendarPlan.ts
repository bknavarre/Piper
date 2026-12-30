// Calendar planner (Variant C, Brandon Dec 30 2026): Week/Calendar toggle
// plus Breakfast/Lunch/Dinner show-meal chips. Hiding a meal is display
// only — the plan and the grocery list always stay full-plan. Estimate
// style (Brandon, locked): the ~ symbol is the house style, no "about"
// wording; one honest line in the UI carries the caveat.

export const PLAN_MEALS = ['Breakfast', 'Lunch', 'Dinner'] as const;
export type PlanMeal = (typeof PLAN_MEALS)[number];
export type PlannerView = 'week' | 'calendar';

/** Canonical order, unknown values dropped, empty falls back to all meals
 *  (an old all-off filter state must never strand the planner empty). */
export function normalizeShownMeals(input: unknown): PlanMeal[] {
  const list = Array.isArray(input) ? input : [];
  const shown = PLAN_MEALS.filter(m => list.includes(m));
  return shown.length ? [...shown] : [...PLAN_MEALS];
}

/** Toggle one meal on/off. Last-enabled guard: the final shown meal
 *  cannot be turned off, so the calendar never empties with no way back. */
export function toggleShownMeal(shown: readonly string[], meal: string): PlanMeal[] {
  const cur = normalizeShownMeals([...shown]);
  if (!PLAN_MEALS.includes(meal as PlanMeal)) return cur;
  if (cur.includes(meal as PlanMeal)) {
    if (cur.length === 1) return cur;
    return cur.filter(m => m !== meal);
  }
  return normalizeShownMeals([...cur, meal]);
}

export interface PricedLineMembers {
  price: number;
  /** Plan slot keys ("w0:Mon:Dinner") that contributed to this line. */
  memberSlots: string[];
}

/** Apportion each combined grocery line's price across the plan slots
 *  that contributed to it, so a shared ingredient (one bag of rice for
 *  two dinners) is split instead of counted twice. Lines with no plan
 *  members (manual/pantry items) are ignored here. */
export function apportionLinePrices(lines: PricedLineMembers[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const line of lines) {
    const slots = line.memberSlots.filter(Boolean);
    if (!slots.length || !(line.price > 0)) continue;
    const share = line.price / slots.length;
    for (const slot of slots) out[slot] = (out[slot] || 0) + share;
  }
  for (const k of Object.keys(out)) out[k] = Math.round(out[k] * 100) / 100;
  return out;
}

export function slotPrice(
  prices: Record<string, number>, weekKey: string, day: string, meal: string,
): number {
  return prices[`${weekKey}:${day}:${meal}`] || 0;
}

/** Day total counts enabled (shown) meals only. */
export function dayEnabledTotal(
  prices: Record<string, number>, weekKey: string, day: string, shown: readonly string[],
): number {
  return shown.reduce((a, m) => a + slotPrice(prices, weekKey, day, m), 0);
}

/** Week total counts enabled (shown) meals only. */
export function weekEnabledTotal(
  prices: Record<string, number>, weekKey: string, days: readonly string[], shown: readonly string[],
): number {
  return days.reduce((a, d) => a + dayEnabledTotal(prices, weekKey, d, shown), 0);
}

/** Sum known per-serving calories. `complete` is false when any planned
 *  meal has no nutrition, so the UI can omit a partial day total rather
 *  than present it as the whole day. */
export function sumKcal(values: (number | undefined | null)[]): { kcal: number; complete: boolean } {
  let kcal = 0;
  let complete = values.length > 0;
  for (const v of values) {
    if (typeof v === 'number' && v > 0) kcal += v;
    else complete = false;
  }
  return { kcal: Math.round(kcal), complete };
}

/** ~$14 — whole dollars, symbol carries the estimate meaning. */
export function formatTildePrice(n: number): string {
  if (!(n > 0)) return '~$0';
  return `~$${Math.max(1, Math.round(n)).toLocaleString('en-US')}`;
}

/** ~$132–$148 — same spread as the grocery estimate range, ~ not "about". */
export function tildeRange(total: number, calibrated = false): { low: number; high: number; label: string } {
  if (!(total > 0)) return { low: 0, high: 0, label: '~$0' };
  const spread = calibrated ? 0.08 : 0.12;
  const low = Math.max(1, Math.round(total * (1 - spread)));
  const high = Math.max(low + 1, Math.round(total * (1 + spread)));
  return { low, high, label: `~$${low.toLocaleString('en-US')}–$${high.toLocaleString('en-US')}` };
}

const MEAL_PLURAL: Record<string, string> = {
  Breakfast: 'Breakfasts', Lunch: 'Lunches', Dinner: 'Dinners',
};

/** Budget card label, enabled meals only:
 *  all on -> "Week ~$132–$148 of $160"
 *  dinner only -> "Dinners ~$80–$90 of $160" */
export function budgetCardLabel(
  shown: readonly string[], total: number, budget: number, calibrated = false,
): string {
  const cur = normalizeShownMeals([...shown]);
  const prefix = cur.length === PLAN_MEALS.length
    ? 'Week'
    : cur.map(m => MEAL_PLURAL[m]).join(' + ');
  const range = tildeRange(total, calibrated).label;
  return budget > 0 ? `${prefix} ${range} of $${Math.round(budget).toLocaleString('en-US')}` : `${prefix} ${range}`;
}

/** Quiet hint under the expanded day when meals are hidden. */
export function disabledMealsHint(shown: readonly string[]): string {
  const cur = normalizeShownMeals([...shown]);
  const off = PLAN_MEALS.filter(m => !cur.includes(m));
  if (!off.length) return '';
  const names = off.map((m, i) => (i === 0 ? m : m.toLowerCase()));
  const joined = names.length === 2 ? `${names[0]} & ${names[1]}` : names[0];
  return `${joined} off — turn on above`;
}
