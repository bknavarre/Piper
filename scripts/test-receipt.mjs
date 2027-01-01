// Receipt scan pricing (Brandon, 2026-12-29): parser, sale detection,
// fuzzy matching, household prices, community anonymization, calibration.
// Run: node scripts/test-receipt.mjs
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['receipt.ts']);
const { normalizeReceipt, parseReceiptText, matchReceipt, matchScore, householdPrices,
  communityObservations, calibrate, estimateRange, priceKey, splitBrandGeneric,
  learnAliases, aliasKey, genericCommunityName } = await load('receipt.js');

// --- Sample H-E-B style text receipt --------------------------------------
const heb = parseReceiptText(`
H-E-B
12/29/2026
BNLS SKNLS CHKN BRST 12.47
WHL MLK GAL 3.98
2 @ 1.50 AVOCADO 3.00
BACON SLCD 12OZ 5.49
LOYALTY SAVINGS -1.00
EGGS DZ 4.29
SUBTOTAL 27.23
TAX 0.00
TOTAL 27.23
VISA ****1234 27.23
`);
assert.equal(heb.store, 'H-E-B');
assert.equal(heb.date, '2026-12-29');
assert.equal(heb.total, 27.23);
assert.equal(heb.lines.length, 5, 'payment line dropped');
const bacon = heb.lines.find(l => /bacon/i.test(l.name));
assert.equal(bacon.onSale, true, 'discount line marks sale');
assert.equal(bacon.regularPrice, 5.49);
assert.equal(bacon.paidPrice, 4.49);
const avo = heb.lines.find(l => /avocado/i.test(l.name));
assert.equal(avo.qty, 2);
assert.equal(avo.unitPrice, 1.5);

// --- AI JSON with explicit sale fields ------------------------------------
const ai = normalizeReceipt({
  store: 'Kroger', date: '2026-12-28', subtotal: 20, tax: 1.2, total: 21.2,
  lines: [
    { description: 'GRND BF 80/20 1LB', name: 'ground beef', qty: 2, paidPrice: 9.98, regularPrice: 13.98, onSale: true },
    { description: 'CHEDDAR CHS 8OZ', qty: 1, paidPrice: 2.49, discount: 0.5 },
    { description: 'Member savings', paidPrice: -0.3 },
    { description: 'TOTAL', paidPrice: 21.2 },
    { description: 'Card ****9999', paidPrice: 21.2 },
  ],
});
assert.equal(ai.lines.length, 2);
assert.equal(ai.lines[0].onSale, true);
assert.equal(ai.lines[0].unitPrice, 4.99);
assert.equal(ai.lines[1].paidPrice, 1.69, 'discount field + following discount line both fold in');
assert.equal(ai.lines[1].regularPrice, 2.49);

// --- Matching to grocery/pantry names -------------------------------------
assert.ok(matchScore('boneless skinless chicken breast', 'chicken breasts') >= 0.55);
assert.ok(matchScore('whole milk gallon', 'milk') >= 0.55);
assert.ok(matchScore('bacon sliced 12oz', 'bacon') >= 0.55);
assert.ok(matchScore('paper towels', 'chicken') < 0.55);
const matched = matchReceipt(heb, ['chicken breasts', 'milk', 'avocado', 'bacon', 'eggs', 'rice']);
assert.equal(matched.lines.filter(l => l.matchedName).length, 5);

// --- Household prices: sale regular kept apart ----------------------------
const hp = householdPrices(matched, 1000);
const bp = hp[priceKey('H-E-B', 'bacon')];
assert.equal(bp.unitPrice, 4.49);
assert.equal(bp.regularPrice, 5.49);
assert.equal(bp.onSale, true);

// --- Community observations are anonymized --------------------------------
const obs = communityObservations(matched, '75069', () => ({ category: 'Meat', aisle: 'Meat & Poultry' }));
assert.ok(obs.length >= 5);
assert.equal(obs[0].zip, '750', 'ZIP3 only');
assert.ok(!JSON.stringify(obs).match(/1234|visa|total|2026-12-29/i), 'no payment/date/total leakage');
assert.equal(obs.find(o => o.itemName === 'bacon').onSale, true);

// --- Calibration + honest range -------------------------------------------
let cal = calibrate(undefined, 100, 112, 1);
assert.equal(cal.factor, 1.12);
cal = calibrate(cal, 100, 100, 2);
assert.ok(cal.factor > 1 && cal.factor < 1.12, 'weighted toward recent');
assert.equal(calibrate(undefined, 10, 100).factor, 1.4, 'bounded');
assert.equal(estimateRange(100).label, 'about $88–$112');
assert.equal(estimateRange(100, true).label, 'about $92–$108');


// --- Silent-bounce regression (Dec 29): live Worker v23 has no receipt
// action; error must be plain, by the button, photo kept, retry offered.
import { readFileSync } from 'node:fs';
const scan = readFileSync(new URL('../src/components/ReceiptScan.tsx', import.meta.url), 'utf8');
assert.match(scan, /Worker v24/, 'names the server update needed');
assert.match(scan, /unknown action/, 'maps unknown-action to server-update message');
assert.match(scan, /Your photos are kept here/, 'photo kept on failure');
assert.match(scan, /Try again/, 'retry label after failure');
assert.ok(scan.indexOf('receipt-msg') > scan.indexOf('receipt-actions'), 'error renders below photo/actions, by the button — not off-screen at top');
assert.match(scan, /scrollIntoView/, 'error scrolls into view');
assert.doesNotMatch(scan, /if \(gate !== 'ok'\) return;/, 'AI gate never silent');

assert.match(scan, /Add another photo/, 'multi-photo add button');
assert.match(scan, /overlap each shot/, 'overlap guidance');
assert.match(scan, /1 AI read per photo/, 'per-photo charge stated plainly');
assert.match(scan, /mergeReceipts/, 'stitch+dedupe');

// --- Brandon's Dec 30 test: coffee = Cafe Ole HEB Hub City Blend ---------
// v24 shape (no brandLabel field): client derives generic + brand.
let coffee = normalizeReceipt({ store: 'H-E-B', lines: [
  { description: 'HCF CAFE OLE HUB CITY BLND', name: 'HCF CAFE OLE HUB CITY BLND', qty: 1, paidPrice: 8.98 },
]});
assert.equal(coffee.lines[0].name, 'coffee', 'generic is coffee, not the blend name');
assert.equal(coffee.lines[0].brandLabel, 'Cafe Ole HEB Hub City Blend');
// v25 shape: worker sends both, client keeps them.
coffee = normalizeReceipt({ store: 'H-E-B', lines: [
  { description: 'HCF CAFE OLE HUB CITY BLND', name: 'coffee', brandLabel: 'Cafe Ole HEB Hub City Blend', qty: 1, paidPrice: 8.98 },
]});
assert.equal(coffee.lines[0].name, 'coffee');
assert.equal(coffee.lines[0].brandLabel, 'Cafe Ole HEB Hub City Blend');
// Confident candidate match adopts household name, brand kept private.
let cm = matchReceipt(coffee, ['coffee', 'milk', 'eggs']);
assert.equal(cm.lines[0].matchedName, 'coffee');
assert.equal(cm.lines[0].needsReview, false);
assert.equal(cm.lines[0].brandLabel, 'Cafe Ole HEB Hub City Blend');
// No candidate: recognizable generic stands alone, no picker nag.
cm = matchReceipt(coffee, ['milk', 'eggs']);
assert.equal(cm.lines[0].name, 'coffee');
assert.equal(cm.lines[0].needsReview, false);
// Community name is generic only — brand never leaks.
assert.equal(genericCommunityName(cm.lines[0]), 'coffee');
const coffeeObs = communityObservations(cm, '75069', () => ({ category: 'Pantry', aisle: 'Coffee & Tea' }));
assert.equal(coffeeObs[0].itemName, 'coffee');
assert.ok(!JSON.stringify(coffeeObs).match(/cafe|ole|hub|blend/i), 'brand stays private');

// Variants: store brand + pack, plain meat (no brand), unknown line.
assert.deepEqual(splitBrandGeneric('HCF EGGS 18CT', 'eggs'),
  { generic: 'eggs', brandLabel: 'Hill Country Fare Eggs 18 ct' });
const meat = splitBrandGeneric('BNLS SKNLS CHKN BRST', 'boneless skinless chicken breast');
assert.equal(meat.generic, 'boneless skinless chicken breast');
assert.equal(meat.brandLabel, undefined, 'no brand invented for meat counter');
const gv = splitBrandGeneric('GV GRND BF 80/20 1LB', 'ground beef');
assert.equal(gv.generic, 'ground beef');

// --- Confidence: ambiguous match asks, never silently adopts -------------
const amb = matchReceipt(normalizeReceipt({ store: 'H-E-B', lines: [
  { description: 'CHKN BRST FAM PK', name: 'chicken breast family pack', qty: 1, paidPrice: 14.2 },
]}), ['chicken', 'chicken thighs', 'rice']);
assert.equal(amb.lines[0].matchedName, undefined, 'chicken breast does not silently become chicken');
assert.equal(amb.lines[0].needsReview, true);
assert.ok(amb.lines[0].suggestions.includes('chicken'), 'picker gets suggestions');
const unknown = matchReceipt(normalizeReceipt({ store: 'H-E-B', lines: [
  { description: 'ZZQX WIDGET BLND', name: 'zzqx widget blend', qty: 1, paidPrice: 3.5 },
]}), ['milk', 'eggs']);
assert.equal(unknown.lines[0].needsReview, true, 'unrecognizable generic asks What is this?');

// --- Learning: picked correction remembered, auto-match not learned ------
const taught = normalizeReceipt({ store: 'H-E-B', lines: [
  { description: 'HCF CAFE OLE HUB CITY BLND', name: 'coffee', qty: 1, paidPrice: 8.98 },
  { description: 'WHL MLK GAL', name: 'milk', qty: 1, paidPrice: 3.98 },
]});
taught.lines[0].picked = true; taught.lines[0].name = 'coffee beans';
const aliases = learnAliases(undefined, taught, 5000);
assert.equal(aliases[aliasKey('HCF CAFE OLE HUB CITY BLND')].generic, 'coffee beans');
assert.ok(!aliases[aliasKey('WHL MLK GAL')], 'unpicked line does not teach');
// Next scan: same raw line (spacing/case variant) auto-applies memory.
const next = matchReceipt(normalizeReceipt({ store: 'H-E-B', lines: [
  { description: 'hcf  cafe ole hub city blnd', name: 'coffee', qty: 1, paidPrice: 9.48 },
]}), ['milk', 'eggs'], aliases);
assert.equal(next.lines[0].name, 'coffee beans', 'learned generic applied next scan');
assert.equal(next.lines[0].matchSource, 'learned');
assert.equal(next.lines[0].needsReview, false);
assert.equal(next.lines[0].brandLabel, 'Cafe Ole HEB Hub City Blend', 'brand survives learning');

// --- Review UI wiring -----------------------------------------------------
assert.match(scan, /What is this\?/, 'picker for low confidence');
assert.match(scan, /Receipt text/, 'raw text on tap');
assert.match(scan, /receipt-brand/, 'brand shown small under generic');
assert.match(scan, /Remembered from last time/, 'learned lines say so');
assert.match(scan, /Wrong item\?/, 'correction path on confident lines');
assert.match(scan, /Search my items/, 'picker search');
const worker = readFileSync(new URL('../worker/src/index.js', import.meta.url), 'utf8');
assert.match(worker, /version: 28/, 'worker bumped v28');
assert.match(worker, /Cafe Ole HEB Hub City Blend/, 'prompt carries Brandon coffee example');
assert.match(worker, /brandLabel/, 'prompt asks generic/brand split');
const workerCopy = readFileSync(new URL('../worker/piper-worker.js', import.meta.url), 'utf8');
assert.equal(workerCopy, worker, 'paste copy identical to source');

console.log('receipt tests pass');
