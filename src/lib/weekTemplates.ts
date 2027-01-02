/* Save-a-good-week templates (Brandon, 2027-01-02).
   One tap saves a week's meals + cook/cleanup assignments under a name
   ("Our usual week"); applying one fills a chosen week, and any night can
   be swapped afterwards like a normal plan. Templates store recipe ids
   only — never recipe copies — so they can never lose or fork a recipe.
   Synced per-account in cloud state next to the plan itself. */
import { cleanAssignment, hasAssignment } from './mealAssign';
import type { DayAssignment, DayAssignments } from './mealAssign';

export interface WeekTemplate {
  id: string;
  name: string;
  createdAt: number;
  /** "Mon:Dinner" -> recipe ids (or specials like "Leftovers") */
  meals: Record<string, string[]>;
  /** "Mon" -> who cooks / cleans up */
  assign: Record<string, DayAssignment>;
}

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MEALS = ['Breakfast', 'Lunch', 'Dinner'];
export const MAX_TEMPLATES = 20;

const cleanName = (s: unknown) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 60);

/** Capture one week (weekKey like "w0") from the live plan + assignments. */
export function captureWeek(
  plan: Record<string, string[]>,
  assign: DayAssignments,
  weekKey: string,
  name: string,
  id: string,
  now: number,
): WeekTemplate {
  const meals: Record<string, string[]> = {};
  for (const d of DAYS) for (const m of MEALS) {
    const v = plan[`${weekKey}:${d}:${m}`];
    if (Array.isArray(v) && v.length) meals[`${d}:${m}`] = [...v];
  }
  const asg: Record<string, DayAssignment> = {};
  for (const d of DAYS) {
    const a = cleanAssignment(assign?.[`${weekKey}:${d}`]);
    if (hasAssignment(a)) asg[d] = a;
  }
  return { id, name: cleanName(name) || 'Our usual week', createdAt: now, meals, assign: asg };
}

export const templateMealCount = (t: WeekTemplate) =>
  Object.values(t.meals || {}).filter(v => Array.isArray(v) && v.length).length;

/** Does this week already have meals? (Applying asks before replacing.) */
export function weekHasMeals(plan: Record<string, string[]>, weekKey: string): boolean {
  return DAYS.some(d => MEALS.some(m => (plan[`${weekKey}:${d}:${m}`] || []).length > 0));
}

/**
 * Apply a template to a week. That week becomes the template (empty slots
 * in the template clear the slot); every other week is untouched. Returns
 * new plan/assign objects — inputs are never mutated.
 */
export function applyWeek(
  plan: Record<string, string[]>,
  assign: DayAssignments,
  t: WeekTemplate,
  weekKey: string,
): { plan: Record<string, string[]>; assign: DayAssignments } {
  const nextPlan = { ...plan };
  const nextAssign = { ...assign };
  for (const d of DAYS) {
    for (const m of MEALS) {
      const v = t.meals?.[`${d}:${m}`];
      if (Array.isArray(v) && v.length) nextPlan[`${weekKey}:${d}:${m}`] = [...v];
      else delete nextPlan[`${weekKey}:${d}:${m}`];
    }
    const a = cleanAssignment(t.assign?.[d]);
    if (hasAssignment(a)) nextAssign[`${weekKey}:${d}`] = a;
    else delete nextAssign[`${weekKey}:${d}`];
  }
  return { plan: nextPlan, assign: nextAssign };
}

/** Save a template; same name (any case) replaces the old one in place. */
export function upsertTemplate(list: WeekTemplate[], t: WeekTemplate): WeekTemplate[] {
  const clean = cleanTemplates([t])[0];
  if (!clean) return list;
  const ix = list.findIndex(x => x.name.toLowerCase() === clean.name.toLowerCase());
  const next = ix >= 0 ? list.map((x, i) => (i === ix ? { ...clean, id: x.id } : x)) : [clean, ...list];
  return next.slice(0, MAX_TEMPLATES);
}

/** Validate templates coming from localStorage / cloud; drop anything odd. */
export function cleanTemplates(raw: unknown): WeekTemplate[] {
  if (!Array.isArray(raw)) return [];
  const out: WeekTemplate[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Partial<WeekTemplate>;
    const name = cleanName(t.name);
    if (!name || typeof t.id !== 'string' || !t.id) continue;
    const meals: Record<string, string[]> = {};
    for (const d of DAYS) for (const m of MEALS) {
      const v = (t.meals as Record<string, unknown> | undefined)?.[`${d}:${m}`];
      if (Array.isArray(v)) {
        const ids = v.filter(x => typeof x === 'string' && x).slice(0, 10);
        if (ids.length) meals[`${d}:${m}`] = ids;
      }
    }
    const assign: Record<string, DayAssignment> = {};
    for (const d of DAYS) {
      const a = cleanAssignment((t.assign as Record<string, DayAssignment> | undefined)?.[d]);
      if (hasAssignment(a)) assign[d] = a;
    }
    out.push({ id: t.id.slice(0, 80), name, createdAt: typeof t.createdAt === 'number' ? t.createdAt : 0, meals, assign });
    if (out.length >= MAX_TEMPLATES) break;
  }
  return out;
}
