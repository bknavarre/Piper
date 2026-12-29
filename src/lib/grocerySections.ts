/* Grocery sections (Brandon, 2026-12-29): editing a shopping item's
   section is a dropdown of canonical sections + the user's own custom
   sections, with an add-new option — free text invited misspellings
   ("Bakng", "dairy and eggs") that split the list into near-duplicate
   sections. Names are normalized (case/spacing/&) and near-miss
   spellings resolve to the section they plainly mean. */

export const CANONICAL_SECTIONS = [
  'Produce',
  'Fresh Herbs',
  'Meat & Poultry',
  'Seafood',
  'Deli',
  'Milk & Cream',
  'Cheese',
  'Dairy & Eggs',
  'Bread & Bakery',
  'Baking',
  'Spices & Seasonings',
  'Soup & Broth',
  'Canned Goods',
  'Pasta',
  'Rice & Grains',
  'Pantry & Dry Goods',
  'Oils & Vinegars',
  'Condiments & Sauces',
  'Spreads',
  'Cereal & Breakfast',
  'Snacks',
  'Beverages',
  'Frozen',
  'Paper & Household',
  'Household',
] as const;

const ACRONYMS = new Set(['BBQ', 'USA', 'UK']);

/** "  dairy   and eggs " -> "Dairy & Eggs"; "bbq & grilling" -> "BBQ & Grilling" */
export function normalizeSectionName(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[·•|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!,;:]+$/, '')
    .trim()
    .slice(0, 60);
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      if (word === '&' || /^and$/i.test(word)) return '&';
      return word
        .split('-')
        .map((part) => {
          if (!part) return part;
          const upper = part.toUpperCase();
          if (ACRONYMS.has(upper)) return upper;
          return upper.charAt(0) + part.slice(1).toLowerCase();
        })
        .join('-');
    })
    .join(' ')
    .replace(/\s*&\s*/g, ' & ')
    .trim();
}

/** Comparison key: case/punctuation/& insensitive. */
export function sectionKey(name: string): string {
  return normalizeSectionName(name)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

export type ResolvedSection = {
  /** The section name to save ('' when blank). */
  name: string;
  /** True when this is a brand-new custom section worth remembering. */
  isNew: boolean;
  /** Set when a near-miss spelling was corrected to an existing section. */
  correctedFrom?: string;
};

/**
 * Resolve typed/picked text to a section: exact (key) match wins, then a
 * unique near-miss spelling, otherwise a normalized new custom section.
 */
export function resolveSection(raw: string, custom: string[] = []): ResolvedSection {
  const normalized = normalizeSectionName(raw);
  if (!normalized) return { name: '', isNew: false };
  const poolByKey = new Map<string, string>();
  for (const s of [...CANONICAL_SECTIONS, ...custom.map(normalizeSectionName).filter(Boolean)]) {
    if (!poolByKey.has(sectionKey(s))) poolByKey.set(sectionKey(s), s);
  }
  const pool = [...poolByKey.values()];
  const key = sectionKey(normalized);
  const exact = pool.find((s) => sectionKey(s) === key);
  if (exact) return { name: exact, isNew: false };
  // Near-miss: allow 1 edit for short names, 2 for longer ones, and only
  // when one candidate is clearly closest (no guessing between two).
  const limit = key.length <= 5 ? 1 : 2;
  let best: string | undefined;
  let bestDist = Infinity;
  let tied = false;
  for (const candidate of pool) {
    const dist = levenshtein(key, sectionKey(candidate));
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
      tied = false;
    } else if (dist === bestDist) {
      tied = true;
    }
  }
  if (best && !tied && bestDist <= limit) {
    return { name: best, isNew: false, correctedFrom: normalized };
  }
  return { name: normalized, isNew: true };
}

/** Section part of a stored aisle string: "Aisle 5 · Baking" -> "Baking". */
export function sectionFromAisle(aisle: string): string {
  const t = String(aisle || '').trim();
  if (!t || /^\d+[a-z]?$/i.test(t)) return '';
  const m = t.match(/^aisle\s+[^·]+?\s*(?:·\s*(.*))?$/i);
  if (!m) return t;
  const sec = (m[1] || '').trim();
  return /^\d+[a-z]?$/i.test(sec) ? '' : sec;
}

/**
 * Rewrite a stored aisle string with its section resolved, preserving any
 * aisle number: "Aisle 5 · Bakng" -> "Aisle 5 · Baking". Canonical and
 * unknown-custom sections pass through normalized; blank stays blank.
 */
export function migrateAisleSection(aisle: string, custom: string[] = []): string {
  const t = String(aisle || '').trim();
  const section = sectionFromAisle(t);
  if (!section) return aisle;
  const resolved = resolveSection(section, custom).name;
  if (!resolved || resolved === section) return aisle;
  const m = t.match(/^(aisle\s+[^·]+?)\s*(?:·\s*.*)?$/i);
  return m ? `${m[1].trim()} · ${resolved}` : resolved;
}

/**
 * Dropdown options: canonical sections in aisle order, then the user's
 * custom sections (saved list + any already on items) alphabetically.
 * Misspelled variants of canonical sections are folded away, not listed.
 */
export function mergeSections(custom: string[] = [], fromAisles: string[] = []): string[] {
  const seen = new Set(CANONICAL_SECTIONS.map(sectionKey));
  const extras: string[] = [];
  for (const raw of [...custom, ...fromAisles.map(sectionFromAisle)]) {
    if (!raw || !raw.trim()) continue;
    const resolved = resolveSection(raw, extras);
    if (!resolved.name || seen.has(sectionKey(resolved.name))) continue;
    seen.add(sectionKey(resolved.name));
    extras.push(resolved.name);
  }
  extras.sort((a, b) => a.localeCompare(b));
  return [...CANONICAL_SECTIONS, ...extras];
}

/** Clean a saved custom-sections list: normalized, deduped, no canonical dupes. */
export function cleanCustomSections(custom: string[] = []): string[] {
  return mergeSections(custom).filter(
    (s) => !(CANONICAL_SECTIONS as readonly string[]).includes(s),
  );
}
