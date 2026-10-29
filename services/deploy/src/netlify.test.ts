import { describe, expect, it } from 'vitest';

import { sha1 } from './files.js';
import { netlifyAdapter } from './netlify.js';

interface Call {
  method: string;
  url: string;
  body: unknown;
  headers: Record<string, string>;
}

/** A stand-in for the Netlify API: records the calls and answers like the real one. */
function fakeNetlify(options: { required?: (shas: string[]) => string[]; states?: string[] } = {}) {
  const calls: Call[] = [];
  const states = [...(options.states ?? ['uploading', 'ready'])];
  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const method = init.method ?? 'GET';
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    calls.push({ method, url, body, headers });
    if (method === 'POST' && url.endsWith('/sites/site-1/deploys')) {
      const shas = Object.values((body as { files: Record<string, string> }).files);
      const required = options.required ? options.required(shas) : shas;
      return Response.json({ id: 'dep-1', state: 'uploading', required });
    }
    if (method === 'PUT') return Response.json({});
    if (method === 'GET' && url.endsWith('/deploys/dep-1')) {
      const state = states.length > 1 ? states.shift()! : states[0]!;
      return Response.json({
        id: 'dep-1',
        state,
        ssl_url: 'https://pekarna.netlify.app',
        error_message: state === 'error' ? 'broken' : null,
      });
    }
    return Response.json({ message: 'Not Found' }, { status: 404 });
  };
  return { calls, fetch: fetch as typeof globalThis.fetch };
}

const files = new Map<string, string | Uint8Array>([
  ['index.html', 'home'],
  ['za-nas/index.html', 'about'],
  ['copy/index.html', 'home'],
]);

const options = { token: 'test-token', siteId: 'site-1', pollMs: 0 };

describe('netlifyAdapter', () => {
  it('sends the file list with hashes, uploads what Netlify asks for and waits until ready', async () => {
    const api = fakeNetlify({ required: () => [sha1('about')] });
    const result = await netlifyAdapter({ ...options, fetch: api.fetch }).deploy({
      site: 'pekarna',
      files,
    });

    expect(result).toEqual({
      adapter: 'netlify',
      id: 'dep-1',
      url: 'https://pekarna.netlify.app/',
      fileCount: 3,
    });
    const [create, ...rest] = api.calls;
    expect(create).toMatchObject({
      method: 'POST',
      url: 'https://api.netlify.com/api/v1/sites/site-1/deploys',
      body: {
        files: {
          '/index.html': sha1('home'),
          '/za-nas/index.html': sha1('about'),
          '/copy/index.html': sha1('home'),
        },
      },
    });
    expect(create!.headers.authorization).toBe('Bearer test-token');
    const uploads = rest.filter((call) => call.method === 'PUT');
    expect(uploads.map((call) => call.url)).toEqual([
      'https://api.netlify.com/api/v1/deploys/dep-1/files/za-nas/index.html',
    ]);
    expect(uploads[0]!.headers['content-type']).toBe('application/octet-stream');
    expect(rest.filter((call) => call.method === 'GET')).toHaveLength(2);
  });

  it('uploads each content once when several files are the same', async () => {
    const api = fakeNetlify();
    await netlifyAdapter({ ...options, fetch: api.fetch }).deploy({ site: 'pekarna', files });
    expect(api.calls.filter((call) => call.method === 'PUT')).toHaveLength(2);
  });

  it('fails with the host error when the deploy fails', async () => {
    const api = fakeNetlify({ states: ['error'] });
    await expect(
      netlifyAdapter({ ...options, fetch: api.fetch }).deploy({ site: 'pekarna', files }),
    ).rejects.toMatchObject({ code: 'host_failed', message: expect.stringContaining('broken') });
  });

  it('fails when the API answers with an error status', async () => {
    const api = fakeNetlify();
    await expect(
      netlifyAdapter({ ...options, siteId: 'other', fetch: api.fetch }).deploy({
        site: 'pekarna',
        files,
      }),
    ).rejects.toMatchObject({ code: 'host_failed', message: expect.stringContaining('404') });
  });

  it('gives up when the deploy is not ready in time', async () => {
    const api = fakeNetlify({ states: ['processing'] });
    await expect(
      netlifyAdapter({ ...options, fetch: api.fetch, maxPolls: 3 }).deploy({
        site: 'pekarna',
        files,
      }),
    ).rejects.toMatchObject({ code: 'timeout' });
  });

  it('needs a token and a site id', () => {
    expect(() => netlifyAdapter({ token: '', siteId: 'site-1' })).toThrow(/token/);
    expect(() => netlifyAdapter({ token: 't', siteId: '' })).toThrow(/site/);
  });
});
