// Keeps a copy of the game on the device, so it opens quickly and works offline.
// Shows the saved copy at once and downloads a fresh one for next time.
const CACHE = 'nicanor-force-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

const isGameFile = (url) => url.origin === self.location.origin && !url.pathname.includes('/api/');

// The page sends the files it loaded before this worker was ready
self.addEventListener('message', (event) => {
  const files = (event.data?.files ?? []).filter((file) => isGameFile(new URL(file)));
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.allSettled(files.map(async (file) => {
    if (!(await cache.match(file))) await cache.add(file);
  }))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !isGameFile(url)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const download = async () => {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    };
    if (request.mode === 'navigate') {
      // Prefer the newest page, because it names the newest code
      try {
        return await download();
      } catch {
        return (await cache.match(request, { ignoreSearch: true })) ?? (await cache.match(self.registration.scope)) ?? Response.error();
      }
    }
    const saved = await cache.match(request);
    if (!saved) return download();
    event.waitUntil(download().catch(() => {}));
    return saved;
  })());
});
