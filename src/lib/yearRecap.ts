/* Year-recap stats from local data only. Pure + testable. Honest numbers:
   anything Piper does not actually track is omitted (null), never estimated. */
export interface RecapRecipe { title: string; favorite?: boolean; madeCount?: number; savedAt?: number; archived?: boolean; trial?: boolean }
export interface YearRecap {
  year: number;
  recipesSavedThisYear: number | null; // null when no savedAt data exists at all
  totalRecipes: number;
  favorites: number;
  mostCooked: { title: string; count: number } | null;
  totalCooks: number | null;           // null when madeCount never recorded
  weeksPlanned: number | null;         // distinct plan weeks holding a meal; null when plan empty
  mealsPlanned: number;
  tripsConcluded: number | null;       // recorded from this update onward; null when none recorded
}
const SEED = /^r\d+$|^web\d+$/;
export function yearRecap(
  recipes: RecapRecipe[],
  plan: Record<string, string[]>,
  trips: { year: number; count: number } | null,
  year = new Date().getFullYear(),
): YearRecap {
  const mine = recipes.filter(r => !r.trial);
  const real = mine.filter(r => !(r as any).id || !SEED.test(String((r as any).id)));
  const withSavedAt = real.filter(r => typeof r.savedAt === 'number' && r.savedAt! > 0);
  const cooked = real.filter(r => (r.madeCount || 0) > 0).sort((a, b) => (b.madeCount || 0) - (a.madeCount || 0));
  const weeks = new Set<string>(); let meals = 0;
  for (const [k, v] of Object.entries(plan || {})) {
    if (Array.isArray(v) && v.some(Boolean)) { weeks.add(k.split(':')[0]); meals++; }
  }
  return {
    year,
    recipesSavedThisYear: withSavedAt.length
      ? withSavedAt.filter(r => new Date(r.savedAt!).getFullYear() === year).length
      : null,
    totalRecipes: real.length,
    favorites: real.filter(r => r.favorite).length,
    mostCooked: cooked.length ? { title: cooked[0].title, count: cooked[0].madeCount || 0 } : null,
    totalCooks: cooked.length ? cooked.reduce((n, r) => n + (r.madeCount || 0), 0) : null,
    weeksPlanned: weeks.size ? weeks.size : null,
    mealsPlanned: meals,
    tripsConcluded: trips && trips.year === year && trips.count > 0 ? trips.count : null,
  };
}
/** Display rows for the card; only stats that exist. */
export function recapRows(r: YearRecap): { value: string; label: string }[] {
  const rows: { value: string; label: string }[] = [];
  if (r.recipesSavedThisYear !== null) rows.push({ value: String(r.recipesSavedThisYear), label: `recipes saved in ${r.year}` });
  rows.push({ value: String(r.totalRecipes), label: 'recipes in my box' });
  if (r.totalCooks !== null) rows.push({ value: String(r.totalCooks), label: 'times I cooked with Piper' });
  if (r.weeksPlanned !== null) rows.push({ value: String(r.weeksPlanned), label: r.weeksPlanned === 1 ? 'week of meals planned' : 'weeks of meals planned' });
  if (r.tripsConcluded !== null) rows.push({ value: String(r.tripsConcluded), label: r.tripsConcluded === 1 ? 'grocery trip concluded' : 'grocery trips concluded' });
  if (r.favorites > 0) rows.push({ value: String(r.favorites), label: 'favorite recipes' });
  return rows.slice(0, 6);
}
