// Discover corpus Tier 1 (Worker v22) + v21 Chef safety/wow intact.
// Run: node scripts/test-corpus.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';

const root = new URL('..', import.meta.url).pathname;
const a = readFileSync(root + 'worker/src/index.js', 'utf8');
const b = readFileSync(root + 'worker/piper-worker.js', 'utf8');
assert.equal(a, b, 'worker copies identical (paste file == source of truth)');

const block = a.match(/const SEARCH_SITES = \[([\s\S]*?)\n\];/)[1];
const hosts = [...block.matchAll(/\[\s*(?:'[^']*'|"[^"]*")\s*,\s*'([^']+)'/g)].map(m => m[1]);
assert.equal(hosts.length, 110, 'corpus is 110 sites, got ' + hosts.length);
const norm = hosts.map(h => h.replace(/^www\./, ''));
assert.equal(new Set(norm).size, norm.length, 'no duplicate hosts');

const tier1 = ['thewoksoflife.com','omnivorescookbook.com','rasamalaysia.com','christieathome.com',
  'ministryofcurry.com','pipingpotcurry.com','muybuenoblog.com','mexicanplease.com','southernbite.com',
  'anitalianinmykitchen.com','sugarspunrun.com','lifeloveandsugar.com','handletheheat.com',
  'beyondfrosting.com','meaningfuleats.com','mamaknowsglutenfree.com','recipesthatcrock.com',
  'slowcookergourmet.net','crockpotladies.com','airfryerfanatics.com','goodcheapeats.com',
  'carlsbadcravings.com','thediaryofarealhousewife.com','inspiredtaste.net'];
for (const h of tier1) assert.ok(norm.includes(h), 'Tier 1 present: ' + h);

// v22 markers + cache bump so old results do not mask new sites
assert.ok(a.includes('Worker (v22'), 'header v22');
assert.ok(a.includes('version: 22'), 'health version 22');
assert.ok(a.includes("'search:v22:'"), 'search cache prefix bumped');
assert.ok(a.includes('totalSites: SEARCH_SITES.length'), 'health reports totalSites');

// v21 Chef grounding/wow + v20 food safety untouched
for (const s of ['WOW FACTOR', 'ORIGINALITY', 'FOOD SAFETY', 'validateRecipeSafety', '422']) {
  assert.ok(a.includes(s), 'Chef guardrail intact: ' + s);
}
console.log('test-corpus: all checks pass (110 sites)');
