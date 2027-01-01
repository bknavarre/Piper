// Planner title vertical-wrap regression (Brandon, 2027-01-01): in the
// 7-column week the fixed handle/thumb/remove controls exceed the
// ~148px day column; with overflow-wrap:anywhere the title shrank to
// one character per line. Guard the three parts of the fix.
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
assert(/\.planner-days\{grid-template-columns:repeat\(7,minmax\(0,1fr\)\)\}/.test(css),
  'planner columns must shrink below min-content');
assert(/\.meal-choice>span,\.special-choice>span\{overflow-wrap:break-word;word-break:normal\}/.test(css),
  'planner titles must not use overflow-wrap:anywhere');
assert(/@media\(min-width:901px\) and \(max-width:1140px\)\{\s*\.planner-days\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)\}/.test(css),'901-1140px needs 4 columns, 7 is too narrow');
assert(/@media\(min-width:1141px\)\{[\s\S]*?\.meal-choice,\.special-choice\{flex-wrap:wrap/.test(css),
  '7-column meal cards must wrap');
assert(/\.meal-choice>span\{order:-2;flex:1 1 calc\(100% - 38px\)\}/.test(css),
  '7-column meal title needs its own full-width row');
console.log('test-planner-words: ok');
