// What's New popup must not go stale (Brandon screenshot 2026-12-29: still said 1.2).
// Run: node scripts/test-whatsnew.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { compileLibs } from './_compile.mjs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const m = app.match(/const WHATS_NEW=\{id:'([^']+)',title:'([^']+)',points:\[([^\]]+)\],showLabel:'([^']+)',showPage:'([^']+)'/);
assert.ok(m, 'WHATS_NEW not found');
const [, id, title, pointsRaw, showLabel, showPage] = m;

// Version-agnostic header: web runs ahead of the stores, so no version number
// that can be wrong on either surface.
assert.equal(title, 'New in Piper');
assert.ok(!/\d+\.\d+/.test(title), 'header must not carry a version number');
// Seen-flag id bumped past the 1.2 popup so everyone sees this once.
assert.notEqual(id, '2026-12-piper-1.2');
assert.ok(id.length > 8);
// Seen once, not every load: wnSeen/wnMark keyed on the id.
assert.ok(app.includes("localStorage.getItem(WN_KEY)===WHATS_NEW.id"));
assert.ok(app.includes("localStorage.setItem(WN_KEY,WHATS_NEW.id)"));

const points = [...pointsRaw.matchAll(/'([^']+)'/g)].map(x => x[1]);
assert.ok(points.length >= 5 && points.length <= 7, `expected 5-7 bullets, got ${points.length}`);
const all = points.join(' ');
for (const kw of ['AI chats', 'Drag', 'Reset to this week', 'receipt', 'cooks', 'metric']) {
  assert.ok(all.includes(kw), `missing bullet topic: ${kw}`);
}
assert.ok(!all.includes('1.2'), 'stale 1.2 copy left in bullets');
assert.equal(showPage, 'planner');
assert.ok(showLabel.includes('Planner'));

// Spanish for header, every bullet, and the show label
const load = compileLibs(['i18n.ts']);
const { ES } = await load('i18n.js');
for (const en of [title, ...points, showLabel]) {
  assert.ok(ES[en] && ES[en] !== en, `missing Spanish for: ${en.slice(0, 60)}`);
}
assert.ok(!ES['New in Piper 1.2'], 'stale Spanish 1.2 header left');

// Build tag / diagnostics version no longer stuck at 1.2
assert.ok(!app.includes("APP_VERSION='1.2'"));

console.log('whatsnew ok:', id, points.length, 'bullets');
