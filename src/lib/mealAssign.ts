/* Cook / cleanup assignment per planned meal. Pure + testable.
   Stored locally as Record<slotKey, MealAssignment> where slotKey = "w0:Fri:Dinner". */
export interface MealAssignment { cook?: string; cleanup?: string }
export type MealAssignments = Record<string, MealAssignment>;

const clean = (s?: string) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 40);

export function cleanAssignment(a: MealAssignment | undefined): MealAssignment {
  const out: MealAssignment = {};
  if (clean(a?.cook)) out.cook = clean(a?.cook);
  if (clean(a?.cleanup)) out.cleanup = clean(a?.cleanup);
  return out;
}
export const hasAssignment = (a: MealAssignment | undefined) => {
  const c = cleanAssignment(a); return !!(c.cook || c.cleanup);
};
export function assignmentLabel(a: MealAssignment | undefined): string {
  const c = cleanAssignment(a);
  return [c.cook ? `👩‍🍳 ${c.cook} cooks` : '', c.cleanup ? `🧽 ${c.cleanup} cleans up` : ''].filter(Boolean).join(' · ');
}
/** Set/replace one slot; empty assignment removes the key so storage stays tidy. */
export function setAssignment(map: MealAssignments, key: string, a: MealAssignment): MealAssignments {
  const next = { ...map };
  const c = cleanAssignment(a);
  if (c.cook || c.cleanup) next[key] = c; else delete next[key];
  return next;
}
/** Names seen before (for quick-pick), most recent first, deduped case-insensitively. */
export function knownNames(map: MealAssignments, extra: string[] = []): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  for (const n of [...extra, ...Object.values(map).flatMap(a => [a.cook || '', a.cleanup || ''])]) {
    const c = clean(n); const k = c.toLowerCase();
    if (c && !seen.has(k)) { seen.add(k); out.push(c); }
  }
  return out.slice(0, 12);
}
export interface AssignmentLine { day: string; meal: string; title: string; assignment: MealAssignment }
export function assignmentShareText(lines: AssignmentLine[], weekLabel = ''): string {
  const rows = lines.filter(l => hasAssignment(l.assignment)).map(l => {
    const c = cleanAssignment(l.assignment);
    const who = [c.cook ? `Cook: ${c.cook}` : '', c.cleanup ? `Cleanup: ${c.cleanup}` : ''].filter(Boolean).join(' · ');
    return `${l.day} ${l.meal}: ${l.title}\n  ${who}`;
  });
  return [`🍽️ Piper meal plan${weekLabel ? ' — ' + weekLabel : ''}`, ...rows, 'Planned with Piper · mypiperapp.com'].join('\n');
}
