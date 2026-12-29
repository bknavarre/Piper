// Receipt scan pricing (Brandon, 2026-12-29): parser, sale detection,
// fuzzy matching, household prices, community anonymization, calibration.
// Run: node scripts/test-receipt.mjs
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['receipt.ts']);
const { normalizeReceipt, parseReceiptText, matchReceipt, matchScore, householdPrices,
  communityObservations, calibrate, estimateRange, priceKey } = await load('receipt.js');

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
console.log('receipt tests pass');
