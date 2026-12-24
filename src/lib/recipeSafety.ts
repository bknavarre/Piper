/* Recipe-loss safety net (2026-12-24 audit).
   Sign-out must never lose a recipe: anything not yet confirmed in the
   cloud is stashed on-device under the account's uid before the local
   view is cleared, and merged back on the next sign-in to that account.
   Account switch: the previous account's local recipes are stashed for
   that account, never merged into (or uploaded to) the new account. */
import type { MergeRecipe } from './recipeMerge';

const SEED = /^r\d+$|^web\d+$/;
export const stashKey = (uid: string) => `piper.unsynced.${uid}`;
export const OWNER_KEY = 'piper.recipes.owner';

/** Recipes the cloud has not confirmed: unknown id, or content changed
    since last confirmed sync. Unedited seeds are never stashed. */
export function unsyncedRecipes<T extends MergeRecipe>(
  recipes: T[],
  knownHashes: Map<string, string>,
  fingerprint: (r: T) => string
): T[] {
  return recipes.filter(r =>
    (!SEED.test(r.id) || (r.updatedAt || 0) > 0 || (r.savedAt || 0) > 0) &&
    knownHashes.get(r.id) !== fingerprint(r)
  );
}

export function readStash<T extends MergeRecipe>(uid: string): T[] {
  try {
    const v = JSON.parse(localStorage.getItem(stashKey(uid)) || '[]');
    return Array.isArray(v) ? v.filter(r => r && typeof r.id === 'string') : [];
  } catch { return []; }
}

/** Merge into any existing stash (newest copy of each id wins). */
export function writeStash<T extends MergeRecipe>(uid: string, recipes: T[]): void {
  if (!recipes.length) return;
  const byId = new Map<string, T>();
  for (const r of [...readStash<T>(uid), ...recipes]) {
    const prev = byId.get(r.id);
    const t = (x?: T) => Math.max(x?.savedAt || 0, x?.updatedAt || 0);
    if (!prev || t(r) >= t(prev)) byId.set(r.id, r);
  }
  try {
    const safe = [...byId.values()].map(r => ({
      ...r,
      image: typeof r.image === 'string' && r.image.startsWith('data:') ? '' : r.image,
    }));
    localStorage.setItem(stashKey(uid), JSON.stringify(safe));
  } catch { /* quota: flush-before-signout is the primary guard */ }
}

export function clearStash(uid: string): void {
  try { localStorage.removeItem(stashKey(uid)); } catch { /* noop */ }
}

/** Which local recipes may merge into this sign-in?
    - Same account or guest local data: merge (guest -> account keeps recipes).
    - A different account's local data: merge none of it; caller stashes it
      under the previous owner so it returns when they sign back in. */
export function localForSignIn<T extends MergeRecipe>(
  local: T[],
  owner: string | null,
  uid: string
): { merge: T[]; stashForOwner: T[] } {
  if (!owner || owner === 'guest' || owner === uid) return { merge: local, stashForOwner: [] };
  return {
    merge: [],
    stashForOwner: local.filter(r => !SEED.test(r.id) || (r.updatedAt || 0) > 0 || (r.savedAt || 0) > 0),
  };
}
