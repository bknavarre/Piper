// Your usuals (Brandon, 2026-12-29): brand/pack per item+store from
// receipt review, usual-first estimates, tier fallback, sale vs regular,
// >20% jump flagged not silent, community stays generic/anonymous.
// Run: node scripts/test-usuals.mjs
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['receipt.ts', 'usuals.ts']);
const { normalizeReceipt, matchReceipt, communityObservations } = await load('receipt.js');
const { applyReceiptUsuals, acceptFlagged, dismissFlagged, usualFor, usualKey,
  packOf, usualLabel, tierFactor, pricedEstimate, isJump } = await load('usuals.js');

const receipt = (lines, store = 'H-E-B') =>
  matchReceipt(normalizeReceipt({ store, date: '2026-12-29', total: 20, lines }),
    ['eggs', 'milk', 'bacon', 'chicken breast']);

// --- Save as usual: brand/pack captured, generic item keyed --------------
let r = receipt([
  { description: 'HILL COUNTRY FARE EGGS 18CT', name: 'eggs', qty: 1, paidPrice: 4.29 },
  { description: 'WHL MLK GAL', name: 'milk', qty: 1, paidPrice: 3.98 },
]);
r.lines[0].saveUsual = true; // only eggs marked
let out = applyReceiptUsuals(undefined, r, 1000);
assert.equal(out.saved, 1);
assert.equal(out.flagged, 0);
const eggs = out.usuals[usualKey('H-E-B', 'eggs')];
assert.equal(eggs.item, 'eggs');
assert.equal(eggs.store, 'H-E-B');
assert.equal(eggs.label, 'Hill Country Fare Eggs 18 ct');
assert.equal(eggs.pack, '18 ct');
assert.equal(eggs.price, 4.29);
assert.ok(!out.usuals[usualKey('H-E-B', 'milk')], 'unmarked line does not become a usual');
assert.equal(packOf('BACON 12OZ'), '12 oz');
assert.equal(packOf('EGGS 1 DZ'), '12 ct');
assert.equal(usualLabel({ description: 'Vital Farms Eggs 12 ct', name: 'eggs' }), 'Vital Farms Eggs 12 ct', 'mixed case kept');

// --- Sale never teaches the sale price as regular ------------------------
r = receipt([
  { description: 'HILL COUNTRY FARE EGGS 18CT', name: 'eggs', qty: 1, paidPrice: 3.29, regularPrice: 4.29, onSale: true },
]);
r.lines[0].saveUsual = true;
out = applyReceiptUsuals(out.usuals, r, 2000);
let u = out.usuals[usualKey('H-E-B', 'eggs')];
assert.equal(u.price, 4.29, 'regular price kept, sale apart');
assert.equal(u.salePrice, 3.29);
assert.equal(u.onSale, true);

// --- Small change updates; >20% jump flags and holds old price -----------
r = receipt([{ description: 'HILL COUNTRY FARE EGGS 18CT', name: 'eggs', qty: 1, paidPrice: 4.59 }]);
r.lines[0].saveUsual = true;
out = applyReceiptUsuals(out.usuals, r, 3000);
u = out.usuals[usualKey('H-E-B', 'eggs')];
assert.equal(u.price, 4.59, 'within 20% updates silently');
assert.equal(out.flagged, 0);

r = receipt([{ description: 'VITAL FARMS EGGS 12CT', name: 'eggs', qty: 1, paidPrice: 7.99 }]);
r.lines[0].saveUsual = true;
out = applyReceiptUsuals(out.usuals, r, 4000);
u = out.usuals[usualKey('H-E-B', 'eggs')];
assert.equal(out.flagged, 1);
assert.equal(u.price, 4.59, 'jump held: estimate keeps old usual');
assert.equal(u.flagged.price, 7.99);
assert.ok(isJump(4.59, 7.99) && !isJump(4.59, 5.49) && isJump(5.49, 4.29), 'down jumps flag too');

const accepted = acceptFlagged(u, 5000);
assert.equal(accepted.price, 7.99);
assert.equal(accepted.label, 'Vital Farms Eggs 12 ct');
assert.equal(accepted.pack, '12 ct');
assert.ok(!accepted.flagged);
const kept = dismissFlagged(u);
assert.equal(kept.price, 4.59);
assert.ok(!kept.flagged);

// --- Lookup: per store, token match, no loose overlap --------------------
const usuals = { [usualKey('H-E-B', 'eggs')]: accepted };
assert.equal(usualFor(usuals, 'H-E-B', 'eggs').price, 7.99);
assert.equal(usualFor(usuals, 'H-E-B', 'large eggs').price, 7.99, 'shorter name covered');
assert.equal(usualFor(usuals, 'Kroger', 'eggs'), undefined, 'usual is per store');
assert.equal(usualFor(usuals, 'H-E-B', 'egg noodles'), undefined, 'no loose overlap pricing');

// --- Estimate priority: usual > receipt > tier-scaled model --------------
assert.deepEqual(pricedEstimate({ usual: accepted, receiptPrice: 3.29, modeledPrice: 2.32, tier: 'cheapest' }),
  { price: 7.99, source: 'usual' });
assert.deepEqual(pricedEstimate({ receiptPrice: 3.29, modeledPrice: 2.32, tier: 'premium' }),
  { price: 3.29, source: 'receipt' });
assert.equal(pricedEstimate({ modeledPrice: 4, tier: 'cheapest' }).price, 3.4);
assert.equal(pricedEstimate({ modeledPrice: 4, tier: 'store' }).price, 4);
assert.equal(pricedEstimate({ modeledPrice: 4, tier: 'premium' }).price, 5.4);
assert.equal(tierFactor(undefined), 1, 'default store brand');

// --- Community: generic only, brand preference never leaves --------------
r = receipt([
  { description: 'HILL COUNTRY FARE EGGS 18CT', name: 'eggs', qty: 1, paidPrice: 4.29 },
  { description: 'GREAT VALUE WHOLE MILK 1 GAL', qty: 1, paidPrice: 3.48 },
]);
r.lines.forEach(l => { l.saveUsual = true; });
const obs = communityObservations(r, '75069', () => ({ category: 'Dairy', aisle: 'Dairy & Eggs' }));
const blob = JSON.stringify(obs).toLowerCase();
assert.ok(!blob.includes('hill') && !blob.includes('country') && !blob.includes('great value'),
  'no brand in community observations');
assert.ok(!blob.includes('18') && !blob.includes('gal'), 'no pack size in community item name');
assert.equal(obs[0].itemName, 'egg');
assert.equal(obs[0].zip, '750');


// --- Coffee usual: brandLabel saved, generic keyed (Dec 30) --------------
r = receipt([{ description: 'HCF CAFE OLE HUB CITY BLND', name: 'coffee', brandLabel: 'Cafe Ole HEB Hub City Blend', qty: 1, paidPrice: 8.98 }]);
assert.equal(r.lines[0].name, 'coffee');
r.lines[0].saveUsual = true;
out = applyReceiptUsuals(undefined, r, 6000);
const coffeeUsual = out.usuals[usualKey('H-E-B', 'coffee')];
assert.equal(coffeeUsual.item, 'coffee');
assert.equal(coffeeUsual.label, 'Cafe Ole HEB Hub City Blend');
assert.equal(coffeeUsual.price, 8.98);
assert.equal(usualFor(out.usuals, 'H-E-B', 'coffee').label, 'Cafe Ole HEB Hub City Blend');
// v24 line without brandLabel: usual label still derived, not raw caps.
r = receipt([{ description: 'HCF CAFE OLE HUB CITY BLND', name: 'HCF CAFE OLE HUB CITY BLND', qty: 1, paidPrice: 8.98 }]);
r.lines[0].saveUsual = true;
out = applyReceiptUsuals(undefined, r, 7000);
assert.equal(out.usuals[usualKey('H-E-B', 'coffee')].label, 'Cafe Ole HEB Hub City Blend');

console.log('usuals tests pass');
