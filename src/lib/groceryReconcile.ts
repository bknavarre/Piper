// Grocery list reconciliation (Brandon, 2026-12-29).
//
// Diagnosis: ingredients from planned meals are derived live from the plan
// (plannedEntries in App.tsx), so they follow plan changes on their own.
// But items explicitly added from a recipe ("Add to Grocery" on the recipe,
// "Add missing" from pantry search, hosting menu) are stored as base grocery
// items with only the recipe title in `source`, and they persist forever.
// When Lisa changed the week's recipes, the old recipes' explicit items
// stayed on the list (and suppressed the planned entries for that title).
//
// Fix, two layers:
//  1. Auto-reconcile: when a recipe leaves the plan (any week), remove its
//     explicit items — unless the same recipe is still planned somewhere,
//     the item was added by hand / is a pantry staple, or it is already
//     checked (bought). Undo restores them.
//  2. "Reset to this week": remove every recipe-sourced base item and let
//     the derived planned entries rebuild this week's list fresh. Manual
//     items and pantry staples stay; the cart (already bought) stays.
//
// Going forward explicit items also carry sourceRecipeId, so matching does
// not depend on titles. Legacy items match by title, but only when that
// title was in the previous plan and left it — a recipe you added groceries
// from without ever planning it is never auto-removed.

export type ReconcileItem = {
  id: string;
  source?: string;
  sourceRecipeId?: string;
  checked?: boolean;
};

export type PlanLike = Record<string, string[] | undefined>;

const KEEP_SOURCES = new Set(['Manual', 'Pantry']);

export function isRecipeSourced(item: ReconcileItem): boolean {
  return !!item.source && !KEEP_SOURCES.has(item.source);
}

/** Recipe ids planned in a scope ('w0', 'w1', ...), or all weeks if omitted. */
export function plannedRecipeIds(plan: PlanLike, scope?: string): Set<string> {
  const out = new Set<string>();
  Object.entries(plan || {}).forEach(([slot, ids]) => {
    if (scope && !slot.startsWith(scope + ':')) return;
    (ids || []).forEach((id) => id && out.add(id));
  });
  return out;
}

export type ReconcileResult<T extends ReconcileItem> = {
  kept: T[];
  removed: T[];
};

/**
 * Auto-reconcile after a plan change. `removedIds`/`removedTitles` are the
 * recipes that were planned before and are not planned anywhere now.
 * Checked items, manual items, and pantry staples are always kept.
 */
export function reconcileAfterPlanChange<T extends ReconcileItem>(
  items: T[],
  removedIds: Set<string>,
  removedTitles: Set<string>,
): ReconcileResult<T> {
  const kept: T[] = [];
  const removed: T[] = [];
  for (const item of items) {
    const stale =
      isRecipeSourced(item) &&
      !item.checked &&
      ((item.sourceRecipeId && removedIds.has(item.sourceRecipeId)) ||
        (!item.sourceRecipeId && !!item.source && removedTitles.has(item.source)));
    (stale ? removed : kept).push(item);
  }
  return { kept, removed };
}

/**
 * Reset to this week: drop every recipe-sourced base item (checked or not)
 * so the list rebuilds from this week's plan. Manual items and pantry
 * staples stay. The caller clears this week's completed/checked plan ids
 * so those ingredients come back unchecked, and leaves the cart alone.
 */
export function resetRecipeItems<T extends ReconcileItem>(items: T[]): ReconcileResult<T> {
  const kept: T[] = [];
  const removed: T[] = [];
  for (const item of items) {
    (isRecipeSourced(item) ? removed : kept).push(item);
  }
  return { kept, removed };
}

/** Completed ids to clear on reset: this week's planned entries come back. */
export function resetCompletedIds(completed: string[], scope: string): string[] {
  return completed.filter((id) => !id.startsWith(`plan|${scope}:`));
}
