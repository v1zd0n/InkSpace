import { describe, expect, it } from 'vitest';

import {
  bundleSite,
  cloudflareSitesAdapter,
  MAX_BUNDLE_BYTES,
  removeCloudflareSite,
  unbundleSite,
} from './cloudflare.js';
import { DeployError } from './types.js';

interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: Uint8Array | null;
}

/** A stand-in for the sites Worker: keeps the bundles it is given, like KV. */
function fakeWorker(status?: number) {
  const calls: Call[] = [];
  const kept = new Map<string, Uint8Array>();
  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const method = init.method ?? 'GET';
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const body = init.body instanceof Uint8Array ? init.body : null;
    calls.push({ method, url, headers, body });
    if (status) return new Response(null, { status });
    if (headers.authorization !== 'Bearer test-token') return new Response(null, { status: 401 });
    const site = new URL(url).pathname.replace('/sites/', '');
    if (method === 'PUT' && body) kept.set(site, body);
    if (method === 'DELETE') kept.delete(site);
    return new Response(null, { status: 204 });
  };
  return { calls, kept, fetch: fetch as typeof globalThis.fetch };
}

const files = new Map<string, string | Uint8Array>([
  ['index.html', '<h1>Здравей</h1>'],
  ['za-nas/index.html', 'about'],
  ['media/logo.png', new Uint8Array([137, 80, 78, 71])],
]);

const options = {
  deployUrl: 'https://sites.example.workers.dev/',
  token: 'test-token',
  baseDomain: 'inkspace.app',
};

describe('bundleSite', () => {
  it('gives back exactly the files, text and bytes', () => {
    const back = unbundleSite(bundleSite(files));
    expect([...back.keys()]).toEqual(['index.html', 'za-nas/index.html', 'media/logo.png']);
    expect(new TextDecoder().decode(back.get('index.html'))).toBe('<h1>Здравей</h1>');
    expect([...back.get('media/logo.png')!]).toEqual([137, 80, 78, 71]);
  });

  it('starts with ISB1 and names each file with its content type', () => {
    const bundle = bundleSite(files);
    expect(new TextDecoder().decode(bundle.subarray(0, 4))).toBe('ISB1');
    const length = new DataView(bundle.buffer).getUint32(4);
    const header = JSON.parse(new TextDecoder().decode(bundle.subarray(8, 8 + length)));
    expect(header.files['media/logo.png'][2]).toBe('image/png');
    expect(header.files['index.html'][2]).toBe('text/html; charset=utf-8');
  });

  it('refuses something that is not a bundle', () => {
    expect(() => unbundleSite(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow();
  });
});

describe('cloudflareSitesAdapter', () => {
  it('puts the bundle to the Worker with the token and answers the subdomain', async () => {
    const worker = fakeWorker();
    const result = await cloudflareSitesAdapter({ ...options, fetch: worker.fetch }).deploy({
      site: 'pekarna',
      files,
    });
    expect(result).toMatchObject({
      adapter: 'cloudflare',
      url: 'https://pekarna.inkspace.app/',
      fileCount: 3,
    });
    expect(worker.calls).toHaveLength(1);
    expect(worker.calls[0]).toMatchObject({
      method: 'PUT',
      url: 'https://sites.example.workers.dev/sites/pekarna',
    });
    expect(unbundleSite(worker.kept.get('pekarna')!).size).toBe(3);
  });

  it('never reaches the Worker with a site without index.html or a bad name', async () => {
    const worker = fakeWorker();
    const adapter = cloudflareSitesAdapter({ ...options, fetch: worker.fetch });
    await expect(
      adapter.deploy({ site: 'pekarna', files: new Map([['a.html', 'x']]) }),
    ).rejects.toMatchObject({ code: 'no_index' });
    await expect(adapter.deploy({ site: 'www', files })).rejects.toMatchObject({
      code: 'bad_site_name',
    });
    expect(worker.calls).toHaveLength(0);
  });

  it('reports a refused token, a failing Worker and no network', async () => {
    const deploy = (fetch: typeof globalThis.fetch, token = 'test-token') =>
      cloudflareSitesAdapter({ ...options, token, fetch }).deploy({ site: 'pekarna', files });
    await expect(deploy(fakeWorker().fetch, 'wrong')).rejects.toMatchObject({
      code: 'unauthorized',
    });
    await expect(deploy(fakeWorker(500).fetch)).rejects.toMatchObject({ code: 'host_failed' });
    const offline = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof globalThis.fetch;
    await expect(deploy(offline)).rejects.toBeInstanceOf(DeployError);
    await expect(deploy(offline)).rejects.toMatchObject({ code: 'network' });
  });

  it('refuses a site larger than KV keeps', async () => {
    const worker = fakeWorker();
    const big = new Map<string, string | Uint8Array>([
      ['index.html', 'x'],
      ['big.bin', new Uint8Array(MAX_BUNDLE_BYTES)],
    ]);
    await expect(
      cloudflareSitesAdapter({ ...options, fetch: worker.fetch }).deploy({
        site: 'pekarna',
        files: big,
      }),
    ).rejects.toMatchObject({ code: 'host_failed' });
    expect(worker.calls).toHaveLength(0);
  });

  it('removes a site, and skips a name that cannot be one', async () => {
    const worker = fakeWorker();
    await cloudflareSitesAdapter({ ...options, fetch: worker.fetch }).deploy({
      site: 'pekarna',
      files,
    });
    await removeCloudflareSite({ ...options, fetch: worker.fetch }, 'pekarna');
    await removeCloudflareSite({ ...options, fetch: worker.fetch }, '../x');
    expect(worker.kept.has('pekarna')).toBe(false);
    expect(worker.calls.map((c) => c.method)).toEqual(['PUT', 'DELETE']);
  });
});
