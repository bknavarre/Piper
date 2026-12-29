// Planner drag-and-drop semantics (Brandon, Dec 29 2026):
// - Drop a meal on an EMPTY slot  -> it moves there, source slot clears.
// - Drop a meal on a FILLED slot  -> the two meals swap places.
// - Drop on its own slot, or drag from an empty slot -> no change.
// Cook/cleanup assignments are keyed by day in a separate store and are
// deliberately untouched: they stay with the day, not the meal.
// Grocery and make-ahead views derive from the plan, so they follow a move
// automatically (an already-sent grocery list is not rewritten).

export type PlanMap = Record<string, string[]>;
export type MoveKind = 'move' | 'swap' | 'noop';

export interface MoveResult {
  next: PlanMap;
  kind: MoveKind;
  fromValue: string;
  toValue: string;
}

export function moveMealSlot(plan: PlanMap, fromKey: string, toKey: string): MoveResult {
  const from = plan[fromKey] || [];
  const to = plan[toKey] || [];
  const fromValue = from[0] || '';
  const toValue = to[0] || '';
  if (!fromValue || fromKey === toKey) {
    return { next: plan, kind: 'noop', fromValue, toValue };
  }
  const next: PlanMap = { ...plan };
  if (toValue) {
    // Swap whole slot contents so nothing is ever lost.
    next[fromKey] = [...to];
    next[toKey] = [...from];
    return { next, kind: 'swap', fromValue, toValue };
  }
  delete next[fromKey];
  next[toKey] = [...from];
  return { next, kind: 'move', fromValue, toValue };
}
