import { describe, expect, it } from 'vitest';

import {
  createGitHubRepository,
  isValidRepositoryName,
  publishToNewGitHubRepository,
  RepositoryCreatedError,
} from './githubRepository.js';
import { manifestPath, mergeReadme } from './githubSync.js';
import { fakeGitHub, fakeLicence } from './test/fakeGitHub.js';

const files = new Map<string, string | Uint8Array>([
  ['index.html', 'home'],
  ['za-nas/index.html', 'about'],
]);

const base = { token: 'test-token', files, message: () => 'Първи', pollMs: 0 };

describe('isValidRepositoryName', () => {
  it('allows what GitHub allows', () => {
    expect(isValidRepositoryName('pekarna-roza')).toBe(true);
    expect(isValidRepositoryName('My_site.v2')).toBe(true);
    for (const name of ['', '.', '..', 'пекарна', 'a b', 'site.git', 'x'.repeat(101), 'a/b']) {
      expect(isValidRepositoryName(name)).toBe(false);
    }
  });
});

describe('createGitHubRepository', () => {
  it('makes a public repository with a first commit and describes it', async () => {
    const github = fakeGitHub({ repository: null });
    const repository = await createGitHubRepository({
      token: 'test-token',
      name: 'pekarna-roza',
      fetch: github.fetch,
    });
    expect(repository).toEqual({
      fullName: 'ana/pekarna-roza',
      owner: 'ana',
      name: 'pekarna-roza',
      url: 'https://github.com/ana/pekarna-roza',
      defaultBranch: 'main',
      private: false,
    });
    expect(github.calls[0]).toMatchObject({
      method: 'POST',
      path: '/user/repos',
      body: { name: 'pekarna-roza', private: false, auto_init: true },
    });
  });

  it('reports a taken name, a bad name, a refused token and a missing scope', async () => {
    const make = (name: string, github = fakeGitHub(), token = 'test-token') =>
      createGitHubRepository({ token, name, fetch: github.fetch });
    await expect(make('pekarna')).rejects.toMatchObject({ code: 'name_taken' });
    const untouched = fakeGitHub();
    await expect(make('пекарна', untouched)).rejects.toMatchObject({
      code: 'bad_repository_name',
    });
    expect(untouched.calls).toEqual([]);
    await expect(make('nova', fakeGitHub(), 'expired')).rejects.toMatchObject({
      code: 'unauthorized',
    });
    await expect(make('nova', fakeGitHub({ canCreate: false }))).rejects.toMatchObject({
      code: 'forbidden',
    });
  });
});

describe('publishToNewGitHubRepository', () => {
  it('puts the site, a README and the licence on the default branch, with Pages when asked', async () => {
    const github = fakeGitHub({ repository: null, firstCommitDelay: 2 });
    const result = await publishToNewGitHubRepository({
      ...base,
      name: 'pekarna-roza',
      licence: 'mit',
      pages: true,
      prepare: ({ name }) => new Map([...files, ['menu/index.html', name]]),
      readme: ({ fullName }, pagesUrl) => `# ${fullName} ${pagesUrl}`,
      fetch: github.fetch,
    });
    expect(result).toMatchObject({
      repository: { fullName: 'ana/pekarna-roza', url: 'https://github.com/ana/pekarna-roza' },
      commit: github.refs.get('main'),
      fileCount: 2,
      pagesUrl: 'https://ana.github.io/pekarna-roza/',
      pagesFailed: false,
    });
    // The README of the first commit does not stay; the site's commit builds on it.
    expect(Object.fromEntries(github.published('main'))).toEqual({
      LICENSE: fakeLicence('mit'),
      'README.md': mergeReadme(null, '# ana/pekarna-roza https://ana.github.io/pekarna-roza/'),
      'index.html': 'home',
      'za-nas/index.html': 'about',
      'menu/index.html': 'pekarna-roza',
      '.nojekyll': '',
      [manifestPath]: expect.any(String),
    });
    expect(github.commits.get(result.commit)).toMatchObject({
      message: 'Първи',
      parents: [expect.any(String)],
    });
    expect(github.calls[0]).toMatchObject({ body: { license_template: 'mit' } });
    expect(github.calls).toContainEqual(
      expect.objectContaining({
        method: 'PATCH',
        body: { homepage: 'https://ana.github.io/pekarna-roza/' },
      }),
    );
    expect(github.calls).toContainEqual(
      expect.objectContaining({
        method: 'POST',
        path: '/pages',
        body: { source: { branch: 'main', path: '/' } },
      }),
    );
  });

  it('leaves Pages off unless asked, and says when GitHub would not turn it on', async () => {
    const plain = fakeGitHub({ repository: null });
    const result = await publishToNewGitHubRepository({ ...base, name: 'a', fetch: plain.fetch });
    expect(result).toMatchObject({ pagesUrl: null, pagesFailed: false });
    expect(plain.calls.some((call) => call.path === '/pages')).toBe(false);

    const refused = fakeGitHub({ repository: null, pagesRefused: true });
    const secret = await publishToNewGitHubRepository({
      ...base,
      name: 'b',
      private: true,
      pages: true,
      fetch: refused.fetch,
    });
    expect(secret).toMatchObject({
      repository: { private: true },
      pagesUrl: null,
      pagesFailed: true,
    });
    expect(refused.published('main').has('index.html')).toBe(true);
  });

  it('refuses a site without index.html before making the repository', async () => {
    const github = fakeGitHub({ repository: null });
    await expect(
      publishToNewGitHubRepository({
        ...base,
        name: 'a',
        files: new Map([['about.html', 'x']]),
        fetch: github.fetch,
      }),
    ).rejects.toMatchObject({ code: 'no_index' });
    expect(github.calls).toEqual([]);
  });

  it('says which repository was made when the files could not go in', async () => {
    const github = fakeGitHub({ repository: null, firstCommitDelay: 99 });
    const error = await publishToNewGitHubRepository({
      ...base,
      name: 'a',
      maxPolls: 2,
      fetch: github.fetch,
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(RepositoryCreatedError);
    expect(error).toMatchObject({ code: 'timeout', repository: { fullName: 'ana/a' } });
  });
});
