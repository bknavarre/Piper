/* Recipe save-loss guard.
   Bug (2026-12-23, Brandon's mom): a recipe added shortly after opening
   Piper could vanish on next launch. Three async paths replaced the whole
   recipe list with a stale snapshot: cloud load (setRecipes(cloudRecipes)),
   and both hydrateLocalPhotos resolutions. Anything saved while those were
   in flight — or saved locally but not yet synced (1.2s debounce, sync
   failure, app closed) — was overwritten by the older snapshot, then the
   overwrite itself synced/local-saved, making the loss permanent.
   Fix: never replace; merge. Local-only recipes survive a cloud load and
   sync up afterward. Tradeoff: a recipe deleted on another device while
   this device still holds it locally will reappear rather than a new
   recipe being lost — loss prevention wins. */
export type MergeRecipe = { id: string; savedAt?: number; updatedAt?: number; image?: string; [k: string]: unknown };
const SEED = /^r\d+$|^web\d+$/;

/** Cloud load: cloud is base; local-only (unsynced) recipes are kept on top;
    a locally-newer copy of the same recipe wins over the cloud copy. */
export function mergeCloudRecipes<T extends MergeRecipe>(cloud: T[], local: T[]): T[] {
  const cloudIds = new Set(cloud.map(r => r.id));
  const localById = new Map(local.map(r => [r.id, r]));
  const merged = cloud.map(c => {
    const l = localById.get(c.id);
    const lt=Math.max(l?.savedAt||0,l?.updatedAt||0),ct=Math.max(c.savedAt||0,c.updatedAt||0);return l&&lt>ct?l:c;
  });
  const unsynced = local.filter(r => !cloudIds.has(r.id) && (!SEED.test(r.id) || (r.updatedAt||0)>0 || (r.savedAt||0)>0));
  return [...unsynced, ...merged];
}

/** Photo hydration: only fill in images; never drop recipes added meanwhile. */
export function mergeHydrated<T extends MergeRecipe>(current: T[], hydrated: T[]): T[] {
  const img = new Map(hydrated.map(r => [r.id, r.image]));
  return current.map(r => (img.has(r.id) && img.get(r.id) && img.get(r.id) !== r.image ? { ...r, image: img.get(r.id) } : r));
}
