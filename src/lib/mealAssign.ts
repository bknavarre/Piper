/* Cook / cleanup assignment per DAY in the planner (Brandon's design, 2026-12-24).
   Family names live in My Account (prefs.familyNames, under the display name);
   in the planner they appear as chips below each day's meals and are dragged
   (or tapped, then a zone tapped) onto that day's Cook / Cleanup areas.
   Stored locally as Record<dayKey, DayAssignment>, dayKey = "w0:Fri".
   The earlier per-meal model ("w0:Fri:Dinner") is migrated on load. */
export interface DayAssignment { cook?: string; cleanup?: string }
export type DayAssignments = Record<string, DayAssignment>;
export type MealAssignment = DayAssignment;
export type MealAssignments = DayAssignments;

const clean = (s?: string) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 40);

export function cleanAssignment(a: DayAssignment | undefined): DayAssignment {
  const out: DayAssignment = {};
  if (clean(a?.cook)) out.cook = clean(a?.cook);
  if (clean(a?.cleanup)) out.cleanup = clean(a?.cleanup);
  return out;
}
export const hasAssignment = (a: DayAssignment | undefined) => {
  const c = cleanAssignment(a); return !!(c.cook || c.cleanup);
};
export function assignmentLabel(a: DayAssignment | undefined): string {
  const c = cleanAssignment(a);
  return [c.cook ? `👩‍🍳 ${c.cook} cooks` : '', c.cleanup ? `🧽 ${c.cleanup} cleans up` : ''].filter(Boolean).join(' · ');
}
/** Set/replace one day; empty assignment removes the key so storage stays tidy. */
export function setDayAssignment(map: DayAssignments, key: string, a: DayAssignment): DayAssignments {
  const next = { ...map };
  const c = cleanAssignment(a);
  if (c.cook || c.cleanup) next[key] = c; else delete next[key];
  return next;
}
export const setAssignment = setDayAssignment;

/** Assign one role for a day; assigning the same name again clears it (tap toggle). */
export function assignRole(map: DayAssignments, key: string, role: 'cook' | 'cleanup', name: string): DayAssignments {
  const cur = cleanAssignment(map[key]);
  const n = clean(name);
  if (!n) return map;
  return setDayAssignment(map, key, { ...cur, [role]: cur[role]?.toLowerCase() === n.toLowerCase() ? undefined : n });
}

/** Family-name list hygiene: trimmed, deduped case-insensitively, capped. */
export function cleanFamilyNames(names: string[] | undefined, ownName = ''): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  const own = clean(ownName).toLowerCase();
  for (const n of names || []) {
    const c = clean(n); const k = c.toLowerCase();
    if (c && k !== own && !seen.has(k)) { seen.add(k); out.push(c); }
  }
  return out.slice(0, 12);
}
/**
 * Cook & cleanup on/off (Brandon, 2026-12-24): explicit toggle in My Account
 * wins. Before anyone touches it (pref undefined) it defaults OFF for new
 * users — but existing family names or existing day assignments imply the
 * household already set this up, so it stays on for them.
 */
export function cookCleanupEnabled(
  pref: boolean | undefined,
  ownName: string | undefined,
  familyNames: string[] | undefined,
  assignments: DayAssignments | null | undefined,
): boolean {
  if (typeof pref === 'boolean') return pref;
  if (cleanFamilyNames(familyNames, ownName || '').length > 0) return true;
  return Object.values(assignments || {}).some(a => hasAssignment(a));
}
/** Chips shown in the planner: you first, then family. */
export function plannerNames(ownName: string | undefined, familyNames: string[] | undefined): string[] {
  const own = clean(ownName);
  return [...(own ? [own] : []), ...cleanFamilyNames(familyNames, own)];
}

/**
 * Migrate the old per-meal map ("w0:Fri:Dinner") to per-day ("w0:Fri").
 * Dinner wins; otherwise first meal naming a cook / cleanup fills each role.
 * Already-day keys pass through. Anything unrecognized is dropped gracefully.
 */
export function migrateAssignments(old: Record<string, DayAssignment> | null | undefined): DayAssignments {
  const out: DayAssignments = {};
  if (!old || typeof old !== 'object') return out;
  const mealRank: Record<string, number> = { Dinner: 0, Lunch: 1, Breakfast: 2 };
  const entries = Object.entries(old).sort((a, b) =>
    (mealRank[a[0].split(':')[2] || ''] ?? 3) - (mealRank[b[0].split(':')[2] || ''] ?? 3));
  for (const [k, v] of entries) {
    const parts = k.split(':');
    if (parts.length < 2 || !/^w-?\d+$/.test(parts[0])) continue;
    const dayKey = `${parts[0]}:${parts[1]}`;
    const c = cleanAssignment(v);
    if (!hasAssignment(c)) continue;
    const cur = out[dayKey] || {};
    out[dayKey] = cleanAssignment({ cook: cur.cook || c.cook, cleanup: cur.cleanup || c.cleanup });
  }
  return out;
}

export interface DayAssignmentLine { day: string; titles: string[]; assignment: DayAssignment }
export function assignmentShareText(lines: DayAssignmentLine[], weekLabel = ''): string {
  const rows = lines.filter(l => hasAssignment(l.assignment)).map(l => {
    const c = cleanAssignment(l.assignment);
    const who = [c.cook ? `Cook: ${c.cook}` : '', c.cleanup ? `Cleanup: ${c.cleanup}` : ''].filter(Boolean).join(' · ');
    const meals = (l.titles || []).filter(Boolean).join(', ');
    return `${l.day}${meals ? ': ' + meals : ''}\n  ${who}`;
  });
  return [`🍽️ Piper meal plan${weekLabel ? ' — ' + weekLabel : ''}`, ...rows, 'Planned with Piper · mypiperapp.com'].join('\n');
}
