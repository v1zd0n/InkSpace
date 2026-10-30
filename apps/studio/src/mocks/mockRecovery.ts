/**
 * The dev server's answer to an API request that reached it: the mock API's service worker let
 * the request through. Vite serves it only during `vite dev` (vite.config.ts).
 */
export const mockMissingHeader = 'x-ssb-mock-missing';

/** Whether a request is for the API of this origin (`/api/…`). */
export function isApiRequest(url: string, origin: string): boolean {
  const target = new URL(url, origin);
  return target.origin === origin && target.pathname.startsWith('/api/');
}

/**
 * A fetch that brings the mock API back when it was lost, and asks again once.
 *
 * MSW keeps the pages it mocks for in the service worker's memory. The browser stops an idle
 * worker (a tab left in the background slows MSW's keep-alive timer down), and the one it starts
 * again lets every request through to the dev server: the studio then got a 404 or an HTML page
 * instead of an answer. `reactivate` registers the page with the worker again; concurrent
 * requests share one reactivation.
 */
export function recoveringFetch(
  fetchFromNetwork: typeof fetch,
  reactivate: () => Promise<void>,
  origin: string,
): typeof fetch {
  let reactivating: Promise<void> | null = null;
  return async (input, init) => {
    const request = new Request(input, init);
    if (!isApiRequest(request.url, origin)) return fetchFromNetwork(request);
    const again = request.clone();
    const response = await fetchFromNetwork(request);
    if (!response.headers.has(mockMissingHeader)) return response;
    reactivating ??= reactivate().finally(() => {
      reactivating = null;
    });
    try {
      await reactivating;
    } catch {
      return response;
    }
    return fetchFromNetwork(again);
  };
}
