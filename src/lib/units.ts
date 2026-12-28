// Measurement display conversion (Brandon, 2026-12-28): Piper expands to
// UK/NZ/IE alongside US/AU/CA, so recipes can display in US (cups & ounces)
// or Metric (grams & millilitres). DISPLAY ONLY: saved recipe text is never
// rewritten — conversion happens at render time, so switching back is exact
// and recipe safety (no lost/altered recipes) is untouched.
//
// Standard cooking conversions, sensibly rounded:
//   1 tsp = 5 ml · 1 tbsp = 15 ml · 1 cup = 240 ml · 1 fl oz = 30 ml
//   1 oz = 28 g -> shown as 30 g · 1 lb = 450 g · 1 stick butter = 115 g
//   350°F = 180°C · 9-inch pan = 23 cm
// No quantity+unit, no conversion: pinch, dash, can, package, clove, slice,
// stick of celery, minutes and servings all pass through unchanged.

export type UnitSystem = 'us' | 'metric';

/** Guess from locale: en-US (and LR/MM) -> US; GB/AU/NZ/IE/CA and everywhere
 *  else -> metric. A bare language with no region defaults to US, matching
 *  Piper's existing user base. */
export function defaultUnitSystem(locale?: string | null): UnitSystem {
  let loc = locale;
  if (loc === undefined) {
    try { loc = typeof navigator !== 'undefined' ? navigator.language : null; } catch { loc = null; }
  }
  if (!loc) return 'us';
  const region = (String(loc).match(/[-_]([A-Za-z]{2})\b/) || [])[1];
  if (!region) return 'us';
  return ['US', 'LR', 'MM'].includes(region.toUpperCase()) ? 'us' : 'metric';
}

/** The user's saved choice always wins over the locale guess. */
export function resolveUnitSystem(pref?: string | null, locale?: string | null): UnitSystem {
  return pref === 'us' || pref === 'metric' ? pref : defaultUnitSystem(locale);
}

const UNI_FRAC: Record<string, number> = { '¼': 1 / 4, '½': 1 / 2, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const FRAC_CHARS: [number, string][] = [[7 / 8, '⅞'], [3 / 4, '¾'], [2 / 3, '⅔'], [5 / 8, '⅝'], [1 / 2, '½'], [3 / 8, '⅜'], [1 / 3, '⅓'], [1 / 4, '¼'], [1 / 8, '⅛']];

function parseQty(t: string): number {
  t = t.trim();
  let m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return +m[1] + +m[2] / +m[3];
  m = t.match(/^(\d+)\/(\d+)$/);
  if (m) return +m[1] / +m[2];
  m = t.match(/^(\d+(?:\.\d+)?)\s?([¼½¾⅓⅔⅛⅜⅝⅞])$/);
  if (m) return +m[1] + UNI_FRAC[m[2]];
  if (UNI_FRAC[t] !== undefined) return UNI_FRAC[t];
  return parseFloat(t);
}

/** US-side quantities keep kitchen fractions: 1½, ⅓, 2¼ — never 1.5 cups. */
function formatFraction(n: number, chars: [number, string][] = FRAC_CHARS): string {
  if (!isFinite(n) || n <= 0) return '0';
  let whole = Math.floor(n + 1e-9);
  const rem = n - whole;
  let best = '', bestErr = Infinity;
  for (const [v, ch] of chars) {
    const err = Math.abs(rem - v);
    if (err < bestErr) { bestErr = err; best = ch; }
  }
  if (rem < 1 / 16 || bestErr >= rem) best = '';
  else if (rem > 15 / 16) { whole += 1; best = ''; }
  if (!best) return String(whole);
  return whole > 0 ? `${whole}${best}` : best;
}

const trimNum = (n: number) => String(Math.round(n * 100) / 100);
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

type Kind = 'tsp' | 'tbsp' | 'cup' | 'floz' | 'pint' | 'quart' | 'gallon' | 'oz' | 'lb' | 'g' | 'kg' | 'ml' | 'l' | 'inch' | 'cm';
const KIND_SYSTEM: Record<Kind, UnitSystem> = {
  tsp: 'us', tbsp: 'us', cup: 'us', floz: 'us', pint: 'us', quart: 'us', gallon: 'us',
  oz: 'us', lb: 'us', inch: 'us', g: 'metric', kg: 'metric', ml: 'metric', l: 'metric', cm: 'metric',
};
const KIND_DIM: Record<Kind, string> = {
  tsp: 'vol', tbsp: 'vol', cup: 'vol', floz: 'vol', pint: 'vol', quart: 'vol', gallon: 'vol', ml: 'vol', l: 'vol',
  oz: 'wt', lb: 'wt', g: 'wt', kg: 'wt', inch: 'len', cm: 'len',
};
const TO_ML: Partial<Record<Kind, number>> = { tsp: 5, tbsp: 15, cup: 240, floz: 30, pint: 475, quart: 950, gallon: 3800, ml: 1, l: 1000 };
const TO_G: Partial<Record<Kind, number>> = { oz: 28.3495, lb: 453.592, g: 1, kg: 1000 };

function unitKind(raw: string): Kind | null {
  const u = raw.toLowerCase().replace(/\.$/, '').replace(/\s+/g, ' ');
  if (/^(fl\.? ?oz|fluid ounces?)$/.test(u)) return 'floz';
  if (/^(tablespoons?|tbsp|tbs)$/.test(u)) return 'tbsp';
  if (/^(teaspoons?|tsp)$/.test(u)) return 'tsp';
  if (/^cups?$/.test(u)) return 'cup';
  if (/^pints?$/.test(u)) return 'pint';
  if (/^quarts?$/.test(u)) return 'quart';
  if (/^gallons?$/.test(u)) return 'gallon';
  if (/^(ounces?|oz)$/.test(u)) return 'oz';
  if (/^(pounds?|lbs?)$/.test(u)) return 'lb';
  if (/^(kilograms?|kg)$/.test(u)) return 'kg';
  if (/^(grams?|g)$/.test(u)) return 'g';
  if (/^(millilitres?|milliliters?|ml)$/.test(u)) return 'ml';
  if (/^(litres?|liters?|l)$/.test(u)) return 'l';
  if (/^(inches|inch|in)$/.test(u)) return 'inch';
  if (/^(centimetres?|centimeters?|cm)$/.test(u)) return 'cm';
  return null;
}

function formatMl(ml: number): string {
  if (ml >= 995) return `${trimNum(roundTo(ml / 1000, 0.1))} l`;
  const v = ml < 20 ? roundTo(ml, 0.25) : roundTo(ml, 5);
  return `${trimNum(v)} ml`;
}
function formatG(g: number): string {
  if (g >= 995) return `${trimNum(roundTo(g / 1000, 0.1))} kg`;
  const v = g < 20 ? Math.round(g) : g < 200 ? roundTo(g, 5) : roundTo(g, 10);
  return `${trimNum(v)} g`;
}

/** Convert one quantity (or a range sharing one unit) to the target system.
 *  Returns null when the unit already belongs to the target system. */
function convertQty(values: number[], kind: Kind, target: UnitSystem): string | null {
  if (KIND_SYSTEM[kind] === target) return null;
  const dim = KIND_DIM[kind];
  if (target === 'metric') {
    if (dim === 'vol') return values.map(v => formatMl(v * (TO_ML[kind] as number))).join('–').replace(/ (ml|l)–/g, '–');
    if (dim === 'wt') return values.map(v => formatG(v * (TO_G[kind] as number))).join('–').replace(/ (g|kg)–/g, '–');
    return values.map(v => trimNum(roundTo(v * 2.54, 0.5))).join('–') + ' cm';
  }
  // Metric -> US: pick one shared unit for the whole range.
  if (dim === 'vol') {
    const mls = values.map(v => v * (TO_ML[kind] as number));
    const max = Math.max(...mls);
    if (max < 15) return mls.map(v => formatFraction(Math.max(0.25, roundTo(v / 5, 0.25)))).join('–') + ' tsp';
    if (max < 60) return mls.map(v => formatFraction(v / 15)).join('–') + ' tbsp';
    const cups = mls.map(v => v / 240);
    const CUP_FRACS = FRAC_CHARS.filter(([v]) => v !== 1 / 8 && v !== 3 / 8 && v !== 5 / 8 && v !== 7 / 8);
    const cupOk = cups.every(c => Math.abs(c - parseQty(formatFraction(c, CUP_FRACS))) / c <= 0.05);
    if (cupOk) return cups.map(c => formatFraction(c, CUP_FRACS)).join('–') + (parseQty(formatFraction(Math.max(...cups), CUP_FRACS)) > 1.01 ? ' cups' : ' cup');
    return mls.map(v => formatFraction(roundTo(v / 29.5735, 0.5))).join('–') + ' fl oz';
  }
  if (dim === 'wt') {
    const gs = values.map(v => v * (TO_G[kind] as number));
    if (Math.max(...gs) < 450) return gs.map(v => formatFraction(Math.max(0.5, roundTo(v / 28.3495, 0.5)))).join('–') + ' oz';
    return gs.map(v => trimNum(roundTo(v / 453.592, 0.1))).join('–') + ' lb';
  }
  return values.map(v => formatFraction(roundTo(v / 2.54, v >= 15 ? 1 : 0.25))).join('–') + (Math.max(...values) / 2.54 > 1.01 ? ' inches' : ' inch');
}

const QTY = '(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?(?:\\s?[¼½¾⅓⅔⅛⅜⅝⅞])?|\\.\\d+|[¼½¾⅓⅔⅛⅜⅝⅞])';
const UNIT = '(?:fl\\.?\\s*oz\\.?|fluid\\s+ounces?|tablespoons?|tbsp\\.?|tbs\\.?|teaspoons?|tsp\\.?|cups?|pints?|quarts?|gallons?|ounces?|oz\\.?|pounds?|lbs?\\.?|kilograms?|kg|grams?|g|millilitres?|milliliters?|ml|litres?|liters?|l|inches|inch|in\\.|centimetres?|centimeters?|cm)';
const MEASURE_RE = new RegExp(`(${QTY})(?:\\s*(?:-|–|—|to)\\s*(${QTY}))?\\s*-?\\s*(${UNIT})(?![A-Za-z])`, 'gi');
const TEMP_RE = new RegExp(`(${QTY})(?:\\s*(?:-|–|—|to)\\s*(${QTY}))?\\s*(?:°\\s*|degrees?\\s+)([FC])\\b`, 'gi');
const DIM_RE = new RegExp(`(${QTY})\\s*[x×]\\s*(${QTY})\\s*-?\\s*(inches|inch|in\\.|centimetres?|centimeters?|cm)(?![A-Za-z])`, 'gi');
// "2 cups (500 ml)" / "8 oz (225 g)": an equivalent already in parentheses.
const PAREN_RE = new RegExp(`(${QTY})\\s*-?\\s*(${UNIT})(?![A-Za-z])\\s*\\(\\s*(${QTY})\\s*-?\\s*(${UNIT})(?![A-Za-z])\\s*\\)`, 'gi');
// A stick of butter is a US package size, not a unit: 1 stick = 115 g.
// (A stick of celery is left alone.)
const BUTTER_RE = new RegExp(`(${QTY})\\s+sticks?\\s+(?:\\(\\s*${QTY}\\s*-?\\s*(?:tablespoons?|tbsp\\.?)\\s*\\)\\s*)?(?:of\\s+)?((?:unsalted\\s+|salted\\s+)?butter)\\b`, 'gi');

function baseValue(v: number, kind: Kind): number {
  const dim = KIND_DIM[kind];
  if (dim === 'vol') return v * (TO_ML[kind] as number);
  if (dim === 'wt') return v * (TO_G[kind] as number);
  return kind === 'inch' ? v * 2.54 : v;
}

/** Convert every measurement in a line of recipe/grocery/step text to the
 *  chosen system. Text without measurements is returned unchanged, and the
 *  input string itself is never mutated (strings are immutable; callers keep
 *  the saved original). */
export function convertMeasurements(text: string, target: UnitSystem): string {
  if (!text) return text;
  let out = String(text);

  // Pan dimensions first: 9x13-inch -> 23x33 cm (not 9x33).
  out = out.replace(DIM_RE, (whole, a, b, unit) => {
    const kind = unitKind(unit);
    if (!kind || KIND_SYSTEM[kind] === target) return whole;
    const conv = convertQty([parseQty(a)], kind, target);
    const convB = convertQty([parseQty(b)], kind, target);
    if (!conv || !convB) return whole;
    const numA = conv.replace(/\s*(cm|inches|inch)$/, '');
    return `${numA}x${convB}`;
  });

  // Temperatures: oven temps round to chart values (350°F = 180°C),
  // food/water temps round to the degree (165°F = 74°C).
  out = out.replace(TEMP_RE, (whole, a, b, scale) => {
    const from = String(scale).toUpperCase();
    if ((target === 'metric' && from === 'C') || (target === 'us' && from === 'F')) return whole;
    const conv = (raw: string) => {
      const v = parseQty(raw);
      if (!isFinite(v)) return raw;
      if (target === 'metric') {
        // Oven chart values (350°F is written 180°C, not 175°C).
        const OVEN: [number, number][] = [[250, 120], [275, 140], [300, 150], [325, 165], [350, 180], [375, 190], [400, 200], [425, 220], [450, 230], [475, 240], [500, 260]];
        const hit = OVEN.find(([f]) => Math.abs(f - v) <= 12);
        if (hit) return String(hit[1]);
        const c = (v - 32) * 5 / 9;
        return String(v >= 250 ? roundTo(c, 5) : Math.round(c));
      }
      const f = v * 9 / 5 + 32;
      return String(v >= 150 ? roundTo(f, 25) : v >= 120 ? roundTo(f, 5) : Math.round(f));
    };
    return b ? `${conv(a)}–${conv(b)}°${target === 'metric' ? 'C' : 'F'}` : `${conv(a)}°${target === 'metric' ? 'C' : 'F'}`;
  });
  // UK gas mark -> °F for US cooks; metric cooks keep gas mark as written.
  if (target === 'us') {
    const GAS: Record<string, number> = { '1': 275, '2': 300, '3': 325, '4': 350, '5': 375, '6': 400, '7': 425, '8': 450, '9': 475 };
    out = out.replace(/\bgas\s+mark\s+([1-9])\b/gi, (whole, n) => GAS[n] ? `${GAS[n]}°F` : whole);
  }

  if (target === 'metric') {
    out = out.replace(BUTTER_RE, (_whole, qty, butter) => `${formatG(parseQty(qty) * 113.4)} ${butter}`);
  }

  // Drop a parenthetical equivalent instead of converting into a duplicate:
  // "2 cups (500 ml)" in metric is "500 ml", in US it stays "2 cups".
  out = out.replace(PAREN_RE, (whole, qa, ua, qb, ub) => {
    const ka = unitKind(ua), kb = unitKind(ub);
    if (!ka || !kb || KIND_DIM[ka] !== KIND_DIM[kb]) return whole;
    const va = baseValue(parseQty(qa), ka), vb = baseValue(parseQty(qb), kb);
    if (!isFinite(va) || !isFinite(vb) || va <= 0 || Math.abs(va - vb) / va > 0.12) return whole;
    if (KIND_SYSTEM[kb] === target) return `${qb} ${ub}`;
    if (KIND_SYSTEM[ka] === target) return `${qa} ${ua}`;
    return convertQty([parseQty(qa)], ka, target) || whole;
  });

  out = out.replace(MEASURE_RE, (whole, a, b, unit) => {
    const kind = unitKind(unit);
    if (!kind) return whole;
    const values = b ? [parseQty(a), parseQty(b)] : [parseQty(a)];
    if (values.some(v => !isFinite(v))) return whole;
    return convertQty(values, kind, target) || whole;
  });
  return out;
}
