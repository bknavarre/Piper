// Roadmap 1-2 logic tests. Run: npx tsc src/lib/shareRecipe.ts src/lib/concludeTrip.ts --module nodenext --target es2022 --outDir /tmp/piper-test && node scripts/test-roadmap.mjs
import assert from 'node:assert';
import { encodeSharedRecipe, decodeSharedRecipe, toSharedRecipe } from '/tmp/piper-test/shareRecipe.js';
import { concludeTripToPantry, pantryDisplayName } from '/tmp/piper-test/concludeTrip.js';

const r = toSharedRecipe({ title: 'Crème brûlée 🍮', servings: 4, time: 45, image: 'https://x.test/a.jpg',
  ingredients: ['2 cups cream', '5 yolks'], instructions: ['Heat.', 'Bake.'], sourceUrl: 'https://x.test/r' }, 'Brandon');
const enc = await encodeSharedRecipe(r);
assert.ok(enc.length < 2000, 'encoded sane');
const dec = await decodeSharedRecipe(enc);
assert.equal(dec.title, 'Crème brûlée 🍮'); assert.equal(dec.sharedBy, 'Brandon');
assert.deepEqual(dec.ingredients, r.ingredients); assert.deepEqual(dec.instructions, r.instructions);
assert.equal(await decodeSharedRecipe('1garbage!!'), null);
const big = toSharedRecipe({ title: 'Big', ingredients: Array(40).fill('x'.repeat(160)), instructions: Array(30).fill('y'.repeat(500)), description: 'z'.repeat(300) });
assert.ok((await encodeSharedRecipe(big)).length <= 8100, 'big payload capped');

assert.equal(pantryDisplayName('2 gallons milk'), 'Milk');
assert.equal(pantryDisplayName('Eggs'), 'Eggs');
const pantry = [{ id: 'p1', name: 'Milk', category: 'Dairy', inStock: false, store: 'H-E-B', price: 4 }];
const cart = [{ name: '2 gallons milk', category: 'Dairy' }, { name: 'Eggs', category: 'Dairy' }, { name: 'eggs' },
  { name: 'Rice', members: [{ name: 'Rice' }, { name: 'Beans' }] }];
const res = concludeTripToPantry(cart, pantry, (name, from) => ({ id: 'n-' + name, name, category: from.category || 'Pantry', inStock: true, store: 'H-E-B', price: 1 }));
assert.deepEqual(res.added.map(x => x.name), ['Eggs', 'Rice', 'Beans']);
assert.equal(res.alreadyHad, 2);
assert.ok(res.pantry.every(p => p.inStock === false), 'have-it semantics');
assert.equal(res.pantry.filter(p => p.name.toLowerCase() === 'milk').length, 1, 'no dupes');
console.log('roadmap tests: all passed');
