import { describe, expect, it } from 'vitest';

import { gitBlobSha, githubPagesAdapter } from './githubPages.js';
import { fakeGitHub } from './test/fakeGitHub.js';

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
    ).rejects.toMatchObject({ code: 'unauthorized', message: expect.stringContaining('401') });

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

  it('can leave Pages off, or not wait for its build', async () => {
    const github = fakeGitHub();
    const plain = await githubPagesAdapter({
      ...options,
      pages: false,
      fetch: github.fetch,
    }).deploy({
      site: 'pekarna',
      files,
    });
    expect(plain.url).toBeNull();
    expect(github.calls.some((call) => call.path.startsWith('/pages'))).toBe(false);

    const quick = fakeGitHub({ states: ['building'] });
    const result = await githubPagesAdapter({
      ...options,
      waitForBuild: false,
      maxPolls: 1,
      fetch: quick.fetch,
    }).deploy({ site: 'pekarna', files });
    expect(result.url).toBe('https://ana.github.io/pekarna/');
    expect(quick.calls.some((call) => call.path === '/pages/builds/latest')).toBe(false);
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
