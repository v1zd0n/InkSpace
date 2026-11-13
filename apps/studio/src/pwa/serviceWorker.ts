/**
 * Registers the studio's service worker (public/sw.js), which keeps the shell of the app. Only
 * the production build calls it (main.tsx): in development the mock API has the service worker.
 * After the page has loaded, so it never slows the first visit. Returns whether it will register.
 */
export function registerServiceWorker(
  nav: Pick<Navigator, 'serviceWorker'> = navigator,
  win: Pick<Window, 'addEventListener'> & { document: Pick<Document, 'readyState'> } = window,
): boolean {
  if (!('serviceWorker' in nav) || !nav.serviceWorker) return false;
  const register = () => {
    nav.serviceWorker
      .register('/sw.js')
      .then(() => nav.serviceWorker.ready)
      .then(() => keepLoadedAssets())
      // Without it the studio works as before; nothing to tell anyone.
      .catch(() => undefined);
  };
  if (win.document.readyState === 'complete') register();
  else win.addEventListener('load', register, { once: true });
  return true;
}

/** The cache of the files with a hash in their name; the same name in public/sw.js. */
export const assetCache = 'ssb-assets-v1';

/**
 * On the first visit the page loads its code before the worker takes over, so the worker never
 * sees those files; the page puts them in the worker's cache itself, so the next start works
 * without a connection too. Returns how many files it found.
 */
export async function keepLoadedAssets(
  timing: Pick<Performance, 'getEntriesByType'> = performance,
  store: Pick<CacheStorage, 'open'> = caches,
  origin = window.location.origin,
): Promise<number> {
  const files = timing
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((name) => name.startsWith(`${origin}/assets/`));
  if (files.length === 0) return 0;
  const cache = await store.open(assetCache);
  await Promise.all(
    files.map(async (file) => {
      if (!(await cache.match(file, { ignoreVary: true }))) await cache.add(file);
    }),
  );
  return files.length;
}
