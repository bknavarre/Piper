// Weekly check-in loop (opt-in, default off, planner stays clean).
// On Sunday/Monday, if enabled and meals were planned, Piper gently asks
// how the week went: Love it (favorites the recipe), Never again (Auto Fill
// stops suggesting it), Leftovers (recorded so the cook can plan around it).
// Dismissing hides it for that week; it never deletes or edits recipes.

export type CheckinRating = 'love' | 'never' | 'leftovers';

/** Monday-of-this-week stamp, e.g. "2026-12-21". Local time. */
export function weekStamp(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const p = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

export function shouldShowCheckin(opts: {
  enabled: boolean | undefined;
  now: Date;
  plannedCount: number;
  dismissedStamp: string | null;
  doneStamp: string | null;
}): boolean {
  if (!opts.enabled) return false; // opt-in only; default off
  const day = opts.now.getDay(); // 0 Sun, 1 Mon
  if (day !== 0 && day !== 1) return false;
  if (opts.plannedCount <= 0) return false;
  const stamp = weekStamp(opts.now);
  if (opts.dismissedStamp === stamp || opts.doneStamp === stamp) return false;
  return true;
}

/** Toggle an id in a list (never-again / leftovers), returning a new list. */
export function toggleId(list: string[] | undefined, id: string, on: boolean): string[] {
  const cur = Array.isArray(list) ? list : [];
  if (on) return cur.includes(id) ? cur : [...cur, id];
  return cur.filter(x => x !== id);
}

/** Auto Fill pool filter: never-again recipes are not suggested again. */
export function excludeNeverAgain<T extends { id: string }>(pool: T[], neverAgain: string[] | undefined): T[] {
  if (!neverAgain || !neverAgain.length) return pool;
  const banned = new Set(neverAgain);
  return pool.filter(r => !banned.has(r.id));
}
