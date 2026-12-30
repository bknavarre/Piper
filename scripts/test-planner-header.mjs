// Planner header cascade regression (Brandon 2026-12-29): the three
// autofill groups must top-align with one label row and one control
// height on desktop, and stack full-width on narrow screens.
// Run: node scripts/test-planner-header.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../src/lib/i18n.ts', import.meta.url), 'utf8');

// Desktop alignment block exists and top-aligns (not flex-end cascade).
const block = css.slice(css.indexOf('Planner header alignment'));
assert.ok(block.includes('@media(min-width:801px)'), 'desktop alignment block');
assert.ok(block.includes('.smart-autofill{align-items:flex-start}'), 'groups top-align');
// Shared label row + shared 60px control height (seg 50 + padding/border).
assert.ok(block.includes('min-height:1.02rem'), 'shared label row height');
assert.ok(block.includes('.smart-autofill .pull-seg button{min-height:50px}'));
assert.ok(block.includes('.smart-autofill select{min-height:60px}'));
assert.ok(block.includes('.smart-autofill>.primary{min-height:60px;margin-top:calc(1.02rem + 7px)}'),
  'Fill button drops by label row + gap onto the control baseline');
// Pull-from no longer claims a full flex row before shrinking.
assert.ok(block.includes('flex:1 1 340px'), 'pull-from sensible flex basis');
// Narrow screens still stack full-width with >=44px targets.
assert.ok(css.includes('.smart-autofill{display:grid!important;grid-template-columns:1fr'),
  'narrow stack preserved');
assert.ok(css.includes('.smart-autofill>.primary{width:100%;min-height:50px'),
  'narrow Fill button full-width, 50px target');
// Spanish labels for the three groups exist (must still fit the row).
for (const s of ['"Use recipes from":"Usar recetas de"',
                 '"Kind of meals":"Tipo de comidas"',
                 '"Fill empty meals for me":"Rellenar comidas vacías por mí"'])
  assert.ok(i18n.includes(s), 'Spanish label: ' + s);
console.log('planner-header ok');
