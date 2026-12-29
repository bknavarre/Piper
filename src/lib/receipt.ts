/* Receipt scan pricing (Dec 29): pure parsing / matching / calibration.
   AI vision returns JSON; this module normalizes it, attaches discount
   lines to the item above them (sale vs regular), fuzzy-matches lines to
   grocery/pantry names, and turns confirmed lines into household prices.
   No photo, payment, loyalty, name or address data ever leaves this shape. */

export type ReceiptLine = {
  id: string;
  description: string;      // as printed, cleaned
  name: string;             // plain grocery name (editable in review)
  qty: number;
  unitPrice: number;        // paid per unit
  paidPrice: number;        // paid for the line (after discounts)
  regularPrice?: number;    // pre-discount line price when on sale
  onSale: boolean;
  matchedName?: string;     // grocery/pantry candidate it matched
  include: boolean;
  saveUsual?: boolean;      // user asked to save brand/pack as their usual (private)
};

export type Receipt = {
  store: string;
  date: string;             // YYYY-MM-DD or ''
  subtotal?: number;
  tax?: number;
  total?: number;
  lines: ReceiptLine[];
};

export type HouseholdPrice = {
  name: string;             // normalized grocery name
  store: string;
  unitPrice: number;
  regularPrice?: number;
  onSale?: boolean;
  qty?: number;
  updatedAt: number;
  source: 'receipt';
};

export type StoreCalibration = {
  factor: number;           // actual / estimate, bounded
  trips: number;
  lastActual: number;
  lastEstimate: number;
  updatedAt: number;
};

const money = (v: unknown): number | undefined => {
  if (v == null || v === '') return undefined;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^0-9.\-]/g, ''));
  return isFinite(n) ? Math.round(n * 100) / 100 : undefined;
};

export const normName = (s: string): string =>
  String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/\b(?:the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();

const ABBREV: Record<string, string> = {
  bnls: 'boneless', sknls: 'skinless', chkn: 'chicken', brst: 'breast', grnd: 'ground',
  bf: 'beef', org: 'organic', whl: 'whole', mlk: 'milk', chs: 'cheese', chz: 'cheese',
  veg: 'vegetable', tom: 'tomato', pot: 'potato', blk: 'black', wht: 'white',
  sm: 'small', lg: 'large', med: 'medium', pkg: 'package', ct: 'count', dz: 'dozen',
  gal: 'gallon', lb: 'lb', oz: 'oz', frz: 'frozen', frsh: 'fresh', bcn: 'bacon',
  slcd: 'sliced', shrdd: 'shredded', unslt: 'unsalted', sltd: 'salted',
};

export function expandAbbrev(s: string): string {
  return normName(s).split(' ').map(w => ABBREV[w] || w).join(' ');
}

const singular = (w: string) =>
  w.length > 3 && w.endsWith('ies') ? w.slice(0, -3) + 'y'
  : w.length > 3 && w.endsWith('oes') ? w.slice(0, -2)
  : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;

export const nameTokens = (s: string): string[] =>
  expandAbbrev(s).split(' ').filter(w => w && !/^\d+$/.test(w)).map(singular);

/** 0..1 similarity between a receipt description and a grocery name. */
export function matchScore(receiptName: string, candidate: string): number {
  const a = new Set(nameTokens(receiptName));
  const b = new Set(nameTokens(candidate));
  if (!a.size || !b.size) return 0;
  let hit = 0;
  b.forEach(w => { if (a.has(w)) hit++; });
  const cover = hit / b.size;               // candidate fully present?
  const jaccard = hit / new Set([...a, ...b]).size;
  return Math.round((cover * 0.7 + jaccard * 0.3) * 1000) / 1000;
}

export function bestMatch(receiptName: string, candidates: string[]): { name: string; score: number } | null {
  let best: { name: string; score: number } | null = null;
  for (const c of candidates) {
    const score = matchScore(receiptName, c);
    if (score >= 0.55 && (!best || score > best.score)) best = { name: c, score };
  }
  return best;
}

const DISCOUNT_RE = /\b(?:discount|savings?|coupon|promo|promotion|sale|special|deal|loyalty|member|price cut|reduced|markdown|bogo|free)\b/i;
const SKIP_RE = /\b(?:subtotal|total|tax|balance|change|cash|card|visa|mastercard|amex|debit|credit|payment|tender|auth|approval|ref(?:erence)?|transaction|receipt|thank you|store #|register|cashier|loyalty points|points earned|fuel points)\b|\*{2,}\d{2,}/i;

/** Normalize AI JSON (or a loose object) into a Receipt. Discount lines
    (negative price or discount wording) fold into the previous item and
    mark it on sale with its regular price preserved. */
export function normalizeReceipt(raw: any, idFor: (i: number) => string = i => 'r' + i): Receipt {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawLines: any[] = Array.isArray(src.lines) ? src.lines : Array.isArray(src.items) ? src.items : [];
  const lines: ReceiptLine[] = [];
  rawLines.slice(0, 120).forEach((l: any, i: number) => {
    if (!l || typeof l !== 'object') return;
    const desc = String(l.description ?? l.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!desc) return;
    const paid = money(l.paidPrice ?? l.price ?? l.total ?? l.amount);
    const discount = money(l.discount);
    const isDiscountLine = (paid !== undefined && paid < 0) || (DISCOUNT_RE.test(desc) && (paid === undefined || paid <= 0 || discount !== undefined));
    if (isDiscountLine && lines.length) {
      const prev = lines[lines.length - 1];
      const off = Math.abs(paid ?? discount ?? 0);
      if (off > 0 && off < prev.paidPrice + 0.005) {
        prev.regularPrice = prev.regularPrice ?? prev.paidPrice;
        prev.paidPrice = Math.round((prev.paidPrice - off) * 100) / 100;
        prev.unitPrice = prev.qty > 0 ? Math.round((prev.paidPrice / prev.qty) * 100) / 100 : prev.paidPrice;
        prev.onSale = true;
      }
      return;
    }
    if (SKIP_RE.test(desc) && paid !== undefined) return;
    if (paid === undefined || paid <= 0) return;
    const qtyRaw = Number(l.qty ?? l.quantity ?? 1);
    const qty = isFinite(qtyRaw) && qtyRaw > 0 && qtyRaw <= 99 ? Math.round(qtyRaw * 100) / 100 : 1;
    const regular = money(l.regularPrice ?? l.wasPrice ?? l.listPrice);
    const lineDiscount = discount !== undefined && discount > 0 ? discount : 0;
    const paidFinal = lineDiscount && regular === undefined
      ? Math.max(0, Math.round((paid - lineDiscount) * 100) / 100) : paid;
    const onSale = l.onSale === true || lineDiscount > 0 || (regular !== undefined && regular > paidFinal + 0.005);
    lines.push({
      id: idFor(i),
      description: desc,
      name: String(l.name && l.name !== desc ? l.name : expandAbbrev(desc)).slice(0, 70),
      qty,
      paidPrice: paidFinal,
      unitPrice: qty > 0 ? Math.round((paidFinal / qty) * 100) / 100 : paidFinal,
      regularPrice: onSale ? (regular ?? (lineDiscount ? Math.round((paidFinal + lineDiscount) * 100) / 100 : undefined)) : undefined,
      onSale,
      include: true,
    });
  });
  const date = String(src.date || '').slice(0, 10);
  return {
    store: String(src.store || '').replace(/\s+/g, ' ').trim().slice(0, 60),
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
    subtotal: money(src.subtotal),
    tax: money(src.tax),
    total: money(src.total),
    lines,
  };
}

/** Plain-text receipt parser — used for tests and as a manual fallback.
    Handles "NAME 1.99", "2 @ 1.50 NAME 3.00", discount lines "-0.50". */
export function parseReceiptText(text: string): Receipt {
  const rawLines: any[] = [];
  let store = '', total: number | undefined, tax: number | undefined, subtotal: number | undefined, date = '';
  String(text || '').split(/\r?\n/).forEach(line => {
    const s = line.replace(/\s+/g, ' ').trim();
    if (!s) return;
    const dm = s.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/) || s.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/);
    if (dm && !date) {
      date = dm[1].length === 4
        ? `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}`
        : `${dm[3]}-${dm[1].padStart(2, '0')}-${dm[2].padStart(2, '0')}`;
      return;
    }
    const m = s.match(/^(.*?)\s+(-?\$?\d+\.\d{2})\s*[A-Z]?$/);
    if (!m) { if (!store && /^[A-Za-z][A-Za-z&' .-]{2,40}$/.test(s) && !SKIP_RE.test(s)) store = s; return; }
    const label = m[1].trim();
    const amt = parseFloat(m[2].replace('$', ''));
    if (/^subtotal$/i.test(label)) { subtotal = amt; return; }
    if (/^(?:tax|sales tax)$/i.test(label)) { tax = amt; return; }
    if (/^(?:total|balance due|amount due)$/i.test(label)) { total = amt; return; }
    if (SKIP_RE.test(label) && !DISCOUNT_RE.test(label)) return;
    const qm = label.match(/^(\d+(?:\.\d+)?)\s*@\s*\$?(\d+\.\d{2})\s+(.+)$/) || label.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*@\s*\$?(\d+\.\d{2})$/);
    if (qm) {
      const qtyFirst = /^\d/.test(label);
      rawLines.push({ description: qtyFirst ? qm[3] : qm[1], qty: parseFloat(qtyFirst ? qm[1] : qm[2]), paidPrice: amt });
      return;
    }
    rawLines.push({ description: label, qty: 1, paidPrice: amt });
  });
  return normalizeReceipt({ store, date, subtotal, tax, total, lines: rawLines });
}

/** Attach grocery/pantry matches; matched lines adopt the household name. */
export function matchReceipt(receipt: Receipt, candidates: string[]): Receipt {
  const uniq = Array.from(new Set(candidates.map(c => String(c || '').trim()).filter(Boolean)));
  return {
    ...receipt,
    lines: receipt.lines.map(l => {
      const hit = bestMatch(l.name, uniq) || bestMatch(l.description, uniq);
      return hit ? { ...l, matchedName: hit.name, name: hit.name } : l;
    }),
  };
}

export const priceKey = (store: string, name: string) =>
  normName(store) + '|' + nameTokens(name).join(' ');

/** Confirmed lines -> household price records (regular price kept apart
    so a sale week doesn't teach Piper the wrong normal price). */
export function householdPrices(receipt: Receipt, now = Date.now()): Record<string, HouseholdPrice> {
  const out: Record<string, HouseholdPrice> = {};
  receipt.lines.filter(l => l.include && l.name.trim() && l.unitPrice > 0).forEach(l => {
    out[priceKey(receipt.store, l.name)] = {
      name: l.name.trim(),
      store: receipt.store,
      unitPrice: l.unitPrice,
      regularPrice: l.onSale && l.regularPrice ? Math.round((l.regularPrice / (l.qty || 1)) * 100) / 100 : undefined,
      onSale: l.onSale || undefined,
      qty: l.qty,
      updatedAt: now,
      source: 'receipt',
    };
  });
  return out;
}

/** Anonymized community observations: normalized item/store/ZIP3 only.
    No date finer than month, no totals, no payment or identity fields. */
const STORE_BRANDS = ['hill country fare', 'great value', 'market pantry', 'good gather', 'kirkland signature', 'kirkland', 'members mark', 'member mark', 'favorite day', 'signature select', 'first street', 'bowl basket', 'food club', 'essential everyday', 'happy farms', 'specially selected', 'burmans', 'millville', 'friendly farms', 'clancy', 'bakers corner', 'reggano', 'priano', 'simply nature', 'livegfree', 'earth grown', 'tyson', 'perdue', 'oscar mayer', 'kraft', 'heinz', 'hellmann', 'nestle', 'general mills', 'kellogg', 'post', 'quaker', 'nabisco', 'pepperidge farm', 'sara lee', 'nature own', 'wonder', 'land o lakes', 'tillamook', 'sargento', 'chobani', 'fage', 'oikos', 'silk', 'fairlife', 'horizon organic', 'organic valley', 'eggland best', 'vital farms', 'happy egg', 'pete gerry'];
const PACK_TOKENS = new Set(['ct', 'count', 'pk', 'pack', 'oz', 'lb', 'gal', 'gallon', 'qt', 'pt', 'ml', 'dozen', 'dz', 'fl']);

/** Generic item name for community sharing: matched/edited name with
    store-brand, brand and pack-size tokens stripped. A user's usual
    (brand preference) is private and never reaches this shape. */
export function genericCommunityName(line: ReceiptLine): string {
  let tokens = nameTokens(line.matchedName || line.name);
  const joined = ' ' + tokens.join(' ') + ' ';
  for (const brand of STORE_BRANDS) {
    if (joined.includes(' ' + brand + ' ')) {
      const drop = new Set(brand.split(' '));
      tokens = tokens.filter(t => !drop.has(t));
    }
  }
  tokens = tokens.filter(t => !PACK_TOKENS.has(t));
  return tokens.join(' ');
}

export function communityObservations(receipt: Receipt, zip: string, categoryFor: (name: string) => { category: string; aisle: string }) {
  const zip3 = String(zip || '').replace(/\D/g, '').slice(0, 3);
  return receipt.lines.filter(l => l.include && l.name.trim() && l.unitPrice > 0).map(l => {
    const c = categoryFor(l.name);
    return {
      itemName: genericCommunityName(l),
      store: receipt.store.slice(0, 80),
      zip: zip3,
      category: c.category,
      aisle: c.aisle,
      price: l.unitPrice,
      qty: l.qty,
      onSale: l.onSale,
      regularPrice: l.onSale && l.regularPrice ? Math.round((l.regularPrice / (l.qty || 1)) * 100) / 100 : undefined,
      source: 'receipt' as const,
    };
  }).filter(o => o.itemName && o.store);
}

/** Actual-total calibration: bounded, weighted toward recent trips. */
export function calibrate(prev: StoreCalibration | undefined, estimate: number, actual: number, now = Date.now()): StoreCalibration | null {
  if (!(estimate > 5) || !(actual > 5)) return prev || null;
  const ratio = Math.max(0.7, Math.min(1.4, actual / estimate));
  const trips = (prev?.trips || 0) + 1;
  const factor = prev ? Math.round((prev.factor * 0.6 + ratio * 0.4) * 1000) / 1000 : Math.round(ratio * 1000) / 1000;
  return { factor, trips, lastActual: actual, lastEstimate: Math.round(estimate * 100) / 100, updatedAt: now };
}

/** Honest estimate display: rounded range, never cents-level false precision. */
export function estimateRange(total: number, calibrated = false): { low: number; high: number; label: string } {
  const spread = calibrated ? 0.08 : 0.12;
  const low = Math.max(1, Math.round(total * (1 - spread)));
  const high = Math.max(low + 1, Math.round(total * (1 + spread)));
  return { low, high, label: `about $${low}–$${high}` };
}
