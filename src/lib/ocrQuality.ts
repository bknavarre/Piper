// OCR quality + amount-preservation checks for photo/screenshot import.
// Brandon 2026-12-27: a cookbook photo OCR'd as "~ i 25 minutes A se: 10 mi
// (7 ¢ ref Lae... Bcc NOTION 1SSIC COOSIBERE" and organizing then produced
// ingredients with NO amounts, silently. These helpers let the importer
// (a) retry OCR with another layout mode, (b) warn plainly when the text
// looks garbled, and (c) refuse to silently save amount-less ingredients.

const FRACTION = '[¼½¾⅓⅔⅛⅜⅝⅞]';
// A quantity at (or near) the start of a line: "2 cups", "1 1/2 tsp",
// "½ onion", "1½ lb", "400g", "2-3 cloves", "one egg", "a pinch".
const AMOUNT_START = new RegExp(
  '^(?:about\\s+|approx\\.?\\s+|around\\s+|~\\s*)?' +
  '(?:\\d+(?:\\.\\d+)?(?:\\s*[-–/]\\s*\\d+(?:\\.\\d+)?)?(?:\\s*' + FRACTION + ')?' +
  '|\\d+\\s+\\d+/\\d+|\\d+/\\d+|' + FRACTION +
  '|(?:one|two|three|four|five|six|seven|eight|nine|ten|half|quarter)(?=\\s)' +
  '|a\\s+(?:pinch|dash|handful|bunch|can|package|packet|box|bag|jar|bottle)(?=\\s|$))' +
  '(?:\\s*(?:cups?|tbsp|tablespoons?|tsp|teaspoons?|oz|ounces?|lb|lbs|pounds?|g|grams?|kg|ml|liters?|litres?|quarts?|pints?|gallons?|cloves?|cans?|packages?|packets?|sticks?|slices?|pieces?|heads?|bunch(?:es)?|pinch(?:es)?|dash(?:es)?)\\b|\\s|[,.)]|$)',
  'i');

export function hasAmount(line: string): boolean {
  const s = String(line ?? '').replace(/^[\s•·▪■□☐✔✅✓\-–—*]+/u, '').trim();
  return AMOUNT_START.test(s);
}

// Lines in source text that look like quantity-bearing ingredient lines.
export function amountLines(text: string): string[] {
  return String(text ?? '').split('\n').map(l => l.trim()).filter(l => l && hasAmount(l));
}

export interface OcrAssessment {
  garbled: boolean;
  score: number; // 0..1, higher = cleaner
  reasons: string[];
}

// Heuristics tuned on the garbled sample vs normal recipe text: symbol
// soup, vowel-less/short nonsense tokens, ALL-CAPS fragments, and (when
// Tesseract reports it) low confidence.
export function assessOcr(text: string, confidence?: number): OcrAssessment {
  const t = String(text ?? '');
  const tokens = t.split(/\s+/).filter(Boolean);
  const reasons: string[] = [];
  if (tokens.length < 8) {
    return { garbled: tokens.length > 0, score: tokens.length ? 0.3 : 0, reasons: tokens.length ? ['very little text'] : [] };
  }
  const letters = (t.match(/\p{L}/gu) || []).length;
  const symbols = (t.match(/[^\p{L}\p{N}\s.,'’"()\-–—/:;°%¼½¾⅓⅔⅛⅜⅝⅞]/gu) || []).length;
  const symbolRatio = symbols / Math.max(1, letters + symbols);
  const wordTokens = tokens.filter(w => /\p{L}/u.test(w));
  const nonsense = wordTokens.filter(w => {
    const core = w.replace(/[^\p{L}]/gu, '');
    if (core.length < 3) return false;
    if (!/[aeiouyAEIOUY]/.test(core)) return true; // Bcc, 1SSIC-style
    if (/^[A-Z]{4,}$/.test(core) && !/^(TSP|TBSP|NOTES?|INGREDIENTS?|DIRECTIONS?|INSTRUCTIONS?|SERVES?|YIELD|PREP|COOK|TOTAL|OVEN|HEAT|MIX|STIR|BAKE|ADD|CUP|CUPS)$/.test(core)) return true;
    return false;
  }).length;
  const nonsenseRatio = nonsense / Math.max(1, wordTokens.length);
  const digitSoup = tokens.filter(w => /\d/.test(w) && /\p{L}/u.test(w) && !/^\d+(?:[./-]\d+)?(?:g|kg|ml|l|oz|lb|lbs|°[cf]|min|mins|hr|hrs|%)?$/i.test(w.replace(/[,.)]+$/, ''))).length;
  const digitSoupRatio = digitSoup / tokens.length;

  let score = 1;
  if (symbolRatio > 0.008) { score -= Math.min(0.4, symbolRatio * 8); reasons.push('symbol soup'); }
  if (nonsenseRatio > 0.05) { score -= Math.min(0.6, nonsenseRatio * 3.5); reasons.push('nonsense words'); }
  if (digitSoupRatio > 0.03) { score -= Math.min(0.3, digitSoupRatio * 3); reasons.push('numbers fused into words'); }
  if (typeof confidence === 'number' && confidence > 0 && confidence < 75) {
    score -= (75 - confidence) / 100;
    reasons.push('low OCR confidence');
  }
  score = Math.max(0, Math.min(1, score));
  return { garbled: score < 0.78, score, reasons };
}

// True when organized ingredients mostly lack amounts even though the
// source text had quantity lines — or when almost none have amounts at
// all (a real ingredient list nearly always carries some). "Salt to
// taste"-style lines are fine as long as they are the minority.
export function missingAmounts(ingredients: string[], sourceText: string): boolean {
  const ings = (ingredients || []).map(x => String(x).trim()).filter(Boolean);
  if (ings.length < 3) return false;
  const withAmt = ings.filter(hasAmount).length;
  const coverage = withAmt / ings.length;
  const srcAmt = amountLines(sourceText).length;
  if (srcAmt >= 3 && coverage < 0.5) return true; // amounts were there, got dropped
  if (coverage === 0) return true; // no amounts at all is never a clean organize
  return false;
}
