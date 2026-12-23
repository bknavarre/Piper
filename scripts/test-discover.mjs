// Discover session persistence tests.
// Run: npx tsc src/lib/discoverSession.ts --skipLibCheck --module esnext --moduleResolution bundler --target es2022 --outDir /tmp/piper-test && node scripts/test-discover.mjs
import assert from 'node:assert';
import { getDiscoverSession, setDiscoverSession, clearDiscoverSession, savedMatchFor } from '/tmp/piper-test/discoverSession.js';

clearDiscoverSession();
assert.equal(getDiscoverSession(), null);
// search runs -> session stored
setDiscoverSession({ q: 'ramsay chicken', focus: 'Any', results: [{ url: 'a' }, { url: 'b' }], because: 'chef', page: 1, chefFound: 'Gordon Ramsay', usePantry: false });
// scroll tracked without wiping results
setDiscoverSession({ scrollY: 640 });
let s = getDiscoverSession();
assert.equal(s.results.length, 2); assert.equal(s.q, 'ramsay chicken'); assert.equal(s.scrollY, 640);
assert.equal(s.chefFound, 'Gordon Ramsay'); assert.equal(s.page, 1);
// new search replaces list, keeps query context fields it sets
setDiscoverSession({ q: 'tacos', results: [{ url: 'c' }], page: 0, chefFound: '', because: '' });
s = getDiscoverSession();
assert.deepEqual(s.results, [{ url: 'c' }]); assert.equal(s.q, 'tacos');
// leaving Discover clears
clearDiscoverSession();
assert.equal(getDiscoverSession(), null);
// saved marking: by sourceUrl, else normalized title
const norm = x => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const saved = [{ title: 'Honey Chicken!', sourceUrl: 'https://x/1' }, { title: 'Soup' }];
assert.equal(savedMatchFor(saved, 'https://x/1', 'Other', norm).title, 'Honey Chicken!');
assert.equal(savedMatchFor(saved, 'https://y/2', 'honey chicken', norm).title, 'Honey Chicken!');
assert.equal(savedMatchFor(saved, 'https://y/2', 'Salad', norm), undefined);
console.log('discover session tests passed');
