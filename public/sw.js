// Piper service worker (mypiperapp.com, root scope).
// Safety rules:
// - Navigations: network first (new deploys show immediately), cached shell
//   only as an offline fallback.
// - Hashed build assets (/assets/*-<hash>.*): cache first; the hash makes
//   them immutable, and a new deploy references new names.
// - Icons/logo/manifest: stale-while-revalidate.
// - NEVER cache: non-GET, cross-origin (Firebase, Worker API, Cloudinary,
//   recipe sites), /api/ paths, range requests, or anything with a query
//   string. User data is never stored by this worker.
// Bump CACHE_VERSION whenever this file's caching behavior changes; old
// caches are deleted on activate.
const CACHE_VERSION = 'v20261225-1';
const SHELL_CACHE = 'piper-shell-' + CACHE_VERSION;
const ASSET_CACHE = 'piper-assets-' + CACHE_VERSION;
const SHELL = ['/', '/index.html', '/manifest.webmanifest',
  '/icons/piper-icon-192.png', '/icons/piper-icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => Promise.all(SHELL.map(url => cache.add(url).catch(() => {}))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = [SHELL_CACHE, ASSET_CACHE];
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => keep.indexOf(key) === -1).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function isHashedAsset(pathname) {
  return pathname.indexOf('/assets/') === 0 && /-[A-Za-z0-9_-]{6,}\./.test(pathname);
}

function isStaticShellFile(pathname) {
  return pathname.indexOf('/icons/') === 0
    || pathname === '/piper-logo.png'
    || pathname === '/manifest.webmanifest'
    || pathname === '/favicon.ico';
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.headers.get('range')) return;
  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.search) return;
  if (url.pathname.indexOf('/api/') === 0) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request, { cache: 'no-store' });
        if (fresh && fresh.ok) {
          const copy = fresh.clone();
          caches.open(SHELL_CACHE).then(cache => cache.put('/index.html', copy)).catch(() => {});
        }
        return fresh;
      } catch (e) {
        return (await caches.match('/index.html')) || (await caches.match('/')) || Response.error();
      }
    })());
    return;
  }

  if (isHashedAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then(hit => hit || fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(ASSET_CACHE).then(cache => cache.put(request, copy)).catch(() => {});
        }
        return response;
      }))
    );
    return;
  }

  if (isStaticShellFile(url.pathname)) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async cache => {
        const hit = await cache.match(request);
        const refresh = fetch(request).then(response => {
          if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
          return response;
        }).catch(() => hit);
        return hit || refresh;
      })
    );
    return;
  }
  // Everything else same-origin: network only, never cached.
});
