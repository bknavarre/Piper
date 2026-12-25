/* UX spec Phase 3: lightweight hash routing + history.
   Hash routes (#/recipes/:id) are deliberate: Capacitor serves the app
   from local files, where path routes would 404 on reload/deep link,
   while hash routes work identically on web, iOS and Android wrappers.
   Every tab, recipe detail and sheet pushes a real history entry, so
   browser Back and the Android system Back button close the topmost
   layer first (sheet -> detail -> tab -> exit). */
export type Route = {
  page: 'recipes' | 'planner' | 'grocery' | 'pantry' | 'discover' | 'prefs';
  recipeId?: string;
  mode?: 'cook' | 'edit';
  sheet?: 'add' | 'auth' | 'paywall';
};

const PAGES: Route['page'][] = ['recipes', 'planner', 'grocery', 'pantry', 'discover', 'prefs'];

export function buildHash(r: Route): string {
  const seg = r.page === 'prefs' ? 'settings' : r.page;
  let h = `#/${seg}`;
  if (r.recipeId) h += `/${encodeURIComponent(r.recipeId)}`;
  if (r.mode) h += `/${r.mode}`;
  if (r.sheet) h += `?sheet=${r.sheet}`;
  return h;
}

export function parseHash(hash: string): Route {
  const raw = (hash || '').replace(/^#\/?/, '');
  const [path, query] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const sheetParam = new URLSearchParams(query || '').get('sheet');
  const sheet = sheetParam === 'add' || sheetParam === 'auth' || sheetParam === 'paywall' ? sheetParam : undefined;
  const head = parts[0] === 'settings' ? 'prefs' : parts[0];
  const page = (PAGES as string[]).includes(head) ? (head as Route['page']) : 'recipes';
  const recipeId = parts[1] && parts[1] !== 'cook' && parts[1] !== 'edit' ? parts[1] : undefined;
  const mode = parts.includes('cook') ? 'cook' : parts.includes('edit') ? 'edit' : undefined;
  return { page, recipeId, mode, sheet };
}

export function currentRoute(): Route {
  try { return parseHash(window.location.hash); } catch { return { page: 'recipes' }; }
}

/* Push a history entry if the hash actually changed. `idx` in state lets
   the Android back handler know whether there is anywhere to go back to. */
export function pushRoute(r: Route): void {
  const h = buildHash(r);
  try {
    if (window.location.hash === h) return;
    const idx = ((window.history.state as any)?.idx ?? 0) + 1;
    window.history.pushState({ idx }, '', h);
  } catch { /* history unavailable (rare WebView) — state still works */ }
}

export function replaceRoute(r: Route): void {
  const h = buildHash(r);
  try {
    const idx = (window.history.state as any)?.idx ?? 0;
    window.history.replaceState({ idx }, '', h);
  } catch { /* ignore */ }
}

export function historyDepth(): number {
  try { return (window.history.state as any)?.idx ?? 0; } catch { return 0; }
}

/* Sheet-param helpers for overlays owned outside App state (paywall in
   ProProvider). They preserve the current page/detail hash and only
   add/replace/remove ?sheet=, so Back closes the overlay first. */
export function sheetParam(): string | null {
  try { return new URLSearchParams(window.location.hash.split('?')[1] || '').get('sheet'); }
  catch { return null; }
}
function hashWithSheet(sheet: string | null): string {
  const base = (window.location.hash || '#/recipes').split('?')[0];
  return sheet ? `${base}?sheet=${sheet}` : base;
}
export function pushSheet(sheet: string): void {
  try {
    const h = hashWithSheet(sheet);
    if (window.location.hash === h) return;
    const idx = ((window.history.state as any)?.idx ?? 0) + 1;
    window.history.pushState({ idx }, '', h);
  } catch { /* ignore */ }
}
export function replaceSheet(sheet: string | null): void {
  try {
    const idx = (window.history.state as any)?.idx ?? 0;
    window.history.replaceState({ idx }, '', hashWithSheet(sheet));
  } catch { /* ignore */ }
}

/* Overlay Back support (Android QA Build 3): screens that are local state
   (Favorites/All list, paste-import form, Shopping Mode, Grocery Import)
   push a ?sheet=<name> history entry when they open, so Android system
   Back / browser Back closes the topmost overlay first, exactly like the
   visible close control. Returns a close function that goes through
   history when our entry is current. */
import { useEffect, useRef } from 'react';
export function useBackClose(open: boolean, name: string, close: () => void): () => void {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    pushSheet(name);
    const onPop = () => { if (sheetParam() !== name) closeRef.current(); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [open, name]);
  return () => {
    if (sheetParam() === name && historyDepth() > 0) window.history.back();
    else { if (sheetParam() === name) replaceSheet(null); closeRef.current(); }
  };
}
