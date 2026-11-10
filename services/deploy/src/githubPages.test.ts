import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { gitBlobSha, githubPagesAdapter } from './githubPages.js';

interface Call {
  method: string;
  path: string;
  body: unknown;
  headers: Record<string, string>;
}

interface TreeEntry {
  path: string;
  type: string;
  sha: string;
}

const id = (text: string) => createHash('sha1').update(text).digest('hex');

/**
 * A stand-in for GitHub's REST API (git data and Pages) for the repository `ana/pekarna`:
 * blobs are kept by their git id like the real one, commits and trees by a made-up id, and the
 * Pages build of a new commit goes through `states`.
 */
function fakeGitHub(options: { pagesOn?: boolean; states?: string[]; buildError?: string } = {}) {
  const calls: Call[] = [];
  const blobs = new Map<string, string>();
  const trees = new Map<string, TreeEntry[]>();
  const commits = new Map<string, { tree: string; parents: string[]; message: string }>();
  const refs = new Map<string, string>();
  let pagesOn = options.pagesOn ?? false;
  let build: { commit: string; states: string[] } | null = null;

  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    const path = `${url.pathname}${url.search}`.replace('/repos/ana/pekarna', '');
    calls.push({ method, path, body, headers });
    if (headers.authorization !== 'Bearer test-token') {
      return Response.json({ message: 'Bad credentials' }, { status: 401 });
    }
    const json = (value: unknown, status = 200) => Response.json(value, { status });
    const notFound = () => json({ message: 'Not Found' }, 404);

    let match: RegExpMatchArray | null;
    if (method === 'GET' && (match = path.match(/^\/git\/ref\/heads\/(.+)$/))) {
      const sha = refs.get(decodeURIComponent(match[1]!));
      return sha ? json({ object: { sha } }) : notFound();
    }
    if (method === 'GET' && (match = path.match(/^\/git\/commits\/(\w+)$/))) {
      const commit = commits.get(match[1]!);
      return commit ? json({ sha: match[1], tree: { sha: commit.tree } }) : notFound();
    }
    if (method === 'GET' && (match = path.match(/^\/git\/trees\/(\w+)\?recursive=1$/))) {
      const tree = trees.get(match[1]!);
      return tree ? json({ tree, truncated: false }) : notFound();
    }
    if (method === 'POST' && path === '/git/blobs') {
      const { content } = body as { content: string };
      const bytes = Buffer.from(content, 'base64');
      const sha = gitBlobSha(new Uint8Array(bytes));
      blobs.set(sha, bytes.toString());
      return json({ sha }, 201);
    }
    if (method === 'POST' && path === '/git/trees') {
      const entries = (body as { tree: TreeEntry[] }).tree;
      if (entries.some((entry) => !blobs.has(entry.sha))) return json({ message: 'bad sha' }, 422);
      const sha = id(JSON.stringify(entries));
      trees.set(sha, entries);
      return json({ sha }, 201);
    }
    if (method === 'POST' && path === '/git/commits') {
      const commit = body as { tree: string; parents: string[]; message: string };
      const sha = id(JSON.stringify(commit));
      commits.set(sha, commit);
      return json({ sha }, 201);
    }
    if (method === 'POST' && path === '/git/refs') {
      const { ref, sha } = body as { ref: string; sha: string };
      refs.set(ref.replace('refs/heads/', ''), sha);
      build = pagesOn
        ? { commit: sha, states: [...(options.states ?? ['building', 'built'])] }
        : null;
      return json({ ref, object: { sha } }, 201);
    }
    if (method === 'PATCH' && (match = path.match(/^\/git\/refs\/heads\/(.+)$/))) {
      const name = decodeURIComponent(match[1]!);
      const { sha } = body as { sha: string };
      // Without force, the new commit must have the branch's last one as its parent.
      if (!commits.get(sha)?.parents.includes(refs.get(name)!)) {
        return json({ message: 'Update is not a fast forward' }, 422);
      }
      refs.set(name, sha);
      build = pagesOn
        ? { commit: sha, states: [...(options.states ?? ['building', 'built'])] }
        : null;
      return json({ object: { sha } });
    }
    if (method === 'GET' && path === '/pages') {
      return pagesOn ? json({ html_url: 'https://ana.github.io/pekarna' }) : notFound();
    }
    if (method === 'POST' && path === '/pages') {
      pagesOn = true;
      const head = refs.get((body as { source: { branch: string } }).source.branch);
      build = head
        ? { commit: head, states: [...(options.states ?? ['building', 'built'])] }
        : null;
      return json({ html_url: 'https://ana.github.io/pekarna/' }, 201);
    }
    if (method === 'GET' && path === '/pages/builds/latest') {
      if (!build) return notFound();
      const status = build.states.length > 1 ? build.states.shift()! : build.states[0]!;
      return json({
        status,
        commit: build.commit,
        error: { message: status === 'errored' ? (options.buildError ?? null) : null },
      });
    }
    return notFound();
  };

  /** The files of the branch's last commit: path → contents. */
  const published = (branch = 'gh-pages') => {
    const commit = commits.get(refs.get(branch)!)!;
    return new Map(trees.get(commit.tree)!.map((entry) => [entry.path, blobs.get(entry.sha)]));
  };

  return { calls, blobs, commits, refs, published, fetch: fetch as typeof globalThis.fetch };
}

const files = new Map<string, string | Uint8Array>([
  ['index.html', 'home'],
  ['za-nas/index.html', 'about'],
  ['copy/index.html', 'home'],
]);

const options = { token: 'test-token', repository: 'ana/pekarna', pollMs: 0 };

describe('gitBlobSha', () => {
  it('gives the ids git gives', () => {
    expect(gitBlobSha('')).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    expect(gitBlobSha('hello\n')).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
    expect(gitBlobSha(new TextEncoder().encode('hello\n'))).toBe(gitBlobSha('hello\n'));
  });
});

describe('githubPagesAdapter', () => {
  it('first deploy: makes the branch with exactly the files, turns Pages on and waits', async () => {
    const github = fakeGitHub();
    const result = await githubPagesAdapter({ ...options, fetch: github.fetch }).deploy({
      site: 'pekarna',
      files,
    });
    const head = github.refs.get('gh-pages')!;
    expect(result).toEqual({
      adapter: 'github-pages',
      id: head,
      url: 'https://ana.github.io/pekarna/',
      fileCount: 3,
    });
    expect(github.published()).toEqual(
      new Map([
        ['index.html', 'home'],
        ['za-nas/index.html', 'about'],
        ['copy/index.html', 'home'],
        ['.nojekyll', ''],
      ]),
    );
    expect(github.commits.get(head)).toMatchObject({ parents: [], message: 'Publish pekarna' });
    // The same contents are uploaded once.
    expect(github.calls.filter((call) => call.path === '/git/blobs')).toHaveLength(3);
    expect(github.calls.some((call) => call.method === 'POST' && call.path === '/pages')).toBe(
      true,
    );
    for (const call of github.calls) {
      expect(call.headers).toMatchObject({
        authorization: 'Bearer test-token',
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
      });
    }
  });

  it('next deploy: uploads only new contents and leaves no old page behind', async () => {
    const github = fakeGitHub();
    const adapter = githubPagesAdapter({ ...options, fetch: github.fetch });
    await adapter.deploy({ site: 'pekarna', files });
    const first = github.refs.get('gh-pages')!;
    const before = github.calls.length;

    const result = await adapter.deploy({
      site: 'pekarna',
      files: new Map([
        ['index.html', 'home'],
        ['kontakti/index.html', 'contacts'],
      ]),
    });
    const uploads = github.calls.slice(before).filter((call) => call.path === '/git/blobs');
    expect(uploads).toHaveLength(1);
    expect(github.published()).toEqual(
      new Map([
        ['index.html', 'home'],
        ['kontakti/index.html', 'contacts'],
        ['.nojekyll', ''],
      ]),
    );
    expect(github.commits.get(result.id)?.parents).toEqual([first]);
    expect(
      github.calls.slice(before).some((call) => call.path === '/pages' && call.method === 'POST'),
    ).toBe(false);
  });

  it('uses another branch when asked and keeps a .nojekyll the site has', async () => {
    const github = fakeGitHub({ pagesOn: true });
    await githubPagesAdapter({ ...options, branch: 'site', fetch: github.fetch }).deploy({
      site: 'pekarna',
      files: new Map([
        ['index.html', 'home'],
        ['.nojekyll', ''],
      ]),
    });
    expect(github.refs.has('gh-pages')).toBe(false);
    expect([...github.published('site').keys()]).toEqual(['index.html', '.nojekyll']);
  });

  it('reports a refused token, a failed build and a build that takes too long', async () => {
    const files1 = new Map([['index.html', 'home']]);
    await expect(
      githubPagesAdapter({ ...options, token: 'wrong', fetch: fakeGitHub().fetch }).deploy({
        site: 'pekarna',
        files: files1,
      }),
    ).rejects.toMatchObject({ code: 'host_failed', message: expect.stringContaining('401') });

    const broken = fakeGitHub({
      states: ['building', 'errored'],
      buildError: 'Page build failed.',
    });
    await expect(
      githubPagesAdapter({ ...options, fetch: broken.fetch }).deploy({
        site: 'pekarna',
        files: files1,
      }),
    ).rejects.toMatchObject({ code: 'host_failed', message: 'GitHub Pages: Page build failed.' });

    const slow = fakeGitHub({ states: ['building'] });
    await expect(
      githubPagesAdapter({ ...options, maxPolls: 3, fetch: slow.fetch }).deploy({
        site: 'pekarna',
        files: files1,
      }),
    ).rejects.toMatchObject({ code: 'timeout' });
  });

  it('refuses a site without index.html before calling GitHub', async () => {
    const github = fakeGitHub();
    await expect(
      githubPagesAdapter({ ...options, fetch: github.fetch }).deploy({
        site: 'pekarna',
        files: new Map([['about.html', 'x']]),
      }),
    ).rejects.toMatchObject({ code: 'no_index' });
    expect(github.calls).toEqual([]);
  });

  it('needs a token and an owner/name repository', () => {
    expect(() => githubPagesAdapter({ ...options, token: '' })).toThrow('token');
    expect(() => githubPagesAdapter({ ...options, repository: 'pekarna' })).toThrow('owner/name');
    expect(() => githubPagesAdapter({ ...options, repository: 'a/b/c' })).toThrow('owner/name');
  });
});
