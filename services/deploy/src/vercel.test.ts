import { describe, expect, it } from 'vitest';

import { sha1 } from './files.js';
import { vercelAdapter } from './vercel.js';

interface Call {
  method: string;
  url: string;
  body: unknown;
  headers: Record<string, string>;
}

/**
 * A stand-in for the Vercel REST API: the first deployment request answers `missing_files`
 * for contents it has not got, like the real one; uploads are kept by their SHA-1.
 */
function fakeVercel(options: { states?: string[]; known?: string[] } = {}) {
  const calls: Call[] = [];
  const uploaded = new Set(options.known ?? []);
  const states = [...(options.states ?? ['BUILDING', 'READY'])];
  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const method = init.method ?? 'GET';
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    calls.push({ method, url, body, headers });
    const path = new URL(url).pathname;
    if (headers.authorization !== 'Bearer test-token') {
      return Response.json({ error: { code: 'forbidden' } }, { status: 403 });
    }
    if (method === 'POST' && path === '/v2/files') {
      uploaded.add(headers['x-vercel-digest']!);
      return Response.json({});
    }
    if (method === 'POST' && path === '/v13/deployments') {
      const files = (body as { files: { sha: string }[] }).files;
      const missing = [...new Set(files.map((f) => f.sha).filter((sha) => !uploaded.has(sha)))];
      if (missing.length > 0) {
        return Response.json(
          { error: { code: 'missing_files', message: 'Missing files', missing } },
          { status: 400 },
        );
      }
      return Response.json({ id: 'dpl_1', url: 'pekarna-abc.vercel.app', readyState: 'QUEUED' });
    }
    if (method === 'GET' && path === '/v13/deployments/dpl_1') {
      const readyState = states.length > 1 ? states.shift()! : states[0]!;
      return Response.json({
        id: 'dpl_1',
        url: 'pekarna-abc.vercel.app',
        readyState,
        errorMessage: readyState === 'ERROR' ? 'broken' : undefined,
      });
    }
    return Response.json({ error: { code: 'not_found' } }, { status: 404 });
  };
  return { calls, uploaded, fetch: fetch as typeof globalThis.fetch };
}

const files = new Map<string, string | Uint8Array>([
  ['index.html', 'home'],
  ['za-nas/index.html', 'about'],
  ['copy/index.html', 'home'],
]);

const options = { token: 'test-token', project: 'pekarna', pollMs: 0 };

describe('vercelAdapter', () => {
  it('uploads the missing contents once, creates the deployment and waits until ready', async () => {
    const api = fakeVercel();
    const result = await vercelAdapter({ ...options, fetch: api.fetch }).deploy({
      site: 'pekarna',
      files,
    });
    expect(result).toEqual({
      adapter: 'vercel',
      id: 'dpl_1',
      url: 'https://pekarna-abc.vercel.app/',
      fileCount: 3,
    });

    const creates = api.calls.filter(
      (call) => call.url.includes('/v13/deployments') && call.method === 'POST',
    );
    expect(creates).toHaveLength(2);
    expect(creates[0]!.body).toEqual({
      name: 'pekarna',
      target: 'production',
      projectSettings: { framework: null },
      files: [
        { file: 'index.html', sha: sha1('home'), size: 4 },
        { file: 'za-nas/index.html', sha: sha1('about'), size: 5 },
        { file: 'copy/index.html', sha: sha1('home'), size: 4 },
      ],
    });

    const uploads = api.calls.filter((call) => call.url.endsWith('/v2/files'));
    expect(uploads.map((call) => call.headers['x-vercel-digest']).sort()).toEqual(
      [sha1('about'), sha1('home')].sort(),
    );
    expect(uploads[0]!.headers['content-type']).toBe('application/octet-stream');
  });

  it('uploads nothing when Vercel already has every content', async () => {
    const api = fakeVercel({ known: [sha1('home'), sha1('about')] });
    await vercelAdapter({ ...options, fetch: api.fetch }).deploy({ site: 'pekarna', files });
    expect(api.calls.filter((call) => call.url.endsWith('/v2/files'))).toHaveLength(0);
  });

  it('sends the team id when the project belongs to a team', async () => {
    const api = fakeVercel();
    await vercelAdapter({ ...options, teamId: 'team_1', fetch: api.fetch }).deploy({
      site: 'pekarna',
      files,
    });
    expect(
      api.calls.every((call) => new URL(call.url).searchParams.get('teamId') === 'team_1'),
    ).toBe(true);
  });

  it('fails with the host error when the deployment fails', async () => {
    const api = fakeVercel({ states: ['ERROR'] });
    await expect(
      vercelAdapter({ ...options, fetch: api.fetch }).deploy({ site: 'pekarna', files }),
    ).rejects.toMatchObject({ code: 'host_failed', message: expect.stringContaining('broken') });
  });

  it('fails when the API refuses the token', async () => {
    const api = fakeVercel();
    await expect(
      vercelAdapter({ ...options, token: 'wrong', fetch: api.fetch }).deploy({
        site: 'pekarna',
        files,
      }),
    ).rejects.toMatchObject({ code: 'host_failed', message: expect.stringContaining('403') });
  });

  it('gives up when the deployment is not ready in time', async () => {
    const api = fakeVercel({ states: ['BUILDING'] });
    await expect(
      vercelAdapter({ ...options, fetch: api.fetch, maxPolls: 3 }).deploy({
        site: 'pekarna',
        files,
      }),
    ).rejects.toMatchObject({ code: 'timeout' });
  });

  it('refuses a site without index.html before calling Vercel', async () => {
    const api = fakeVercel();
    await expect(
      vercelAdapter({ ...options, fetch: api.fetch }).deploy({ site: 'pekarna', files: new Map() }),
    ).rejects.toMatchObject({ code: 'no_index' });
    expect(api.calls).toHaveLength(0);
  });

  it('needs a token and a project name', () => {
    expect(() => vercelAdapter({ token: '', project: 'p' })).toThrow(/token/);
    expect(() => vercelAdapter({ token: 't', project: '' })).toThrow(/project/);
  });
});
