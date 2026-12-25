// Back-stack regression tests (Make Recipe loop, 2026-12-25).
// Simulates the history stack the App effect maintains: forward nav
// pushes, closing a layer unwinds to the entry already showing it.
// Run: node scripts/test-navigation.mjs
import assert from 'node:assert';
// navigation.ts lives in src/ and imports react, so compile into a
// temp dir inside the repo where node_modules resolves.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = new URL('..', import.meta.url).pathname;
const out = mkdtempSync(join(root, '.piper-nav-'));
execFileSync(join(root, 'node_modules/.bin/tsc'),
  [join(root, 'src/navigation.ts'), '--skipLibCheck', '--module', 'esnext',
   '--moduleResolution', 'bundler', '--target', 'es2022', '--jsx', 'react-jsx',
   '--outDir', out], { stdio: 'inherit' });
const { planNavigation, isParentHash } = await import(pathToFileURL(join(out, 'navigation.js')).href);
rmSync(out, { recursive: true, force: true });

// Tiny history simulator driven by planNavigation, like App's effect.
function sim(initial) {
  const stack = [initial]; let idx = 0;
  return {
    stack: () => stack.slice(), idx: () => idx, here: () => stack[idx],
    go(desired) { // state change -> history, as App does
      if (stack[idx] === desired) return;
      const plan = planNavigation(stack, idx, desired);
      if (plan.kind === 'go') idx += plan.delta;
      else if (plan.kind === 'replace') stack[idx] = desired;
      else if (plan.kind === 'push') { stack.length = idx + 1; stack.push(desired); idx++; }
    },
    back() { if (idx > 0) idx--; return stack[idx]; },
  };
}

// Brandon's loop: list -> recipe -> Make Recipe -> Back -> Back
{
  const h = sim('#/recipes');
  h.go('#/recipes/r1');            // open recipe
  h.go('#/recipes/r1/cook');       // Make Recipe
  assert.equal(h.back(), '#/recipes/r1');   // system Back to recipe
  assert.equal(h.back(), '#/recipes');      // Back to list, no loop
  assert.deepEqual(h.stack(), ['#/recipes', '#/recipes/r1', '#/recipes/r1/cook']);
}
// In-app Exit from Make Recipe (close via state) must unwind, not push
{
  const h = sim('#/recipes');
  h.go('#/recipes/r1'); h.go('#/recipes/r1/cook');
  h.go('#/recipes/r1');            // Exit button sets cooking=null
  assert.equal(h.idx(), 1);
  assert.equal(h.back(), '#/recipes');
  assert.equal(h.stack().length, 3); // no duplicate detail entry pushed
}
// Editor cancel/save from detail; sheet close (quick add / auth)
{
  const h = sim('#/recipes');
  h.go('#/recipes/r1'); h.go('#/recipes/r1/edit'); h.go('#/recipes/r1');
  assert.equal(h.back(), '#/recipes');
  const s = sim('#/recipes');
  s.go('#/recipes?sheet=add'); s.go('#/recipes');
  assert.equal(s.idx(), 0); assert.equal(s.stack().length, 2);
}
// Deep link straight into cook (parent never pushed): replace, no loop
{
  const h = sim('#/recipes/r1/cook');
  h.go('#/recipes/r1');
  assert.deepEqual(h.stack(), ['#/recipes/r1']);
  h.go('#/recipes');
  assert.deepEqual(h.stack(), ['#/recipes']);
}
// Forward navigation still pushes (tab switch, new detail)
{
  const h = sim('#/recipes');
  h.go('#/planner'); h.go('#/planner/r9');
  assert.equal(h.back(), '#/planner');
  assert.equal(h.back(), '#/recipes');
  h.go('#/grocery'); // new branch truncates forward entries
  assert.deepEqual(h.stack(), ['#/recipes', '#/grocery']);
}
// Parent detection
assert.equal(isParentHash('#/recipes/r1/cook', '#/recipes/r1'), true);
assert.equal(isParentHash('#/recipes/r1', '#/recipes'), true);
assert.equal(isParentHash('#/recipes?sheet=auth', '#/recipes'), true);
assert.equal(isParentHash('#/recipes/r1', '#/planner'), false);
assert.equal(isParentHash('#/recipes', '#/recipes/r1'), false);
console.log('navigation tests passed');
