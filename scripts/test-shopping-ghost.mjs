// Shopping trip regressions (Brandon screenshot 2026-12-29, H-E-B):
// 1. Ghost checkmark: touch :hover sticks, checked row leaves, next row slides
//    under the finger and inherits hover -> its check shows for ~1s on the
//    wrong item. Hover reveal must be gated to real pointers.
// 2. Stale labels: SHOPPING MODE / Conclude Trip survived the ease rename.
// 3. "Hard shell corn shells 16 can ~$17.35": canned-corn price rule matched
//    "corn shells" before taco shells, pricing 16 shells as 16 cans.
// Run: node scripts/test-shopping-ghost.mjs
import assert from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../src/lib/i18n.ts', import.meta.url), 'utf8');

// 1. No ungated hover reveal on check buttons
for (const line of css.split('\n')) {
  if (/\.shop-check-button:hover|\.grocery-check:hover/.test(line)) {
    assert.ok(line.includes('@media(hover:hover) and (pointer:fine)'),
      'ungated check hover (ghost checkmark on touch): ' + line.slice(0, 120));
  }
}
// Row identity is the item id, not position
assert.ok(app.includes('className="shop-item-row" key={item.id}'), 'shop row keyed by item id');

// 2. No stale user-facing labels
const statics = ['../index.html', ...readdirSync(new URL('../public', import.meta.url))
  .filter(d => !d.includes('.')).map(d => `../public/${d}/index.html`)];
for (const f of statics) {
  let s; try { s = readFileSync(new URL(f, import.meta.url), 'utf8'); } catch { continue; }
  assert.ok(!s.includes('Conclude Trip'), `stale Conclude Trip in ${f}`);
}
assert.ok(!app.includes('SHOPPING MODE') && !app.includes('Conclude Trip'), 'stale labels in App.tsx');
assert.ok(!i18n.includes('SHOPPING MODE') && !i18n.includes('"Conclude'), 'stale labels in i18n');
assert.ok(app.includes('<small>SHOPPING TRIP</small>'));
assert.ok(app.includes('Finish shopping · {cart.length} in cart'));

// 3. Price-book rules extracted live from App.tsx
function ruleRe(needle) {
  const line = app.split('\n').find(l => l.includes(needle));
  assert.ok(line, 'rule not found: ' + needle);
  const m = line.match(/pk\((\/(?:\\.|[^/\\])+\/)/);
  assert.ok(m, 'regex not extracted: ' + needle);
  return eval(m[1]);
}
const corn = ruleRe("[[1,1.19,'can']],{tspEach:72}");
const taco = ruleRe("'box of 12'");
for (const name of [' hard shell corn shells ', ' corn shells ', ' taco shells ', ' hard-shell tacos ']) {
  assert.ok(!corn.test(name), `canned-corn rule must not match: ${name}`);
  assert.ok(taco.test(name), `taco-shell rule must match: ${name}`);
}
assert.ok(corn.test(' corn '), 'plain corn still canned-corn rule');
assert.ok(corn.test(' canned corn '));
assert.ok(!corn.test(' corn tortillas '));

// pbPlural extracted live: 16 can -> 16 cans
const pm = app.match(/const pbPlural=.*;/);
assert.ok(pm, 'pbPlural not found');
const pbPlural = eval(pm[0].replace('const pbPlural=', '').replace(/:string|:number/g, '').replace(/;$/, ''));
assert.equal(pbPlural('can', 16), 'cans');
assert.equal(pbPlural('can', 1), 'can');
assert.equal(pbPlural('box', 2), 'boxes');
assert.equal(pbPlural('loaf', 2), 'loaves');
assert.equal(pbPlural('pack', 2), 'pack');
assert.equal(pbPlural('jar', 2), 'jars');

// Touch hardening: unchecked circles never preview check/halo on coarse pointers
assert.ok(css.includes('@media(hover:none),(pointer:coarse)'), 'touch ghost-check media block');
assert.ok(css.includes('.grocery-check:not(.on) svg,.shop-check-button:not(.on) svg{opacity:0!important}'), 'unchecked check svg hidden on touch');
assert.ok(css.includes('.shop-check-button:not(.on):focus::before{background:#fff!important'), 'no focus halo on touch');
console.log('shopping-ghost ok');
