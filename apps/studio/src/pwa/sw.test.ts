import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

type Listener = (event: unknown) => void;
interface FakeRequest {
  url: string;
  method: string;
  mode: string;
}

const origin = 'https://studio.example';
const html = (body: string) =>
  new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } });
const key = (request: FakeRequest | string) =>
  typeof request === 'string' ? new URL(request, origin).href : request.url;

/** Runs public/sw.js (tests run in apps/studio) with a fake browser around it. */
function startWorker(bodies: Record<string, string> = {}) {
  const listeners = new Map<string, Listener>();
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return {
      match: async (request: FakeRequest | string) => store.get(key(request))?.clone(),
      put: async (request: FakeRequest | string, response: Response) =>
        void store.set(key(request), response),
      addAll: async (urls: string[]) =>
        urls.forEach((url) => store.set(key(url), new Response(bodies[url] ?? url))),
      keys: async () => [...store.keys()],
      delete: async (url: string) => store.delete(url),
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const fetch = vi.fn<(request: FakeRequest) => Promise<Response>>();
  const self = {
    location: { origin },
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  };
  const code = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
  new Function('self', 'caches', 'fetch', code)(self, caches, fetch);

  const lifecycle = async (type: 'install' | 'activate') => {
    let done: Promise<unknown> = Promise.resolve();
    listeners.get(type)!({ waitUntil: (promise: Promise<unknown>) => (done = promise) });
    await done;
  };
  /** The answer of the worker, or null when it leaves the request to the browser. */
  const request = async (path: string, init: Partial<FakeRequest> = {}) => {
    let answer = null as Promise<Response> | null;
    listeners.get('fetch')!({
      request: { url: new URL(path, origin).href, method: 'GET', mode: 'cors', ...init },
      respondWith: (response: Promise<Response>) => (answer = response),
    });
    return answer;
  };
  return { stores, fetch, lifecycle, request, self };
}

describe('the service worker of the studio', () => {
  it('keeps the shell when installed and clears caches of older versions', async () => {
    const worker = startWorker({
      '/index.html':
        '<script type="module" src="/assets/index-abc.js"></script>' +
        '<link rel="stylesheet" href="/assets/index-def.css">',
    });
    await worker.lifecycle('install');
    expect([...worker.stores.get('ssb-shell-v1')!.keys()]).toContain(`${origin}/index.html`);
    // The files the app starts with, so it opens without a connection after the first visit.
    expect([...worker.stores.get('ssb-assets-v1')!.keys()]).toEqual([
      `${origin}/assets/index-abc.js`,
      `${origin}/assets/index-def.css`,
    ]);
    worker.stores.set('ssb-shell-v0', new Map());
    worker.stores.set('someone-else', new Map());
    await worker.lifecycle('activate');
    expect([...worker.stores.keys()].sort()).toEqual([
      'someone-else',
      'ssb-assets-v1',
      'ssb-shell-v1',
    ]);
    expect(worker.self.clients.claim).toHaveBeenCalled();
  });

  it('opens pages from the network, and the last copy of the app without one', async () => {
    const worker = startWorker();
    worker.fetch.mockResolvedValueOnce(html('new app'));
    expect(await (await worker.request('/projects', { mode: 'navigate' }))!.text()).toBe('new app');

    worker.fetch.mockRejectedValueOnce(new TypeError('offline'));
    expect(await (await worker.request('/p/1/edit', { mode: 'navigate' }))!.text()).toBe('new app');
  });

  it('leaves robots.txt, the sitemap and other files to the browser', async () => {
    const worker = startWorker();
    for (const path of ['/robots.txt', '/sitemap.xml', '/og-image.jpg', '/manifest.webmanifest']) {
      expect(await worker.request(path, { mode: 'navigate' })).toBeNull();
    }
    expect(worker.fetch).not.toHaveBeenCalled();
  });

  it('keeps only a page of the app as the copy for working offline', async () => {
    const worker = startWorker();
    worker.fetch.mockResolvedValueOnce(html('the app'));
    await (await worker.request('/help', { mode: 'navigate' }))!.text();
    // A page that is not HTML (an error from a proxy, say) does not replace the app.
    worker.fetch.mockResolvedValueOnce(new Response('{"down":true}', { status: 200 }));
    await (await worker.request('/projects', { mode: 'navigate' }))!.text();

    worker.fetch.mockRejectedValueOnce(new TypeError('offline'));
    expect(await (await worker.request('/help', { mode: 'navigate' }))!.text()).toBe('the app');
  });

  it('takes the files with a hash from the cache once it has them', async () => {
    const worker = startWorker();
    worker.fetch.mockResolvedValue(new Response('code'));
    await (await worker.request('/assets/index-abc.js'))!.text();
    expect(await (await worker.request('/assets/index-abc.js'))!.text()).toBe('code');
    expect(worker.fetch).toHaveBeenCalledOnce();
  });

  it('leaves the data, other sites and changes to the browser', async () => {
    const worker = startWorker();
    expect(await worker.request('/api/projects')).toBeNull();
    expect(await worker.request('/media/a.webp')).toBeNull();
    expect(await worker.request('https://other.example/x.js')).toBeNull();
    expect(await worker.request('/assets/a.js', { method: 'POST' })).toBeNull();
    expect(await worker.request('/vision/hand_landmarker.task')).toBeNull();
  });
});
