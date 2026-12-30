/* Your usuals (Dec 29): the brand/pack a household actually buys, per
   item + store, learned from receipt review ("Save as my usual").
   Estimates price the usual first; with no usual, a tier setting
   (cheapest / store brand / premium) scales the price-book estimate.
   Sale price never overwrites the regular price, and a >20% jump in a
   usual's regular price is flagged for the user, never applied silently.
   Usual labels (brand/pack) are private: community observations only ever
   carry the generic item name (see communityObservations in receipt.ts). */
import { normName, nameTokens, priceKey, matchScore } from './receipt';
import type { Receipt, ReceiptLine } from './receipt';

export type PriceTier = 'cheapest' | 'store' | 'premium';

export type Usual = {
  item: string;            // generic grocery name, e.g. "eggs"
  store: string;           // e.g. "H-E-B" — a usual is per store
  label: string;           // private brand/pack, e.g. "Hill Country Fare Eggs 18 ct"
  pack?: string;           // e.g. "18 ct", "12 oz", "1 gal"
  price: number;           // regular unit price (never a sale price)
  salePrice?: number;      // last sale unit price, kept apart
  onSale?: boolean;
  updatedAt: number;
  source: 'receipt' | 'manual';
  flagged?: { price: number; label: string; at: number }; // >20% jump awaiting a decision
};

export const TIER_FACTOR: Record<PriceTier, number> = {
  cheapest: 0.85,
  store: 1,
  premium: 1.35,
};

export const tierFactor = (tier?: PriceTier): number => TIER_FACTOR[tier || 'store'] ?? 1;

export const usualKey = (store: string, item: string) => priceKey(store, item);

const PACK_RE = /\b(\d+(?:\.\d+)?)\s*(ct|count|pk|pack|oz|lb|lbs|gal|gallon|qt|pt|fl oz|ml|l|dozen|dz)\b/i;

/** Pack size as printed, normalized a little ("18CT" -> "18 ct"). */
export function packOf(description: string): string | undefined {
  const m = String(description || '').match(PACK_RE);
  if (!m) return undefined;
  const unit = m[2].toLowerCase().replace('count', 'ct').replace('pack', 'pk').replace('gallon', 'gal').replace('dozen', 'ct').replace('dz', 'ct');
  const n = unit === 'ct' && /dozen|dz/i.test(m[2]) ? String(Number(m[1]) * 12) : m[1];
  return `${n} ${unit}`;
}

const titleish = (s: string) =>
  s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase())
    .replace(/(\d+)\s*(ct|oz|lb|gal|qt|pt|ml|pk)\b/gi, (_, n, u) => `${n} ${u.toLowerCase()}`);

/** Private display label for a receipt line: the printed description,
    cleaned up. Falls back to the generic name. Never shared. */
export function usualLabel(line: ReceiptLine): string {
  // Worker v25 / client split already separated the brand/product.
  if (line.brandLabel && line.brandLabel.trim()) return line.brandLabel.trim().slice(0, 70);
  const desc = String(line.description || '').replace(/\s+/g, ' ').trim();
  if (!desc) return line.name.trim();
  // Abbreviated all-caps receipt text reads better title-cased; mixed
  // case from the AI reader is already human, keep it.
  const shouty = desc === desc.toUpperCase() && /[A-Z]/.test(desc);
  return (shouty ? titleish(desc) : desc).slice(0, 70);
}

/** Regular (non-sale) unit price of a receipt line. */
export function regularUnitPrice(line: ReceiptLine): number {
  if (line.onSale && line.regularPrice) {
    return Math.round((line.regularPrice / (line.qty || 1)) * 100) / 100;
  }
  return line.unitPrice;
}

export const JUMP_THRESHOLD = 0.2;

/** Signed % change from old to new, or null when not computable. */
export function priceJump(oldPrice: number, newPrice: number): number | null {
  if (!(oldPrice > 0) || !(newPrice > 0)) return null;
  return (newPrice - oldPrice) / oldPrice;
}

export const isJump = (oldPrice: number, newPrice: number): boolean => {
  const j = priceJump(oldPrice, newPrice);
  return j !== null && Math.abs(j) > JUMP_THRESHOLD;
};

export type UsualSaveResult = {
  usuals: Record<string, Usual>;
  saved: number;      // usuals created/updated at the new price
  flagged: number;    // jumps held for a decision (old price kept)
};

/** Apply receipt lines the user marked "save as my usual".
    - New usual: created at the regular price (sale kept apart).
    - Existing, price within 20%: updated (label/pack refresh too).
    - Existing, regular price jumped >20%: flagged; estimate keeps the
      old price until the user accepts in My Account.
    - A sale line never teaches the sale price as the regular price. */
export function applyReceiptUsuals(
  existing: Record<string, Usual> | undefined,
  receipt: Receipt,
  now = Date.now(),
): UsualSaveResult {
  const usuals: Record<string, Usual> = { ...(existing || {}) };
  let saved = 0, flagged = 0;
  receipt.lines
    .filter(l => l.include && l.saveUsual && l.name.trim() && l.unitPrice > 0 && receipt.store.trim())
    .forEach(l => {
      const key = usualKey(receipt.store, l.name);
      const label = usualLabel(l);
      const pack = packOf(l.description) || packOf(label);
      const regular = regularUnitPrice(l);
      const prev = usuals[key];
      const base: Usual = {
        item: l.name.trim(),
        store: receipt.store.trim(),
        label,
        pack,
        price: regular,
        salePrice: l.onSale ? l.unitPrice : undefined,
        onSale: l.onSale || undefined,
        updatedAt: now,
        source: 'receipt',
      };
      if (prev && isJump(prev.price, regular)) {
        // Hold the jump: keep estimating with the old usual.
        usuals[key] = {
          ...prev,
          salePrice: l.onSale ? l.unitPrice : prev.salePrice,
          onSale: l.onSale || undefined,
          flagged: { price: regular, label, at: now },
        };
        flagged++;
      } else {
        usuals[key] = base;
        saved++;
      }
    });
  return { usuals, saved, flagged };
}

/** Accept a flagged jump: the new price/label become the usual. */
export function acceptFlagged(usual: Usual, now = Date.now()): Usual {
  if (!usual.flagged) return usual;
  const { flagged, ...rest } = usual;
  return {
    ...rest,
    price: flagged.price,
    label: flagged.label,
    pack: packOf(flagged.label) || usual.pack,
    updatedAt: now,
  };
}

/** Keep the old usual; drop the pending jump. */
export function dismissFlagged(usual: Usual): Usual {
  if (!usual.flagged) return usual;
  const { flagged, ...rest } = usual;
  return rest;
}

/** The usual for an item at a store: exact key first, then a token
    match so "eggs" finds a usual saved as "large eggs" and vice versa. */
export function usualFor(
  usuals: Record<string, Usual> | undefined,
  store: string,
  itemName: string,
): Usual | undefined {
  if (!usuals || !store || !itemName) return undefined;
  const exact = usuals[usualKey(store, itemName)];
  if (exact) return exact;
  const storeNorm = normName(store);
  let best: Usual | undefined;
  let bestScore = 0;
  for (const u of Object.values(usuals)) {
    if (normName(u.store) !== storeNorm) continue;
    const score = matchScore(u.item, itemName);
    // Require the shorter name to be fully covered (eggs <-> large eggs),
    // not a loose overlap (egg noodles must not price as eggs).
    const a = new Set(nameTokens(u.item));
    const b = new Set(nameTokens(itemName));
    const shorter = a.size <= b.size ? a : b;
    const longer = a.size <= b.size ? b : a;
    // Extra tokens must be mere descriptors (large eggs ~ eggs), never a
    // different food (egg noodles is not eggs).
    const DESCRIPTOR = new Set(['large', 'small', 'medium', 'whole', 'fresh', 'organic', 'boneless', 'skinless', 'ground', 'sliced', 'shredded', 'unsalted', 'salted', 'frozen', 'raw', 'dried', 'canned', 'baby', 'mini', 'extra', 'virgin', 'low', 'fat', 'free', 'range', 'brown', 'white', 'yellow', 'red', 'green', 'sweet']);
    let covered = shorter.size > 0;
    shorter.forEach(w => { if (!longer.has(w)) covered = false; });
    longer.forEach(w => { if (!shorter.has(w) && !DESCRIPTOR.has(w)) covered = false; });
    if (covered && score > bestScore) { best = u; bestScore = score; }
  }
  return best;
}

/** What an estimate should use for an item at a store, in priority
    order: usual (regular price) > receipt price > tier-scaled model.
    Returns the price and where it came from, for honest labeling. */
export function pricedEstimate(opts: {
  usual?: Usual;
  receiptPrice?: number;
  modeledPrice: number;
  tier?: PriceTier;
}): { price: number; source: 'usual' | 'receipt' | 'estimate' } {
  if (opts.usual && opts.usual.price > 0) {
    return { price: opts.usual.price, source: 'usual' };
  }
  if (opts.receiptPrice && opts.receiptPrice > 0) {
    return { price: opts.receiptPrice, source: 'receipt' };
  }
  return {
    price: Math.max(0.49, Math.round(opts.modeledPrice * tierFactor(opts.tier) * 100) / 100),
    source: 'estimate',
  };
}
