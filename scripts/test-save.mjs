// Recipe save-loss regression: async snapshots must never wipe a new save.
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';
const load = compileLibs(['recipeMerge.ts']);
const {  mergeCloudRecipes, mergeHydrated  } = await load('recipeMerge.js');
const cloud=[{id:'a',title:'Old',updatedAt:100},{id:'b',title:'Older',updatedAt:100}];
// mom adds a recipe before cloud load finishes / before sync: local-only survives
let merged=mergeCloudRecipes(cloud,[...cloud,{id:'new1',title:'Mom new',savedAt:200}]);
assert.deepEqual(merged.map(r=>r.id),['new1','a','b']);
// seeds do not resurrect
merged=mergeCloudRecipes(cloud,[{id:'r1',title:'Seed'}]);
assert.deepEqual(merged.map(r=>r.id),['a','b']);
// locally newer edit wins; older local does not clobber cloud
merged=mergeCloudRecipes(cloud,[{id:'a',title:'Edited',savedAt:300},{id:'b',title:'Stale',savedAt:50}]);
assert.equal(merged.find(r=>r.id==='a').title,'Edited');
assert.equal(merged.find(r=>r.id==='b').title,'Older');
// photo hydration fills image, keeps recipes added meanwhile
const cur=[{id:'new1',title:'Mom new',image:''},{id:'a',title:'Old',image:''}];
const hyd=[{id:'a',title:'Old',image:'data:x'}];
const out=mergeHydrated(cur,hyd);
assert.deepEqual(out.map(r=>r.id),['new1','a']);
assert.equal(out[1].image,'data:x');
console.log('save tests: all passed');
