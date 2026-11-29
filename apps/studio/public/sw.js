/*
 * The studio's service worker: only in the production build (src/pwa/serviceWorker.ts registers
 * it; in development the mock API has the service worker). It keeps the shell of the app, so the
 * studio opens like an installed program and, without a connection, shows its own page that
 * says so instead of the browser's error. It never keeps the data: the API, the pictures and
 * other sites always come from the network (the projects themselves wait in IndexedDB).
 *
 *   pages        network first, the last copy of the app when there is no network
 *                (only pages of the app: robots.txt, sitemap.xml and other files opened in
 *                the address bar are left to the browser, and never kept as the app)
 *   /assets/*    files with a hash in their name never change: from the cache, else the network
 *   everything else as the browser would do it alone
 *
 * Tested in src/pwa/sw.test.ts.
 */
const shellCache = 'ssb-shell-v1';
// The same name in src/pwa/serviceWorker.ts, which adds what the first visit loaded.
const assetCache = 'ssb-assets-v1';
const shellPage = '/index.html';
const kept = [shellPage, '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png'];
// Old builds leave their files behind; the oldest go first above this number.
const maxAssets = 300;
// Files that can be opened in the address bar but are not pages of the app.
const fileName = /\.(?:xml|txt|json|webmanifest|ico|png|jpe?g|webp|gif|svg|pdf|js|css)$/i;

/** How a request is answered: 'shell', 'asset', or null for the browser's own way. */
function strategy(request, origin) {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  if (url.origin !== origin) return null;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) return null;
  if (request.mode === 'navigate') return fileName.test(url.pathname) ? null : 'shell';
  if (url.pathname.startsWith('/assets/')) return 'asset';
  return null;
}

async function trim(cache, max) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((key) => cache.delete(key)));
}

async function page(request) {
  const cache = await caches.open(shellCache);
  try {
    const response = await fetch(request);
    const html = (response.headers.get('content-type') ?? '').includes('text/html');
    if (response.ok && html) await cache.put(shellPage, response.clone());
    return response;
  } catch (error) {
    const copy = await cache.match(shellPage);
    if (copy) return copy;
    throw error;
  }
}

async function asset(request) {
  const cache = await caches.open(assetCache);
  // A file with a hash in its name is the same for every page, whatever `Vary: Origin` says.
  const copy = await cache.match(request, { ignoreVary: true });
  if (copy) return copy;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    await trim(cache, maxAssets);
  }
  return response;
}

/** The shell and the files the page of the app starts with (named in its index.html). */
async function keepShell() {
  const cache = await caches.open(shellCache);
  await cache.addAll(kept);
  const copy = await cache.match(shellPage);
  const html = copy ? await copy.text() : '';
  const files = [...new Set(html.match(/\/assets\/[^"'\s>]+/g) ?? [])];
  if (files.length > 0) await (await caches.open(assetCache)).addAll(files);
}

self.addEventListener('install', (event) => {
  event.waitUntil(keepShell());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('ssb-') && name !== shellCache && name !== assetCache)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const how = strategy(event.request, self.location.origin);
  if (how === 'shell') event.respondWith(page(event.request));
  else if (how === 'asset') event.respondWith(asset(event.request));
});
