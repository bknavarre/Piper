// Planner week dates live in the week switcher, not under the page title
// (Brandon 2026-12-29: remove dates from top, put them where it says This Week).
// Run: node scripts/test-planner-dates.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../src/lib/i18n.ts', import.meta.url), 'utf8');

// No date range under the Meal Plan heading anymore.
assert.ok(!app.includes(`'My Meal Plan'}</h1><p className="week-range">`),
  'week range still rendered under the planner title');
// Range is consolidated in the week switcher, under the week label.
assert.ok(app.includes(
  `<strong className="week-switch-label"><span>{offset===0?'This Week':offset===1?'Next Week':offset===-1?'Last Week':'Week of'}</span><small className="week-range">{range}</small></strong>`),
  'week switcher must show label + date range together');
// Exactly one week-range render in the planner.
assert.equal(app.split('className="week-range"').length - 1, 1);
// Switcher label layout + range styling exist.
assert.ok(css.includes('.week-switch-label{display:grid'));
assert.ok(css.includes('.week-switch-label .week-range{'));
// Spanish for the far-week label.
assert.ok(i18n.includes('"Week of":"Semana del"'));
console.log('planner-dates ok');
