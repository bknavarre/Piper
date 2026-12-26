// Hosting menu: build a gathering menu from the user's OWN recipes.
// Guest count scales each recipe (guests / servings, capped sanely);
// the menu text is shareable, and scaled ingredients can go to the
// grocery list (which sorts by aisle and balances against the pantry).

export interface HostingRecipe {
  id: string;
  title: string;
  servings?: number;
  time?: number;
  ingredients: string[];
}

/** Scale factor for a recipe at a guest count. 0.5x–4x, rounded to quarters. */
export function hostingScale(guests: number, servings: number | undefined): number {
  const g = Math.max(1, Math.min(100, Math.round(guests) || 1));
  const s = servings && servings > 0 ? servings : 4;
  const raw = g / s;
  const capped = Math.max(0.5, Math.min(4, raw));
  return Math.round(capped * 4) / 4;
}

export function scaleLabel(scale: number): string {
  if (scale === 1) return 'as written';
  const nice: Record<string, string> = { '0.5': '½×', '0.75': '¾×', '1.5': '1½×', '2.5': '2½×' };
  return (nice[String(scale)] || scale + '×') + ' recipe';
}

/** Shareable plain-text menu. scaleLine is the app's ingredient scaler. */
export function hostingMenuText(
  recipes: HostingRecipe[],
  guests: number,
  scaleLine: (line: string, scale: number) => string,
  hostName?: string,
): string {
  const out: string[] = [];
  out.push((hostName ? hostName + '’s menu' : 'Menu') + ' · ' + guests + ' guest' + (guests === 1 ? '' : 's'));
  out.push('');
  for (const r of recipes) {
    const scale = hostingScale(guests, r.servings);
    out.push(r.title + ' (' + scaleLabel(scale) + (r.time ? ', ' + r.time + ' min' : '') + ')');
    for (const line of r.ingredients) out.push('  • ' + scaleLine(line, scale));
    out.push('');
  }
  out.push('Planned with Piper · mypiperapp.com');
  return out.join('\n').trim();
}

/** All scaled ingredient lines across the menu, for the grocery list. */
export function hostingGroceryLines(
  recipes: HostingRecipe[],
  guests: number,
  scaleLine: (line: string, scale: number) => string,
): string[] {
  const lines: string[] = [];
  for (const r of recipes) {
    const scale = hostingScale(guests, r.servings);
    for (const line of r.ingredients) {
      const scaled = scaleLine(line, scale).trim();
      if (scaled) lines.push(scaled);
    }
  }
  return lines;
}
