// Type-size pass (Dec 29): planner recipe names and fine print must not
// regress to the old 9-12px sizes. Checks the final (winning) rule for
// each selector in the cascade, since styles.css is an override stack.
import { readFileSync } from 'node:fs';
import assert from 'node:assert';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const pro = readFileSync(new URL('../src/components/Pro.css', import.meta.url), 'utf8');

function lastFontSize(source, selector) {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  let found = null;
  for (const [, sel, body] of rules) {
    const sels = sel.split(',').map((s) => s.trim());
    if (!sels.includes(selector)) continue;
    const m = body.match(/font-size\s*:\s*([0-9.]+)(px|rem)/);
    if (m) found = m[2] === 'px' ? parseFloat(m[1]) : parseFloat(m[1]) * 16;
  }
  return found;
}

const cases = [
  // [source, selector, minPx] — planner names were 10px, slot labels 10px
  [css, '.meal-choice', 14],
  [css, '.special-choice', 14],
  [css, '.meal-slot>b', 12],
  [css, 'nav button span', 12], // was 9px on phones
  [css, '.estimate-note', 13],
  [css, '.grocery-compact-row small', 12],
  [css, '.aisle-group h4', 12],
  [css, '.warn', 13],
  [css, '.pref-card p', 14],
  [css, '.photo-storage-note', 12],
  [css, '.trial-chip', 11],
  [css, '.receipt-num', 12.5],
  [pro, '.pw-legal', 12], // was 10.5px legal fine print
  [pro, '.pw-plan small', 13],
  [pro, '.fs-row small', 13],
];
for (const [src, sel, min] of cases) {
  const px = lastFontSize(src, sel);
  assert(px !== null, `${sel}: no font-size rule found`);
  assert(px >= min - 0.05, `${sel}: ${px.toFixed(1)}px < ${min}px minimum`);
}

// Phone planner (single column) gets the bigger recipe name.
assert(
  /@media\(max-width:900px\)\{\s*\.meal-choice,\.special-choice\{font-size:\.97rem\}/.test(css),
  'phone planner recipe-name bump missing',
);
// Long names wrap instead of overflowing the slot.
assert(/\.meal-choice>span,\.special-choice>span\{overflow-wrap:break-word/.test(css),
  'planner name wrap guard missing (break-word, not anywhere: anywhere shrinks titles to one letter in 7-column view)');

console.log('test-type-size: ok');
