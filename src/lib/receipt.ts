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
  matchedName?: string;     // grocery/pantry candidate it matched (confident only)
  brandLabel?: string;      // private brand/product, e.g. "Cafe Ole HEB Hub City Blend"
  matchScore?: number;      // 0..1 confidence of the candidate match
  matchSource?: 'learned' | 'candidate' | 'generic' | 'picked';
  suggestions?: string[];   // plausible candidates when confidence is low
  needsReview?: boolean;    // show "What is this?" — never silently mismatch
  picked?: boolean;         // user corrected/confirmed this line (learn it)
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
  blnd: 'blend', cf: 'coffee', trky: 'turkey', prk: 'pork', saus: 'sausage',
  mozz: 'mozzarella', parm: 'parmesan', ched: 'cheddar', yog: 'yogurt',
  crm: 'cream', choc: 'chocolate', van: 'vanilla', strw: 'strawberry',
  pnut: 'peanut', butr: 'butter', bttr: 'butter', sug: 'sugar', flr: 'flour',
  tort: 'tortilla', torts: 'tortillas', chp: 'chips', crkr: 'cracker',
  cndy: 'candy', ck: 'cake', ckie: 'cookie', brd: 'bread', rl: 'roll',
  jce: 'juice', sda: 'soda', wtr: 'water', spkl: 'sparkling', grn: 'green',
  ylw: 'yellow', orgnc: 'organic', nat: 'natural', orig: 'original',
  swt: 'sweet', hny: 'honey', cinn: 'cinnamon', grlc: 'garlic', onon: 'onion',
  pep: 'pepper', pepp: 'pepper', mush: 'mushroom', spin: 'spinach',
  broc: 'broccoli', cauli: 'cauliflower', carr: 'carrot', cel: 'celery',
  let: 'lettuce', cuc: 'cucumber', avo: 'avocado', lem: 'lemon',
  appl: 'apple', ban: 'banana', grp: 'grape', berr: 'berry',
  slmn: 'salmon', shrmp: 'shrimp', tuna: 'tuna', til: 'tilapia',
  stek: 'steak', rst: 'roast', thgh: 'thigh', wng: 'wing', drmk: 'drumstick',
  hmbgr: 'hamburger', hotdg: 'hot dog', dl: 'deli', rstb: 'roast beef',
};

export function expandAbbrev(s: string): string {
  return normName(s).split(' ').map(w => ABBREV[w] || w).join(' ');
}


/* --- Brand vs generic (Dec 30, Brandon's receipt test) -------------------
   "HCF CAFE OLE HUB CITY BLND" is coffee to shop for, and
   "Cafe Ole HEB Hub City Blend" is the usual he buys. Keep both:
   generic drives matching/prices/community, brandLabel is private. */
export type LearnedAlias = { generic: string; brandLabel?: string; updatedAt: number };
export type LearnedAliases = Record<string, LearnedAlias>;

const titleish = (s: string) =>
  s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase())
    .replace(/(\d+)\s*(ct|oz|lb|gal|qt|pt|ml|pk)\b/gi, (_, n, u) => `${n} ${u.toLowerCase()}`)
    .replace(/\bHeb\b/g, 'HEB').replace(/\bH-e-b\b/gi, 'H-E-B');

/** Store brands / product lines: phrase as printed -> display brand.
    H-E-B first (Brandon's store): HCF, HEB, Cafe Ole (their coffee line). */
const BRAND_PHRASES: [string, string][] = [
  ['cafe ole', 'Cafe Ole HEB'], ['hill country fare', 'Hill Country Fare'],
  ['hcf', 'Hill Country Fare'], ['heb', 'H-E-B'], ['h e b', 'H-E-B'],
  ['great value', 'Great Value'], ['market pantry', 'Market Pantry'],
  ['good gather', 'Good & Gather'], ['good & gather', 'Good & Gather'],
  ['favorite day', 'Favorite Day'], ['kirkland signature', 'Kirkland Signature'],
  ['kirkland', 'Kirkland'], ['members mark', "Member's Mark"], ['member mark', "Member's Mark"],
  ['simply nature', 'Simply Nature'], ['specially selected', 'Specially Selected'],
  ['happy farms', 'Happy Farms'], ['signature select', 'Signature Select'],
  ['first street', 'First Street'], ['food club', 'Food Club'],
  ['essential everyday', 'Essential Everyday'], ['bowl basket', 'Bowl & Basket'],
  ['trader joes', "Trader Joe's"], ['whole foods', 'Whole Foods'],
  ['365', '365'], ['equate', 'Equate'], ['up up', 'Up & Up'],
];

/** Product lines / shorthand whose generic food is not in the words. */
const GENERIC_HINTS: [RegExp, string][] = [
  [/\bcafe ole\b/, 'coffee'],
  [/\bcold brew\b/, 'coffee'],
  [/\bespresso\b/, 'coffee'],
  [/\bk cup/, 'coffee'],
];

const PACK_STRIP = /\b\d+(?:\.\d+)?\s*(?:ct|count|pk|pack|oz|lb|lbs|gal|gallon|qt|pt|fl oz|ml|l|dozen|dz)\b/gi;

/** Split a receipt line into generic (shop/match/price) + brandLabel
    (private usual). Worker v25 sends both; this also derives them from
    a v24 line (no brandLabel field) so old servers degrade gracefully. */
export function splitBrandGeneric(description: string, name: string, brandLabel?: string): { generic: string; brandLabel?: string } {
  const desc = String(description || '').replace(/\s+/g, ' ').trim();
  const rawName = String(name || '').replace(/\s+/g, ' ').trim();
  const workerBrand = String(brandLabel || '').replace(/\s+/g, ' ').trim().slice(0, 70);
  const hay = ' ' + normName(expandAbbrev(desc) + ' ' + rawName) + ' ';
  let brandDisplay = '';
  let rest = ' ' + expandAbbrev(desc || rawName) + ' ';
  for (const [phrase, display] of BRAND_PHRASES) {
    if (hay.includes(' ' + phrase + ' ')) {
      if (!brandDisplay) brandDisplay = display;
      rest = rest.replace(new RegExp(' ' + phrase.replace(/ /g, '\\s+') + ' ', 'g'), ' ');
    }
  }
  // Generic: worker name when it is not just the printed text, else the
  // description with brand + pack stripped, else a product-line hint.
  let generic = '';
  const nameIsPrinted = normName(rawName) === normName(desc) || normName(rawName) === normName(expandAbbrev(desc));
  if (rawName && !nameIsPrinted) generic = expandAbbrev(rawName);
  if (!generic || BRAND_PHRASES.some(([ph]) => (' ' + normName(generic) + ' ').includes(' ' + ph + ' '))) {
    const stripped = rest.replace(PACK_STRIP, ' ').replace(/\s+/g, ' ').trim();
    const hint = GENERIC_HINTS.find(([re]) => re.test(hay));
    // Flavor/blend words alone ("hub city blend") are not a food.
    const flavorOnly = /^(?:\w+ )*(?:blend|roast|flavor|style|mix)$/.test(stripped) || !stripped;
    generic = hint && (flavorOnly || !stripped) ? hint[1] : (stripped || generic || expandAbbrev(rawName || desc));
    if (hint && flavorOnly) generic = hint[1];
  }
  generic = generic.replace(PACK_STRIP, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || expandAbbrev(desc);
  // Brand label: worker's, else rebuild from printed text with the brand
  // display swapped in ("HCF CAFE OLE HUB CITY BLND" ->
  // "Cafe Ole HEB Hub City Blend").
  let label = workerBrand;
  if (!label && brandDisplay) {
    let rebuilt = ' ' + expandAbbrev(desc) + ' ';
    for (const [phrase] of BRAND_PHRASES) {
      rebuilt = rebuilt.replace(new RegExp(' ' + phrase.replace(/ /g, '\\s+') + ' ', 'g'), ' ');
    }
    rebuilt = rebuilt.replace(/\s+/g, ' ').trim();
    label = titleish((brandDisplay + ' ' + rebuilt).trim());
  }
  if (label && normName(label) === normName(generic)) label = '';
  return { generic, brandLabel: label || undefined };
}

/** Foods Piper recognizes — a generic with none of these and no candidate
    match is uncertain and gets the "What is this?" picker. */
const KNOWN_FOODS = new Set(('coffee tea milk eggs egg cheese butter bacon sausage ham chicken beef pork turkey salmon shrimp tuna fish bread tortilla rice pasta noodle flour sugar salt pepper oil vinegar sauce soup cereal oats oatmeal yogurt cream half onion garlic potato tomato avocado apple banana lemon lime orange berry grape melon peach pear carrot celery cucumber lettuce spinach kale broccoli cauliflower mushroom corn peas bean beans lentil peanut almond walnut honey jam jelly chocolate vanilla cinnamon chips crackers cookie cake pie pizza burger hotdog deli cheese milk juice soda water sparkling wine beer nuts popcorn granola bar bars protein shake powder frozen pizza ice cream popsicle fruit vegetable salad dressing ketchup mustard mayo mayonnaise salsa dip hummus guacamole queso spinach artichoke').split(' '));

export const genericLooksKnown = (generic: string): boolean =>
  nameTokens(generic).some(w => KNOWN_FOODS.has(w));

/** Learning key: the raw printed text, normalized so spacing/case and
    abbreviation variants of the same line hit the same memory. */
export const aliasKey = (description: string): string =>
  expandAbbrev(description).replace(PACK_STRIP, ' ').replace(/\s+/g, ' ').trim();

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
    const split = splitBrandGeneric(desc, String(l.generic ?? l.genericName ?? l.name ?? ''), l.brandLabel ?? l.brand);
    lines.push({
      id: idFor(i),
      description: desc,
      name: split.generic,
      brandLabel: split.brandLabel,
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

/** Top candidate suggestions for the picker, best first. */
export function matchSuggestions(receiptName: string, candidates: string[], limit = 3): { name: string; score: number }[] {
  const uniq = Array.from(new Set(candidates.map(c => String(c || '').trim()).filter(Boolean)));
  return uniq
    .map(c => ({ name: c, score: Math.max(matchScore(receiptName, c)) }))
    .filter(x => x.score >= 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Attach grocery/pantry matches with confidence.
    - Learned raw->generic memory wins outright (user taught Piper).
    - Score >= 0.75: confident, adopt the household name.
    - Below that: keep the generic, flag needsReview with suggestions —
      never silently mismatch (Brandon's Dec 30 receipt test).
    - No candidate but a recognizable generic ("coffee"): fine as-is. */
export function matchReceipt(receipt: Receipt, candidates: string[], learned?: LearnedAliases): Receipt {
  const uniq = Array.from(new Set(candidates.map(c => String(c || '').trim()).filter(Boolean)));
  return {
    ...receipt,
    lines: receipt.lines.map(l => {
      const alias = learned?.[aliasKey(l.description)];
      if (alias?.generic) {
        const inList = uniq.find(c => normName(c) === normName(alias.generic));
        return {
          ...l,
          name: inList || alias.generic,
          brandLabel: l.brandLabel || alias.brandLabel,
          matchedName: inList,
          matchScore: 1,
          matchSource: 'learned' as const,
          needsReview: false,
          suggestions: undefined,
        };
      }
      const sugg = matchSuggestions(l.name, uniq);
      const top = sugg[0];
      // "chicken breast family pack" must not silently become "chicken":
      // extra food words in the generic block confident adoption.
      const DESCRIPTOR = new Set(['whole', 'sliced', 'shredded', 'family', 'pack', 'gallon', 'dozen', 'large', 'small', 'medium', 'fresh', 'frozen', 'organic', 'boneless', 'skinless', 'ground', 'unsalted', 'salted', 'raw', 'dried', 'canned', 'baby', 'mini', 'extra', 'virgin', 'low', 'fat', 'free', 'range', 'brown', 'white', 'yellow', 'red', 'green', 'sweet', 'count', 'ct', 'oz', 'lb']);
      const candTokens = new Set(top ? nameTokens(top.name) : []);
      const extraFood = nameTokens(l.name).filter(w => !candTokens.has(w) && !DESCRIPTOR.has(w));
      if (top && top.score >= 0.75 && extraFood.length === 0) {
        return { ...l, matchedName: top.name, name: top.name, matchScore: top.score, matchSource: 'candidate' as const, needsReview: false, suggestions: undefined };
      }
      const uncertain = !!top || !genericLooksKnown(l.name);
      return {
        ...l,
        matchedName: undefined,
        matchScore: top?.score,
        matchSource: 'generic' as const,
        needsReview: uncertain,
        suggestions: sugg.map(x => x.name),
      };
    }),
  };
}

/** Remember user corrections/confirmations: raw printed text -> generic.
    Only picked lines learn, so an auto-match can never cement a mistake.
    Capped at 500, oldest pruned. Syncs via prefs. */
export function learnAliases(existing: LearnedAliases | undefined, receipt: Receipt, now = Date.now()): LearnedAliases {
  const out: LearnedAliases = { ...(existing || {}) };
  let changed = false;
  for (const l of receipt.lines) {
    if (!l.include || !l.picked || !l.name.trim() || !l.description.trim()) continue;
    const key = aliasKey(l.description);
    if (!key) continue;
    out[key] = { generic: l.name.trim(), brandLabel: l.brandLabel, updatedAt: now };
    changed = true;
  }
  if (!changed) return existing || {};
  const keys = Object.keys(out);
  if (keys.length > 500) {
    keys.sort((a, b) => (out[a].updatedAt || 0) - (out[b].updatedAt || 0));
    for (const k of keys.slice(0, keys.length - 500)) delete out[k];
  }
  return out;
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
const STORE_BRANDS = ['cafe ole', 'hill country fare', 'heb', 'great value', 'market pantry', 'good gather', 'kirkland signature', 'kirkland', 'members mark', 'member mark', 'favorite day', 'signature select', 'first street', 'bowl basket', 'food club', 'essential everyday', 'happy farms', 'specially selected', 'burmans', 'millville', 'friendly farms', 'clancy', 'bakers corner', 'reggano', 'priano', 'simply nature', 'livegfree', 'earth grown', 'tyson', 'perdue', 'oscar mayer', 'kraft', 'heinz', 'hellmann', 'nestle', 'general mills', 'kellogg', 'post', 'quaker', 'nabisco', 'pepperidge farm', 'sara lee', 'nature own', 'wonder', 'land o lakes', 'tillamook', 'sargento', 'chobani', 'fage', 'oikos', 'silk', 'fairlife', 'horizon organic', 'organic valley', 'eggland best', 'vital farms', 'happy egg', 'pete gerry'];
const PACK_TOKENS = new Set(['ct', 'count', 'pk', 'pack', 'oz', 'lb', 'gal', 'gallon', 'qt', 'pt', 'ml', 'dozen', 'dz', 'fl']);

/** Generic item name for community sharing: matched/edited name with
    store-brand, brand and pack-size tokens stripped. A user's usual
    (brand preference) is private and never reaches this shape. */
export function genericCommunityName(line: ReceiptLine): string {
  let tokens = nameTokens(line.matchedName || line.name);
  if (line.brandLabel) {
    const brandTokens = new Set(nameTokens(line.brandLabel));
    const kept = tokens.filter(t => !brandTokens.has(t));
    if (kept.length) tokens = kept;
  }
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
