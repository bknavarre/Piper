// Grocery naming: how much of what, no prep descriptions (Brandon, 2026-12-29).
//
// Some recipes write the amount first and the food after a comma:
//   "3 slices, uncooked bacon, diced"  ->  "3 slices of bacon"
// The old comma handling kept only the first segment, so the list showed a
// bare "3 slices" and merging/pantry matching lost the noun entirely.
//
// rejoinCommaNoun() only fires when the first comma segment is an amount
// with NO food noun in it ("3 slices", "2 cloves", "1/2 stick", "3"). It
// then takes the food from a later segment, stripping prep words
// (diced/minced/softened/uncooked/...) while keeping shopping-relevant
// descriptors (unsalted, boneless, fresh, frozen, thick-cut, ground...).
// Normal lines ("1 onion, diced", "2 cups flour, sifted") are untouched.

// Count/container/measure units that can stand alone after a quantity.
const UNITS = new Set([
  'slice', 'slices', 'clove', 'cloves', 'can', 'cans', 'stick', 'sticks',
  'package', 'packages', 'pkg', 'pkgs', 'bunch', 'bunches', 'head', 'heads',
  'stalk', 'stalks', 'sprig', 'sprigs', 'jar', 'jars', 'bag', 'bags',
  'bottle', 'bottles', 'box', 'boxes', 'container', 'containers',
  'piece', 'pieces', 'handful', 'handfuls', 'rib', 'ribs', 'ear', 'ears',
  'cup', 'cups', 'tbsp', 'tbsps', 'tablespoon', 'tablespoons', 'tsp',
  'tsps', 'teaspoon', 'teaspoons', 'oz', 'ounce', 'ounces', 'lb', 'lbs',
  'pound', 'pounds', 'g', 'gram', 'grams', 'kg', 'ml', 'l', 'liter',
  'liters', 'litre', 'litres', 'pint', 'pints', 'quart', 'quarts',
  'gallon', 'gallons', 'pinch', 'pinches', 'dash', 'dashes', 'dozen',
]);

// Containers: the form word after them is the product ("diced tomatoes").
const CONTAINERS = new Set([
  'can', 'cans', 'jar', 'jars', 'box', 'boxes', 'bag', 'bags', 'bottle',
  'bottles', 'package', 'packages', 'pkg', 'pkgs', 'container', 'containers',
]);

// Prep/state words that describe cooking, not shopping. Stripped from the
// front (and tail) of the recovered noun phrase.
const PREP = new Set([
  'diced', 'chopped', 'minced', 'sliced', 'shredded', 'grated', 'crushed',
  'cubed', 'peeled', 'trimmed', 'halved', 'quartered', 'melted',
  'softened', 'beaten', 'thawed', 'drained', 'rinsed', 'uncooked',
  'cooked', 'finely', 'roughly', 'coarsely', 'thinly', 'thickly',
  'lightly', 'freshly', 'julienned', 'torn', 'snipped', 'zested',
  'juiced', 'mashed', 'crumbled', 'pitted', 'deveined', 'stemmed',
  'seeded', 'cored', 'sifted', 'packed', 'divided', 'optional',
  'separated', 'scrubbed', 'washed', 'cleaned', 'prepared', 'prepped',
  'warmed', 'chilled', 'cooled', 'room-temperature',
]);

// Words that may trail the amount segment without being the food
// ("3 slices thick-cut, bacon" keeps thick-cut with the noun).
const SIZE = new Set(['small', 'medium', 'large', 'extra-large', 'jumbo']);

const QTY =
  /^(?:about\s+|approximately\s+|approx\.?\s+|around\s+|~)?(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?(?:\s?[¼½¾⅓⅔⅛⅜⅝⅞])?|[¼½¾⅓⅔⅛⅜⅝⅞])(?:\s*(?:-|–|to)\s*(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞]))?\s*/i;

function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

// Clean a candidate noun segment: drop prep lead/tail words and trailing
// notes, keep the food. Returns '' when the segment is prep-only.
function cleanNoun(seg: string, keepForm: boolean): string {
  let t = seg
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(?:to taste|as needed|divided|optional|plus more.*|or more.*|for (?:serving|garnish|frying|topping).*)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-–—:;.]+|[-–—:;.]+$/g, '')
    .trim();
  if (!t) return '';
  const words = t.split(' ');
  // Lead prep: "uncooked bacon", "diced onion" (but keep "diced tomatoes"
  // after a container, where the form is the product).
  while (words.length > 1 && PREP.has(words[0].toLowerCase())) {
    if (keepForm && !['uncooked', 'cooked', 'finely', 'roughly', 'coarsely', 'thinly', 'thickly', 'lightly', 'freshly'].includes(words[0].toLowerCase())) break;
    words.shift();
  }
  // Tail prep: "bacon diced", "butter softened", "garlic minced".
  while (words.length > 1 && PREP.has(words[words.length - 1].toLowerCase())) {
    words.pop();
  }
  t = words.join(' ').trim();
  if (!t || PREP.has(t.toLowerCase())) return '';
  // A segment that is only a quantity/unit is not a noun.
  if (/^[\d¼½¾⅓⅔⅛⅜⅝⅞\s/.-]+$/.test(t)) return '';
  return t;
}

export function rejoinCommaNoun(raw: string): string {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s.includes(',')) return s;
  const parts = splitTop(s);
  if (parts.length < 2) return s;
  const first = parts[0];

  // Inverted form: "bacon, 3 slices, diced" / "garlic, 3 cloves, minced".
  const inv = parts[1].match(QTY);
  if (!QTY.test(first) && inv) {
    const restInv = parts[1].slice(inv[0].length).trim().toLowerCase();
    const unitWord = (restInv.match(/^[a-z]+/) || [''])[0];
    if (UNITS.has(unitWord) && restInv.replace(/^[a-z]+\.?\s*(?:of\s+)?/i, '').trim() === '') {
      const noun = cleanNoun(first, CONTAINERS.has(unitWord));
      if (noun) return `${parts[1].replace(/\s+of$/i, '')} of ${noun}`;
    }
    return s;
  }

  const m = first.match(QTY);
  if (!m) return s;
  let rest = first.slice(m[0].length).trim();
  // Package size right after the amount: "1 (15 oz) can, black beans".
  const size = rest.match(/^\(\s*[\d./\s-]+\s*-?\s*(?:fl\.?\s*oz|oz|ounces?|lbs?|pounds?|g|grams?|ml|l|liters?)\.?\s*\)\s*/i);
  let sizePart = '';
  if (size) {
    sizePart = ' ' + size[0].trim();
    rest = rest.slice(size[0].length).trim();
  }
  const words = rest.split(' ').filter(Boolean);
  let unit = '';
  const carried: string[] = []; // descriptors that belong with the noun
  for (const w of words) {
    const lw = w.toLowerCase().replace(/\.$/, '');
    if (!unit && UNITS.has(lw)) unit = lw;
    else if (lw === 'of') continue;
    else if (SIZE.has(lw) || /^(?:thick|thin|center|extra)-cut$/i.test(lw)) carried.push(w);
    else return s; // first segment already has a food noun: leave it alone
  }

  // Find the food in a later segment, skipping prep-only segments.
  for (const seg of parts.slice(1)) {
    const noun = cleanNoun(seg, CONTAINERS.has(unit));
    if (!noun) continue;
    // Don't steal a second ingredient/seasoning clause ("1 cup, plus ...").
    if (/^(?:plus|and|or|more)\b/i.test(noun)) return s;
    const qtyPart = first.slice(0, m[0].length).trim();
    const amount = unit
      ? `${qtyPart}${sizePart} ${unit} of`
      : qtyPart;
    const full = [...carried, noun].join(' ');
    return `${amount} ${full}`.replace(/\s+/g, ' ').trim();
  }
  return s;
}
