// Grocery list import: Alexa share text, Apple Notes/Reminders, plain
// lists (Brandon, 2026-12-29). Run: node scripts/test-list-import.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['listImport.ts']);
const { parseListText, tidyListItem } = await load('listImport.js');
const texts = r => r.items.map(i => i.text);

// Alexa share-text shape: header + dashed items.
let r = parseListText('Shopping List\n- Milk\n- Eggs\n- 2 lbs bananas');
assert.deepEqual(texts(r), ['Milk', 'Eggs', '2 lbs bananas']);
assert.equal(r.header, true);

// Alexa app list copied with a bare "Shopping" header.
r = parseListText('Shopping\nmilk\neggs');
assert.deepEqual(texts(r), ['Milk', 'Eggs']);

// Apple Notes checklist circles; checked items skipped + counted.
r = parseListText('Groceries\n○ Milk\n○ Eggs\n☑ Bread\n~~Butter~~');
assert.deepEqual(texts(r), ['Milk', 'Eggs']);
assert.equal(r.done, 2);

// Reminders-style plain lines with a Completed section.
r = parseListText('Milk\nEggs\nCompleted\nBread\nButter');
assert.deepEqual(texts(r), ['Milk', 'Eggs']);
assert.equal(r.done, 2);

// Quantities in the ways people actually write them.
assert.equal(tidyListItem('2x milk'), '2 milk');
assert.equal(tidyListItem('milk x2'), '2 milk');
assert.equal(tidyListItem('milk (2)'), '2 milk');
assert.equal(tidyListItem('Milk, 2'), '2 Milk');
assert.equal(tidyListItem('a gallon of milk'), '1 gallon milk');
assert.equal(tidyListItem('two dozen eggs'), '24 eggs');
assert.equal(tidyListItem('dozen eggs'), '12 eggs');
assert.equal(tidyListItem('3 dozen eggs'), '36 eggs');
assert.equal(tidyListItem('half a dozen eggs'), '6 eggs');
assert.equal(tidyListItem('a couple of avocados'), '2 avocados');
assert.equal(tidyListItem('please buy oat milk'), 'Oat milk');
assert.equal(tidyListItem('2 lbs of ground beef'), '2 lbs ground beef');

// One-line comma / semicolon lists.
assert.deepEqual(texts(parseListText('milk, eggs, bread')), ['Milk', 'Eggs', 'Bread']);
assert.deepEqual(texts(parseListText('milk; eggs; 2 lbs bananas')), ['Milk', 'Eggs', '2 lbs bananas']);

// A single ingredient with commas is NOT split into a list of fragments
// when segments are long.
r = parseListText('the big bag of jasmine rice from the asian market, two cans of coconut milk for curry night');
assert.equal(r.items.length, 1);

// Dedupe within the paste, counted.
r = parseListText('Milk\nmilk\nEggs');
assert.deepEqual(texts(r), ['Milk', 'Eggs']);
assert.equal(r.items[0].times, 2);

// Junk lines dropped; numbered lists work.
r = parseListText('1. Milk\n2) Eggs\nhttps://example.com/list\nSent from my iPhone');
assert.deepEqual(texts(r), ['Milk', 'Eggs']);

// Wiring: modal uses the lib, instructions cover all three sources,
// dedupe is against the whole list, and adding offers Undo.
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.match(app, /from'\.\/lib\/listImport'/);
assert.match(app, /From Notes or Reminders/);
assert.match(app, /Select All, Copy/);
assert.match(app, /Amazon removed direct list access/);
assert.match(app, /undoImport/);

console.log('test-list-import: all passed');

// Screenshot OCR shape: Alexa UI chrome around the items.
r = parseListText('9:41\nShopping\nAdd item\nMilk\n2 lbs bananas\nEggs\nCompleted 3\nHome\nMore');
assert.deepEqual(texts(r), ['Milk', '2 lbs bananas', 'Eggs']);
// Multiple screenshots merged: overlap dedupes.
r = parseListText('Milk\nEggs\nBread\nEggs\nBread\nButter');
assert.deepEqual(texts(r), ['Milk', 'Eggs', 'Bread', 'Butter']);
assert.match(app, /Import from screenshots/);
assert.match(app, /screenshot each screen/i);
