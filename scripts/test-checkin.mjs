// Weekly check-in: opt-in, Sun/Mon only, dismiss per week, never-again pool.
// Run: node scripts/test-checkin.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';

const load = compileLibs(['weeklyCheckin.ts']);
const c = await load('weeklyCheckin.js');

const sun = new Date(2026, 11, 27); // Sunday Dec 27, 2026
const mon = new Date(2026, 11, 28);
const wed = new Date(2026, 11, 30);
assert.equal(sun.getDay(), 0); assert.equal(mon.getDay(), 1); assert.equal(wed.getDay(), 3);
assert.equal(c.weekStamp(sun), '2026-12-21');
assert.equal(c.weekStamp(mon), '2026-12-28');

const base = { enabled: true, now: sun, plannedCount: 3, dismissedStamp: null, doneStamp: null };
assert.equal(c.shouldShowCheckin(base), true, 'opted-in Sunday with meals shows');
assert.equal(c.shouldShowCheckin({ ...base, now: mon }), true, 'Monday shows');
assert.equal(c.shouldShowCheckin({ ...base, enabled: false }), false, 'default off hides');
assert.equal(c.shouldShowCheckin({ ...base, enabled: undefined }), false, 'unset = off');
assert.equal(c.shouldShowCheckin({ ...base, now: wed }), false, 'midweek hides');
assert.equal(c.shouldShowCheckin({ ...base, plannedCount: 0 }), false, 'nothing planned hides');
assert.equal(c.shouldShowCheckin({ ...base, dismissedStamp: '2026-12-21' }), false, 'dismissed this week hides');
assert.equal(c.shouldShowCheckin({ ...base, doneStamp: '2026-12-21' }), false, 'done this week hides');
assert.equal(c.shouldShowCheckin({ ...base, dismissedStamp: '2026-12-14' }), true, 'last week dismissal does not block');

assert.deepEqual(c.toggleId(undefined, 'a', true), ['a']);
assert.deepEqual(c.toggleId(['a'], 'a', true), ['a']);
assert.deepEqual(c.toggleId(['a', 'b'], 'a', false), ['b']);
const pool = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
assert.deepEqual(c.excludeNeverAgain(pool, ['b']).map(r => r.id), ['a', 'c']);
assert.deepEqual(c.excludeNeverAgain(pool, undefined), pool);

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/App.tsx', 'utf8');
assert.ok(app.includes('Weekly check-in'), 'opt-in toggle in My Account');
assert.ok(app.includes('excludeNeverAgain(recipes.filter'), 'Auto Fill respects never-again');
assert.ok(app.includes('<WeeklyCheckin'), 'rendered in planner');
const comp = readFileSync(root + 'src/components/WeeklyCheckin.tsx', 'utf8');
for (const s of ['Love it', 'Never again', 'Leftovers']) assert.ok(comp.includes(s), 'rating: ' + s);
assert.ok(!/randomUUID|structuredClone|allSettled/.test(comp), 'old-WebView safe');
console.log('test-checkin: all checks pass');
