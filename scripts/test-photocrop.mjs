// Recipe photo crop/rotate math (Brandon, 2026-12-27 cookbook photo).
// Run: node scripts/test-photocrop.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';
const load = compileLibs(['photoCrop.ts']);
const { aspectCropRect, aspectCropLayout, panAspectCrop, normalizeRotation, rotatedDims } = await load('photoCrop.js');
const near=(a,b,m)=>assert.ok(Math.abs(a-b)<0.01,`${m}: ${a} != ${b}`);

// Landscape photo into 3:2 at zoom 1: full height, centered width crop.
let r=aspectCropRect(1600,1200,1.5,50,50,1);
// 1600x1200 is 4:3 < 3:2, so width full, height = 1600/1.5.
near(r.sw,1600,'width full'); near(r.sh,1600/1.5,'height from aspect'); near(r.sx,0,'sx'); near(r.sy,(1200-1600/1.5)/2,'sy centered');
// Wide photo: height full.
r=aspectCropRect(2000,1000,1.5,0,50,1); near(r.sh,1000,'wide sh'); near(r.sw,1500,'wide sw'); near(r.sx,0,'left');
r=aspectCropRect(2000,1000,1.5,100,50,1); near(r.sx,500,'right edge');
// Zoom shrinks window, stays in bounds at extremes.
r=aspectCropRect(2000,1000,1.5,100,100,2); near(r.sw,750,'zoom sw'); near(r.sh,500,'zoom sh');
assert.ok(r.sx+r.sw<=2000.01&&r.sy+r.sh<=1000.01,'in bounds');
// Square + original aspect.
r=aspectCropRect(1200,1600,1,50,50,1); near(r.sw,1200,'sq sw'); near(r.sh,1200,'sq sh'); near(r.sy,200,'sq sy');
r=aspectCropRect(1200,1600,1200/1600,50,50,1); near(r.sw,1200,'orig sw'); near(r.sh,1600,'orig sh');
// Layout: crop window exactly fills frame (offsets <=0, sizes >=100).
for(const [w,h,a,z] of [[1600,1200,1.5,1],[2000,1000,1,2],[900,1600,16/9,1.5],[1200,1200,4/3,3]]){
  const l=aspectCropLayout(w,h,a,50,50,z);
  assert.ok(l.widthPct>=99.99&&l.heightPct>=99.99,'covers frame');
  assert.ok(l.leftPct<=0&&l.topPct<=0,'offsets negative');
  near(l.leftPct,-(l.widthPct-100)/2,'centered x'); near(l.topPct,-(l.heightPct-100)/2,'centered y');
}
// Pan follows pointer, clamps, no-overflow axis unchanged.
let p=panAspectCrop(2000,1000,1.5,50,50,1,-100,0,300); // drag left -> x increases
assert.ok(p.x>50,'drag left moves crop right'); near(p.y,50,'no y overflow at zoom1 wide');
p=panAspectCrop(2000,1000,1.5,50,50,1,10000,0,300); near(p.x,0,'clamp 0');
p=panAspectCrop(2000,1000,1.5,50,50,1,-10000,0,300); near(p.x,100,'clamp 100');
// Rotation.
assert.equal(normalizeRotation(90),90); assert.equal(normalizeRotation(-90),270);
assert.equal(normalizeRotation(450),90); assert.equal(normalizeRotation(180),180);
assert.deepEqual(rotatedDims(1600,1200,90),{w:1200,h:1600});
assert.deepEqual(rotatedDims(1600,1200,-90),{w:1200,h:1600});
assert.deepEqual(rotatedDims(1600,1200,180),{w:1600,h:1200});
// Wiring: editor opens cropper on upload + existing photo, cancel keeps original.
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
assert.ok(app.includes('RecipePhotoCropper'),'cropper exists');
assert.ok(app.includes('Crop / rotate photo'),'editor button');
assert.ok(app.includes('setCropSrc(data)'),'upload opens cropper');
assert.ok(app.includes("cancel={()=>setCropSrc('')}"),'cancel only closes');
assert.ok(app.includes('Use full photo (no crop)'),'uncropped escape hatch');
assert.ok(app.includes('Rotate left')&&app.includes('Rotate right'),'rotate buttons');
console.log('photocrop: all pass');
