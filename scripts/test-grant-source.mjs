// Admin comp/beta label persistence (2027-01-01): the grant editor must
// preserve a stored type and never silently flip comp -> beta on save.
// Stored 'beta' stays beta; stored 'comp', legacy rows with no source, and
// brand-new grants start as Complimentary (same as the admin badge).
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';
const load = compileLibs(['plans.ts']);
const { grantSourceFor } = await load('plans.js');

assert.equal(grantSourceFor('beta'), 'beta', 'stored beta preserved');
assert.equal(grantSourceFor('comp'), 'comp', 'stored comp preserved');
assert.equal(grantSourceFor(undefined), 'comp', 'new grant defaults comp');
assert.equal(grantSourceFor(null), 'comp', 'legacy no-source defaults comp');
assert.equal(grantSourceFor(''), 'comp', 'empty source defaults comp');
assert.equal(grantSourceFor('apple'), 'comp', 'non-admin source never becomes beta');

console.log('grant-source: all pass');
