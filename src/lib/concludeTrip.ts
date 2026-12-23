/* Roadmap 2: Conclude Trip -> Pantry. Name-only, checked items only,
   no duplicates, no quantities. Pure logic for testability. */
import { purchasePatch } from './smartPantry';
import type { SmartPantryItem } from './smartPantry';
export type PantryLike = { id: string; name: string; category: string; inStock: boolean; low?: boolean; store: string; price: number } & SmartPantryItem;
export type GroceryLike = { name: string; category?: string; store?: string; price?: number; members?: GroceryLike[] };
export const pantryKey = (name: string) => String(name || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
/** Strip leading quantity/unit-ish noise so "2 gallons milk" -> "Milk"-ish name-only. */
export function pantryDisplayName(name: string): string {
  let s = String(name || '').trim();
  s = s.replace(/^\d+(\.\d+)?\s*(x\s*)?/i, '');
  s = s.replace(/^(gallons?|quarts?|pints?|liters?|litres?|lbs?|pounds?|oz|ounces?|cans?|boxes?|bags?|bottles?|jars?|packs?|packages?|bunches?|heads?|dozen)\s+(of\s+)?/i, '');
  s = s.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
export function concludeTripToPantry<P extends PantryLike>(
  cart: GroceryLike[], pantry: P[],
  make: (name: string, from: GroceryLike) => P,
  opts: { autoEnabled?: boolean; now?: number } = {},
): { pantry: P[]; added: P[]; alreadyHad: number; updated: number } {
  // Choice is made at the Conclude Trip button (add to pantry or not);
  // the weekly-staples toggle no longer gates this.
  const now = opts.now ?? Date.now();
  if (opts.autoEnabled === false) return { pantry, added: [], alreadyHad: 0, updated: 0 };
  const byKey = new Map(pantry.map(p => [pantryKey(p.name), p]));
  const have = new Set(byKey.keys());
  const added: P[] = []; let alreadyHad = 0; let updated = 0;
  const touched = new Map<string, P>();
  const lines: GroceryLike[] = [];
  for (const item of cart) { if (item.members?.length) lines.push(...item.members); else lines.push(item); }
  for (const line of lines) {
    const name = pantryDisplayName(line.name);
    const key = pantryKey(name);
    if (!key) continue;
    const existing = byKey.get(key);
    if (existing) {
      alreadyHad++;
      if (touched.has(existing.id)) continue;
      touched.set(existing.id, { ...existing, inStock: false, low: false, ...purchasePatch(existing, true, now) });
      updated++;
      continue;
    }
    if (have.has(key)) { alreadyHad++; continue; }
    have.add(key);
    const fresh = make(name, line);
    added.push({ ...fresh, ...purchasePatch(fresh, true, now) });
  }
  // Piper semantics: inStock=false means "have it" in pantry (see splitPantry).
  const next = [...added.map(p => ({ ...p, inStock: false, low: false })),
    ...pantry.map(p => touched.get(p.id) || p)];
  return { pantry: next, added, alreadyHad, updated };
}
