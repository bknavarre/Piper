// Recipe-loss safety: mom scenario, sign-out/sign-in, account switch, sync failure.
// Run: npx tsc src/lib/recipeMerge.ts src/lib/recipeSafety.ts --outDir /tmp/piper-test --module nodenext --target es2022 --moduleResolution nodenext --skipLibCheck
// (recipeSafety imports recipeMerge type-only; adjust import path if needed) then node scripts/test-safety.mjs
import assert from 'node:assert';
globalThis.localStorage = (() => { let m = new Map(); return {
  getItem: k => m.has(k) ? m.get(k) : null,
  setItem: (k, v) => m.set(k, String(v)),
  removeItem: k => m.delete(k),
}; })();
const { mergeCloudRecipes } = await import('/tmp/piper-test/recipeMerge.js');
const { unsyncedRecipes, readStash, writeStash, clearStash, localForSignIn } = await import('/tmp/piper-test/recipeSafety.js');
const fp = r => JSON.stringify({ id: r.id, title: r.title });

// MOM: recipe saved before cloud load finishes survives merge
let merged = mergeCloudRecipes([{ id: 'a', title: 'Old', updatedAt: 100 }],
  [{ id: 'a', title: 'Old', updatedAt: 100 }, { id: 'new1', title: 'Mom new', savedAt: 200 }]);
assert.deepEqual(merged.map(r => r.id), ['new1', 'a']);

// SIGN-OUT within sync window / sync failure: unconfirmed recipe is stashed
const hashes = new Map([['a', fp({ id: 'a', title: 'Old' })]]);
const local = [{ id: 'a', title: 'Old' }, { id: 'new1', title: 'Just saved', savedAt: 300 }, { id: 'r1', title: 'Seed' }];
const pending = unsyncedRecipes(local, hashes, fp);
assert.deepEqual(pending.map(r => r.id), ['new1']); // seed not stashed, confirmed not stashed
writeStash('uid-mom', pending);
// local view cleared on sign-out; sign back in: cloud (without new1) + stash restores it
merged = mergeCloudRecipes([{ id: 'a', title: 'Old', updatedAt: 100 }], readStash('uid-mom'));
assert.deepEqual(merged.map(r => r.id).sort(), ['a', 'new1']);
clearStash('uid-mom'); assert.deepEqual(readStash('uid-mom'), []);

// Edited-but-unsynced recipe also stashed; newest stash copy wins
writeStash('u1', [{ id: 'a', title: 'Edit 1', updatedAt: 10 }]);
writeStash('u1', [{ id: 'a', title: 'Edit 2', updatedAt: 20 }]);
assert.equal(readStash('u1')[0].title, 'Edit 2');

// ACCOUNT SWITCH: previous account's local recipes never merge into new account
let pick = localForSignIn(local, 'uid-mom', 'uid-other');
assert.deepEqual(pick.merge, []);
assert.deepEqual(pick.stashForOwner.map(r => r.id), ['a', 'new1']);
// ...and they are waiting when mom signs back in
writeStash('uid-mom', pick.stashForOwner);
assert.deepEqual(readStash('uid-mom').map(r => r.id).sort(), ['a', 'new1']);

// GUEST -> ACCOUNT: guest recipes merge in (kept, uploaded)
pick = localForSignIn(local, 'guest', 'uid-mom');
assert.equal(pick.merge.length, 3); assert.deepEqual(pick.stashForOwner, []);
// SAME ACCOUNT re-sign-in: local merges
pick = localForSignIn(local, 'uid-mom', 'uid-mom');
assert.equal(pick.merge.length, 3);

console.log('safety tests: all passed');
