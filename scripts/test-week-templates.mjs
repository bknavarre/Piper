// Save-a-good-week templates + voice search helpers.
// Run: node scripts/test-week-templates.mjs
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';
const load = compileLibs(['weekTemplates.ts', 'mealAssign.ts', 'voiceSearch.ts']);
const { captureWeek, applyWeek, upsertTemplate, cleanTemplates, templateMealCount, weekHasMeals } = await load('weekTemplates.js');
const { recognitionCtor, voiceSupported, voiceLocale, mergeTranscript, voiceErrorMessage } = await load('voiceSearch.js');

const plan = {
  'w0:Mon:Dinner': ['tacos'], 'w0:Tue:Dinner': ['soup'], 'w0:Fri:Dinner': ['Leftovers'],
  'w1:Mon:Dinner': ['pasta'],
};
const assign = { 'w0:Mon': { cook: 'Brandon', cleanup: 'Lisa' }, 'w1:Tue': { cook: 'Lisa' } };

const t = captureWeek(plan, assign, 'w0', '  Our   usual week ', 'tpl1', 123);
assert.equal(t.name, 'Our usual week');
assert.deepEqual(t.meals, { 'Mon:Dinner': ['tacos'], 'Tue:Dinner': ['soup'], 'Fri:Dinner': ['Leftovers'] });
assert.deepEqual(t.assign, { Mon: { cook: 'Brandon', cleanup: 'Lisa' } });
assert.equal(templateMealCount(t), 3);
assert.equal(weekHasMeals(plan, 'w0'), true);
assert.equal(weekHasMeals(plan, 'w2'), false);

// Apply to w2: fills meals + assignments, other weeks untouched, inputs unmutated
const applied = applyWeek(plan, assign, t, 'w2');
assert.deepEqual(applied.plan['w2:Mon:Dinner'], ['tacos']);
assert.deepEqual(applied.plan['w1:Mon:Dinner'], ['pasta']);
assert.deepEqual(applied.assign['w2:Mon'], { cook: 'Brandon', cleanup: 'Lisa' });
assert.deepEqual(applied.assign['w1:Tue'], { cook: 'Lisa' });
assert.equal(plan['w2:Mon:Dinner'], undefined);

// Applying over a planned week replaces that week only (empty slots clear)
const over = applyWeek({ 'w0:Wed:Dinner': ['old'], 'w0:Mon:Dinner': ['older'], 'w3:Mon:Dinner': ['keep'] },
  { 'w0:Wed': { cook: 'X' } }, t, 'w0');
assert.equal(over.plan['w0:Wed:Dinner'], undefined);
assert.deepEqual(over.plan['w0:Mon:Dinner'], ['tacos']);
assert.deepEqual(over.plan['w3:Mon:Dinner'], ['keep']);
assert.equal(over.assign['w0:Wed'], undefined);

// Upsert: same name replaces in place, keeps id, no duplicates
let list = upsertTemplate([], t);
list = upsertTemplate(list, { ...t, id: 'other', name: 'our usual WEEK', meals: { 'Mon:Dinner': ['new'] } });
assert.equal(list.length, 1);
assert.equal(list[0].id, 'tpl1');
assert.deepEqual(list[0].meals, { 'Mon:Dinner': ['new'] });

// Clean untrusted cloud/local data
assert.deepEqual(cleanTemplates(null), []);
assert.deepEqual(cleanTemplates('junk'), []);
const cleaned = cleanTemplates([
  { id: 'a', name: ' Good ', createdAt: 5, meals: { 'Mon:Dinner': ['x', 7, ''], 'Bad:Day': ['y'] }, assign: { Mon: { cook: ' A ' }, Funday: { cook: 'B' } } },
  { name: 'no id' }, null, { id: 'b', name: '' },
]);
assert.equal(cleaned.length, 1);
assert.deepEqual(cleaned[0].meals, { 'Mon:Dinner': ['x'] });
assert.deepEqual(cleaned[0].assign, { Mon: { cook: 'A' } });

// Voice helpers
assert.equal(recognitionCtor({}), null);
assert.equal(voiceSupported({}), false);
class Fake {}
assert.equal(recognitionCtor({ webkitSpeechRecognition: Fake }), Fake);
assert.equal(voiceLocale('es'), 'es-ES');
assert.equal(voiceLocale('en'), 'en-US');
assert.equal(mergeTranscript('', ' chicken  soup '), 'chicken soup');
assert.equal(mergeTranscript('chicken', 'soup'), 'chicken soup');
assert.equal(mergeTranscript('chicken', ''), 'chicken');
assert.ok(voiceErrorMessage('not-allowed').includes('blocked'));
assert.ok(voiceErrorMessage('no-speech').includes("Didn't hear"));
assert.equal(voiceErrorMessage('aborted'), '');

console.log('test-week-templates: all checks pass');
