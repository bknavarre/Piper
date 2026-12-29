// Plain tap water from a recipe ingredient line never belongs on a grocery
// list (Brandon, 2026-12-26): "2 cups water", "warm water", "water for
// boiling", "reserved pasta water" etc. are assumed to come from the tap.
// Purchasable waters stay: coconut, sparkling, soda, tonic, mineral, rose,
// orange blossom, distilled, flavored, and explicitly bottled water.
// Manual / imported list items are NOT filtered with this — if the user
// typed "water" on their own list, they meant to buy it.

const PURCHASABLE =
  /\b(?:coconut|sparkling|soda|tonic|mineral|rose|orange\s+blossom|distilled|flavou?red|vitamin|electrolyte|alkaline|bottled|spring|seltzer)\s+water\b|\bbottles?\s+(?:of\s+)?water\b|\bcases?\s+(?:of\s+)?water\b|\bwater\s+chestnuts?\b|\bwatercress\b|\bwatermelon\b/;

// Leading quantity / unit chunks, stripped repeatedly so lines like
// "1 cup plus 2 tablespoons water" reduce to just "water".
const QTY_UNIT =
  /^(?:about\s+|approximately\s+|approx\.?\s+|around\s+|~)?(?:[\d¼½¾⅓⅔⅛⅜⅝⅞]+(?:\s*[-–/]\s*[\d¼½¾⅓⅔⅛⅜⅝⅞]+)?(?:\.\d+)?|(?:a|an|one|two|three|four|five|six)(?=\s))\s*(?:tablespoons?|teaspoons?|fluid\s+ounces?|millilit(?:er|re)s?|lit(?:er|re)s?|gallons?|quarts?|pints?|ounces?|cups?|tbsp\.?|tsp\.?|fl\.?\s*oz\.?|oz\.?|ml|qts?\.?|pts?\.?|gals?\.?|l)?\s*(?:plus\s+|and\s+|,\s*)?/;

// Words that may sit in front of plain "water" without making it a purchase.
const LEAD_WORDS = new Set([
  'cold', 'warm', 'hot', 'lukewarm', 'cool', 'chilled', 'boiling', 'boiled',
  'ice', 'ice-cold', 'tap', 'filtered', 'fresh', 'plain', 'room',
  'temperature', 'room-temperature', 'additional', 'more', 'extra', 'of',
  'reserved', 'pasta', 'cooking', 'salted', 'enough', 'the', 'some',
]);

// Trailing comma clauses that are prep notes, not other ingredients.
const TRAILING_NOTE =
  /,\s*(?:divided|plus\s+more.*|as\s+needed|if\s+needed|for\s+.*|to\s+cover.*|at\s+room\s+temperature|room\s+temperature|chilled|warm|cold|hot|optional.*|or\s+more.*|more\s+as\s+needed|as\s+necessary)$/;

export function isPlainWaterIngredient(raw: string): boolean {
  let s = String(raw ?? '')
    .toLowerCase()
    .replace(/\u00a0/g, ' ')
    .replace(/\([^)]*\)/g, ' ') // "(110°F)", "(about 2 cups)"
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[*†‡\s]+/, '')
    .replace(/[.;:]+$/, '')
    .trim();
  if (!s || !/\bwater\b/.test(s)) return false;
  if (PURCHASABLE.test(s)) return false;

  // Drop trailing prep-note clauses: "water, divided", "1 cup water, plus
  // more as needed", "water, for boiling the pasta".
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(TRAILING_NOTE, '').trim();
  }

  s = s.replace(/,/g, ' ').replace(/\s+/g, ' ').trim(); // "2 cups, water"

  // Strip leading quantities/units (possibly several: "1 cup plus 2 tbsp").
  prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(QTY_UNIT, '').trim();
  }

  // Strip allowed lead words: "warm", "ice-cold", "reserved pasta", ...
  const words = s.split(' ').filter(Boolean);
  while (words.length > 1 && LEAD_WORDS.has(words[0])) words.shift();
  s = words.join(' ');

  if (s === 'water') return true;
  // "water for boiling", "water as needed", "water to cover the chicken",
  // "water bath" / "ice water bath" (lead words already stripped).
  if (/^water\s+(?:for\s+.+|as\s+(?:needed|necessary)|to\s+cover(?:\s+.+)?|bath|if\s+needed)$/.test(s)) return true;
  return false;
}
