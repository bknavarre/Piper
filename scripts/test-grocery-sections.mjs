// Grocery section dropdown (Brandon, 2026-12-29): section is picked from
// canonical + custom sections with add-new, so misspellings can't split
// the list. Run: node scripts/test-grocery-sections.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['grocerySections.ts']);
const {
  CANONICAL_SECTIONS,
  normalizeSectionName,
  resolveSection,
  sectionFromAisle,
  migrateAisleSection,
  mergeSections,
  cleanCustomSections,
} = await load('grocerySections.js');

// Normalization: case, spacing, and/&.
assert.equal(normalizeSectionName('  dairy   and eggs '), 'Dairy & Eggs');
assert.equal(normalizeSectionName('MEAT & POULTRY'), 'Meat & Poultry');
assert.equal(normalizeSectionName('bbq & grilling'), 'BBQ & Grilling');
assert.equal(normalizeSectionName('produce.'), 'Produce');
assert.equal(normalizeSectionName(''), '');

// Exact + case-insensitive matches are not new.
assert.deepEqual(resolveSection('baking'), { name: 'Baking', isNew: false });
assert.deepEqual(resolveSection('Dairy and Eggs'), { name: 'Dairy & Eggs', isNew: false });

// Near-miss spellings correct to the section they plainly mean.
assert.equal(resolveSection('Bakng').name, 'Baking');
assert.equal(resolveSection('Bakng').correctedFrom, 'Bakng');
assert.equal(resolveSection('Prodce').name, 'Produce');
assert.equal(resolveSection('Spices & Seasonngs').name, 'Spices & Seasonings');
assert.equal(resolveSection('Canned Godds').name, 'Canned Goods');
assert.equal(resolveSection('Frozn').name, 'Frozen');
// Editor passes the full option list (canonical included) as customs —
// duplicates must not tie the near-miss check and block correction.
assert.equal(resolveSection('Bakng', mergeSections(['International Foods'])).name, 'Baking');

// Genuinely new sections normalize and flag for remembering.
assert.deepEqual(resolveSection('international foods'), {
  name: 'International Foods',
  isNew: true,
});
assert.deepEqual(resolveSection('  '), { name: '', isNew: false });

// Custom sections resolve exactly and by near-miss, and are not re-added.
assert.deepEqual(resolveSection('international foods', ['International Foods']), {
  name: 'International Foods',
  isNew: false,
});
assert.equal(resolveSection('Internatonal Foods', ['International Foods']).name, 'International Foods');

// Section extraction from stored aisle strings.
assert.equal(sectionFromAisle('Aisle 5 · Baking'), 'Baking');
assert.equal(sectionFromAisle('Baking'), 'Baking');
assert.equal(sectionFromAisle('Aisle 5'), '');
assert.equal(sectionFromAisle('5'), '');
assert.equal(sectionFromAisle(''), '');

// Migration on save: misspelled variants fold, aisle numbers preserved,
// canonical/custom/blank pass through untouched.
assert.equal(migrateAisleSection('Aisle 5 · Bakng'), 'Aisle 5 · Baking');
assert.equal(migrateAisleSection('prodce'), 'Produce');
assert.equal(migrateAisleSection('Aisle 5 · Baking'), 'Aisle 5 · Baking');
assert.equal(migrateAisleSection('Aisle 9 · International Foods'), 'Aisle 9 · International Foods');
assert.equal(migrateAisleSection('Aisle 9'), 'Aisle 9');
assert.equal(migrateAisleSection(''), '');

// Dropdown options: canonical in aisle order, customs alphabetical after,
// misspelled variants and dupes folded away.
const options = mergeSections(
  ['International Foods', 'bakng', 'Dairy and Eggs'],
  ['Aisle 3 · Cheese', 'Aisle 7 · Pet Supplies', 'Produce'],
);
assert.deepEqual(options.slice(0, CANONICAL_SECTIONS.length), [...CANONICAL_SECTIONS]);
assert.deepEqual(options.slice(CANONICAL_SECTIONS.length), ['International Foods', 'Pet Supplies']);

// Saved custom list cleans to normalized, deduped, non-canonical only.
assert.deepEqual(
  cleanCustomSections(['international foods', 'International Foods', 'Baking', 'Bakng', '']),
  ['International Foods'],
);

// Wiring: editor uses a select with add-new, customs persist in prefs.
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.match(app, /<select id="ge-sec"/);
assert.match(app, /Add new section…/);
assert.match(app, /grocerySections\?:string\[\]/);
assert.match(app, /migrateAisleSection\(v\.aisle/);
assert.doesNotMatch(app, /<input id="ge-sec"/);

console.log('grocery sections: all assertions passed');
