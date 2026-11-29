import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { unbundleSite } from '@ssb/deploy';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { cloudflarePublisher } from './publish.js';

/** A stand-in for the sites Worker: keeps each site's bundle, like its KV namespace. */
function fakeWorker() {
  const kept = new Map<string, Uint8Array>();
  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const site = new URL(String(input)).pathname.replace('/sites/', '');
    if (init.method === 'PUT' && init.body instanceof Uint8Array) kept.set(site, init.body);
    if (init.method === 'DELETE') kept.delete(site);
    return new Response(null, { status: 204 });
  };
  return { kept, fetch: fetch as typeof globalThis.fetch };
}

const files = new Map<string, string | Uint8Array>([
  ['index.html', 'home'],
  ['za-nas/index.html', 'about'],
]);

describe('cloudflarePublisher', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'ssb-cf-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('puts the site on the Worker and keeps its files on the server for own domains', async () => {
    const worker = fakeWorker();
    const publisher = cloudflarePublisher(
      { root, baseDomain: 'inkspace.app' },
      { deployUrl: 'https://sites.example.workers.dev', token: 't', fetch: worker.fetch },
    );
    expect(publisher.urlOf('pekarna')).toBe('https://pekarna.inkspace.app/');
    expect(await publisher.deploy('pekarna', files)).toBe('https://pekarna.inkspace.app/');
    expect(unbundleSite(worker.kept.get('pekarna')!).size).toBe(2);
    expect(await readFile(join(root, 'pekarna', 'za-nas', 'index.html'), 'utf8')).toBe('about');
  });

  it('takes the site off both', async () => {
    const worker = fakeWorker();
    const publisher = cloudflarePublisher(
      { root, baseDomain: 'inkspace.app' },
      { deployUrl: 'https://sites.example.workers.dev', token: 't', fetch: worker.fetch },
    );
    await publisher.deploy('pekarna', files);
    await publisher.remove('pekarna');
    expect(worker.kept.has('pekarna')).toBe(false);
    await expect(stat(join(root, 'pekarna'))).rejects.toThrow();
  });
});
