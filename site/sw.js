// __FILES__ and __BUILD__ are filled in by scripts/build.js.
const BUILD = '__BUILD__';
const FILES = ['__FILES__'];
const CACHE = `split-${BUILD}`;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // The build number in the address gets past GitHub Pages' ten-minute cache,
    // so an update can never store the previous version's files.
    await Promise.all(FILES.map(async (f) => {
      const r = await fetch(`${f}?v=${BUILD}`, { cache: 'reload' });
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      await cache.put(new URL(f, self.registration.scope).href, r);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('split-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request.mode === 'navigate' ? self.registration.scope : `${url.origin}${url.pathname}`);
    return hit || fetch(e.request);
  })());
});
