import { describe, expect, it } from 'vitest';

import {
  manifestFiles,
  manifestPath,
  mergeReadme,
  readmeEnd,
  readmeStart,
  type SyncChanges,
  syncGitHubRepository,
} from './githubSync.js';
import { publishToNewGitHubRepository } from './githubRepository.js';
import { fakeGitHub, fakeLicence } from './test/fakeGitHub.js';

const site = (extra: Record<string, string> = {}) =>
  new Map<string, string | Uint8Array>(Object.entries({ 'index.html': 'home', ...extra }));

const said = (changes: SyncChanges) =>
  `+${changes.added.join()} ~${changes.changed.join()} -${changes.removed.join()}`;

async function repository() {
  const github = fakeGitHub({ repository: null });
  await publishToNewGitHubRepository({
    token: 'test-token',
    name: 'pekarna',
    licence: 'mit',
    files: site({ 'za-nas/index.html': 'about' }),
    readme: () => '# Пекарна',
    message: () => 'Първи',
    pollMs: 0,
    fetch: github.fetch,
  });
  const push = (files: Map<string, string | Uint8Array>, readme = '# Пекарна') =>
    syncGitHubRepository({
      token: 'test-token',
      repository: 'ana/pekarna',
      branch: 'main',
      files,
      readme,
      message: said,
      fetch: github.fetch,
    });
  return { github, push };
}

describe('mergeReadme', () => {
  const part = `${readmeStart}\n# New\n${readmeEnd}`;

  it('writes its part between marks and keeps what people wrote around it', () => {
    expect(mergeReadme(null, '# New\n')).toBe(`${part}\n`);
    expect(mergeReadme(`Mine\n${readmeStart}\nold\n${readmeEnd}\nBelow`, '# New')).toBe(
      `Mine\n${part}\nBelow`,
    );
  });

  it('leaves a README without the marks alone', () => {
    expect(mergeReadme('All mine', '# New')).toBe('All mine');
    expect(mergeReadme(`${readmeEnd}${readmeStart}`, '# New')).toBe(`${readmeEnd}${readmeStart}`);
  });
});

describe('manifestFiles', () => {
  it('reads the list, and a broken one as empty', () => {
    expect(manifestFiles('{"files":["a",1,"b"]}')).toEqual(['a', 'b']);
    expect(manifestFiles('{oops')).toEqual([]);
    expect(manifestFiles('{"files":"a"}')).toEqual([]);
    expect(manifestFiles(null)).toEqual([]);
  });
});

describe('syncGitHubRepository', () => {
  it('makes no commit when nothing changed', async () => {
    const { github, push } = await repository();
    const head = github.refs.get('main');
    const before = github.calls.length;
    const result = await push(site({ 'za-nas/index.html': 'about' }));
    expect(result).toEqual({
      commit: head,
      changed: false,
      changes: { added: [], changed: [], removed: [] },
    });
    expect(github.calls.slice(before).every((call) => call.method === 'GET')).toBe(true);
  });

  it('commits what changed, with a message for it, and uploads only new contents', async () => {
    const { github, push } = await repository();
    const before = github.calls.length;
    const result = await push(site({ 'za-nas/index.html': 'new', 'menu/index.html': 'home' }));
    expect(result.changed).toBe(true);
    expect(github.commits.get(result.commit)?.message).toBe(
      '+menu/index.html ~za-nas/index.html -',
    );
    expect(github.refs.get('main')).toBe(result.commit);
    // "new" and the list of files; "home" is there already.
    const uploads = github.calls.slice(before).filter((call) => call.path === '/git/blobs');
    expect(uploads).toHaveLength(2);
  });

  it('removes a page that is gone and never the files of people', async () => {
    const { github, push } = await repository();
    github.commitFiles({ '.github/workflows/check.yml': 'mine', CNAME: 'pekarna.bg' });
    const result = await push(site());
    expect(result.changes.removed).toEqual(['za-nas/index.html']);
    const files = github.published('main');
    expect(files.has('za-nas/index.html')).toBe(false);
    expect(files.get('.github/workflows/check.yml')).toBe('mine');
    expect(files.get('CNAME')).toBe('pekarna.bg');
    expect(files.get('LICENSE')).toBe(fakeLicence('mit'));
    expect(files.get(manifestPath)).not.toContain('za-nas');
  });

  it('keeps what people wrote in the README around its part', async () => {
    const { github, push } = await repository();
    const readme = github.published('main').get('README.md') ?? '';
    github.commitFiles({ 'README.md': `Бележка\n\n${readme}` });
    await push(site({ 'za-nas/index.html': 'about' }), '# Нова пекарна');
    const now = github.published('main').get('README.md') ?? '';
    expect(now).toMatch(/^Бележка/);
    expect(now).toContain('# Нова пекарна');
    expect(now).not.toContain('# Пекарна\n');
  });

  it('builds on a commit somebody made meanwhile, without losing it', async () => {
    const { github, push } = await repository();
    github.onNextMove(() => github.commitFiles({ 'notes.md': 'theirs' }));
    const result = await push(site({ 'za-nas/index.html': 'new' }));
    expect(result.changed).toBe(true);
    const files = github.published('main');
    expect(files.get('notes.md')).toBe('theirs');
    expect(files.get('za-nas/index.html')).toBe('new');
  });

  it('says when the repository is gone, the token is refused or the site has no home page', async () => {
    const { github, push } = await repository();
    await expect(push(new Map([['a.html', 'x']]))).rejects.toMatchObject({ code: 'no_index' });
    github.removeRepository();
    await expect(push(site())).rejects.toMatchObject({ code: 'repository_missing' });
    await expect(
      syncGitHubRepository({
        token: 'expired',
        repository: 'ana/pekarna',
        branch: 'main',
        files: site(),
        message: said,
        fetch: github.fetch,
      }),
    ).rejects.toMatchObject({ code: 'unauthorized' });
  });
});
