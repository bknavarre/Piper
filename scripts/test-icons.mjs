// Hosting/pantry/recipes icons (Brandon 2026-12-29: turkey not loved, pantry
// box fallback, Recipes tab home icon -> open cookbook).
// Run: node scripts/test-icons.mjs
import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const hosting = readFileSync(new URL('../src/components/HostingMenu.tsx', import.meta.url), 'utf8');
assert.ok(!existsSync(new URL('../src/components/TurkeyIcon.tsx', import.meta.url)), 'turkey icon removed');
assert.ok(!app.includes('TurkeyIcon') && !hosting.includes('TurkeyIcon'), 'no turkey refs');
assert.ok(app.includes("['pantry',<PantryIcon/>,'Pantry']"), 'pantry tab uses PantryIcon, not Package box');
assert.ok(app.includes('<HostingIcon className="ui-icon"/> Hosting?'), 'hosting entry uses cloche');
assert.ok(hosting.includes('<HostingIcon className="ui-icon"/>'), 'hosting modal uses cloche');
for (const f of ['HostingIcon', 'PantryIcon']) {
  const src = readFileSync(new URL(`../src/components/${f}.tsx`, import.meta.url), 'utf8');
  assert.ok(src.includes('viewBox="0 0 24 24"') && src.includes('strokeWidth="2"'), `${f} Lucide geometry`);
  assert.ok(src.includes('aria-hidden="true"'), `${f} decorative`);
}
assert.ok(app.includes("['recipes',<BookOpen/>,'Recipes']"), 'recipes tab uses open cookbook, not Home');
assert.ok(app.includes("{icon:<BookOpen/>,tab:'Recipes'"), 'tour slide recipes icon matches tab');
assert.ok(app.includes("['Recipes',<BookOpen/>]") && app.includes("['Pantry',<PantryIcon/>]"), 'tour mini-nav matches real tabs');
console.log('test-icons ok');
