/* Cache only this application's shell, never API responses or cross-origin requests. */
const CACHE_PREFIX = 'moy-stol-shell-';
const CACHE_NAME = CACHE_PREFIX + 'v4';
const BASE = new URL('./', self.location.href);

async function cacheResponse(request, response) {
  // Do not persist redirects, authentication pages or errors as the offline app.
  if (!response || !response.ok || response.redirected || response.type === 'opaque') return;
  if (request.mode === 'navigate' && !(response.headers.get('content-type') || '').includes('text/html')) return;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(request.mode === 'navigate' ? BASE.href : request, response.clone());
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'design.css', 'extensions.js'].map(async path => {
      try { const req = new Request(new URL(path, BASE)); const response = await fetch(req); if (response.ok && !response.redirected) await cache.put(req, response); } catch (_) {}
    }));
    try { const req = new Request(BASE.href); const response = await fetch(req); await cacheResponse(req, response); } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== BASE.origin || !url.pathname.startsWith(BASE.pathname)) return;
  // The application only contains these static assets; exclude arbitrary private paths.
  const isShell = request.mode === 'navigate' && (url.pathname === BASE.pathname || url.pathname === BASE.pathname + 'index.html');
  const isAsset = /\/(?:manifest\.webmanifest|icon-(?:180|192|512)\.png|design\.css|extensions\.js)$/.test(url.pathname);
  if (!isShell && !isAsset) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      await cacheResponse(request, response).catch(() => {});
      return response;
    } catch (_) {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(isShell ? BASE.href : request);
      return cached || new Response('Нет сети. Сначала откройте приложение с подключением к интернету.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
