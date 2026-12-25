// Chef grounding + wow-factor prompt tests (Brandon, Dec 24 2026).
// Run: node scripts/test-chef.mjs (self-contained; reads Worker source)
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const workerSrc = readFileSync(new URL('../worker/piper-worker.js', import.meta.url), 'utf8');
const block = workerSrc.split('CHEF-GROUNDING-BEGIN')[1].split('*/')[1].split('/* CHEF-GROUNDING-END')[0];
const { WOW_FACTOR_RULES, groundingQuery, chefGroundingLines } =
  new Function(block + '; return { WOW_FACTOR_RULES, groundingQuery, chefGroundingLines };')();

// Wow + originality rules are in the system prompt
assert.ok(workerSrc.includes('...WOW_FACTOR_RULES'), 'CHEF_SYSTEM includes wow rules');
const rules = WOW_FACTOR_RULES.join('\n');
assert.match(rules, /WOW FACTOR/);
assert.match(rules, /named concept|creative hook/);
assert.match(rules, /flavor contrast/);
assert.match(rules, /texture/);
assert.match(rules, /never settle for plain cooked protein/i);
assert.match(rules, /chicken and rice becomes/i);
assert.match(rules, /ORIGINALITY/);
assert.match(rules, /do not copy/i);
assert.match(rules, /respect any time or equipment limit/);

// Grounding fetch: corpus-only, capped, timed out, failure-safe
assert.match(workerSrc, /chefGroundingRefs/);
assert.match(workerSrc, /noBrave: true/, 'grounding does not spend Brave searches');
assert.match(workerSrc, /sites: 8/, 'grounding site cap');
assert.match(workerSrc, /setTimeout\(\(\) => resolve\(null\), 4500\)/, 'grounding timeout');
assert.match(workerSrc, /chefGroundingRefs\(env, prompt\)\.catch\(\(\) => \[\]\)/, 'generation proceeds if grounding fails');
assert.match(workerSrc, /chefMessages\(body, refs\)/, 'refs reach prompt construction');

// Query cleanup
assert.equal(groundingQuery('I want chicken and rice'), 'chicken and rice');
assert.equal(groundingQuery('Make me spicy tacos, no dairy'), 'spicy tacos');
assert.ok(groundingQuery('x'.repeat(200)).length <= 80);

// Grounding lines: capped at 4, originality instruction, empty-safe
assert.deepEqual(chefGroundingLines([]), []);
assert.deepEqual(chefGroundingLines(null), []);
const refs = Array.from({ length: 6 }, (_, i) => ({ title: 'Dish ' + i, description: 'desc', sourceName: 'Blog' }));
const lines = chefGroundingLines(refs);
assert.equal(lines.filter(l => /^\d\./.test(l)).length, 4, 'refs capped at 4');
assert.match(lines.join('\n'), /inspiration ONLY/);
assert.match(lines.join('\n'), /do not copy titles, text, quantities, or steps/);
assert.match(lines.join('\n'), /make it your own/);

console.log('chef grounding/wow tests: all pass');
