/* global self, caches, Request, Response, URL, BUILD_VERSION, APP_SHELL, APP_FILES */

const cachePrefix = 'notick-app-';
const cacheName = cachePrefix + BUILD_VERSION;
const shellPath = '/index.html';
const files = new Set(APP_FILES);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      try {
        await Promise.all(
          APP_FILES.map(async (path) => {
            const response = await self.fetch(new Request(path, { cache: 'reload' }));
            const mime = response.headers.get('Content-Type') ?? '';
            if (!response.ok || mime.includes('text/html'))
              throw new Error('Could not cache app file ' + path);
            await cache.put(path, response);
          }),
        );
        await cache.put(
          shellPath,
          new Response(APP_SHELL, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
        );
      } catch (error) {
        await caches.delete(cacheName);
        throw error;
      }
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter(
        (name) => name.startsWith(cachePrefix) && name !== cacheName,
      );
      // Keep one previous build for tabs that opened while the worker was switching.
      await Promise.all(old.slice(0, -1).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'apply-update' || !event.ports[0]) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const canUpdate = windows.every((client) => client.id === event.source?.id);
      event.ports[0].postMessage(canUpdate);
      if (canUpdate) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (
    request.mode === 'navigate' &&
    (['', '/index.html', '/settings', '/trash'].includes(path.replace(/\/$/, '')) ||
      /^\/(note|folder)\/[^/]+\/?$/.test(path))
  ) {
    event.respondWith(
      caches.match(shellPath, { cacheName }).then((response) => response ?? self.fetch(request)),
    );
  } else if (files.has(path)) {
    event.respondWith(
      caches.match(path, { cacheName }).then((response) => response ?? self.fetch(request)),
    );
  } else if (path.startsWith('/assets/')) {
    event.respondWith(
      (async () => {
        for (const name of (await caches.keys()).reverse()) {
          if (!name.startsWith(cachePrefix) || name === cacheName) continue;
          const response = await caches.match(path, { cacheName: name });
          if (response) return response;
        }
        return self.fetch(request);
      })(),
    );
  }
});
