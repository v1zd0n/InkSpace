import { DeployError, RepositoryCreatedError } from '@ssb/deploy';
import { fakeGitHub, fakeLicence } from '@ssb/deploy/testing';
import { describe, expect, it } from 'vitest';

import { addProjectMember } from '../projects/members.js';
import {
  createProject,
  insertSection,
  registerUser,
  saveOperations,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import { githubHttpError } from './githubRepository.js';

let github = fakeGitHub({ repository: null });

describe('a new GitHub repository with the site', () => {
  const context = useTestApp({
    // A stand-in GitHub, made again in every test: nothing goes to the internet.
    github: {
      apiUrl: 'https://github.test',
      fetch: (input, init) => github.fetch(input, init),
    },
  });

  const create = (user: TestUser, projectId: string, body: Record<string, unknown>) =>
    context.app.inject({
      method: 'POST',
      url: `/api/projects/${projectId}/github-repository`,
      cookies: user.cookies,
      payload: { token: 'test-token', ...body },
    });

  const get = (user: TestUser, projectId: string) =>
    context.app.inject({
      url: `/api/projects/${projectId}/github-repository`,
      cookies: user.cookies,
    });

  const push = (user: TestUser, projectId: string, token = 'test-token') =>
    context.app.inject({
      method: 'POST',
      url: `/api/projects/${projectId}/github-repository/push`,
      cookies: user.cookies,
      payload: { token },
    });

  async function projectWithHeading(user: TestUser) {
    const project = await createProject(context.app, user, 'Пекарна Роза');
    await saveOperations(context.app, user, project, 0, [insertSection(0, 'Топъл хляб')]);
    return project;
  }

  it('builds the site and pushes it to a new repository, with Pages when asked', async () => {
    github = fakeGitHub({ repository: null });
    const owner = await registerUser(context.app);
    const project = await projectWithHeading(owner);

    const answer = await create(owner, project.id, { name: 'pekarna-roza', pages: true });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({
      fullName: 'ana/pekarna-roza',
      url: 'https://github.com/ana/pekarna-roza',
      branch: 'main',
      private: false,
      pagesUrl: 'https://ana.github.io/pekarna-roza/',
      pagesFailed: false,
      licence: 'mit',
      push: 'auto',
      lastCommit: github.refs.get('main'),
      pushedAt: expect.any(String),
      fileCount: expect.any(Number),
    });
    const files = github.published('main');
    expect(files.get('index.html')).toContain('Топъл хляб');
    expect(files.get('README.md')).toContain('# Пекарна Роза');
    expect(files.get('README.md')).toContain('https://ana.github.io/pekarna-roza/');
    expect(files.get('LICENSE')).toBe(fakeLicence('mit'));
    expect(github.commits.get(github.refs.get('main')!)?.message).toBe(
      'Първа версия на „Пекарна Роза“',
    );
    // Nothing from the root: the site is in a folder on GitHub Pages.
    for (const [path, text] of files) {
      if (path.endsWith('.html') && path !== '404.html') {
        expect(text).not.toMatch(/(?:href|src|poster)="\/|url\(["']?\//);
      }
    }
    expect(files.get('404.html')).toContain('href="/pekarna-roza/');
    expect(github.calls[0]).toMatchObject({
      path: '/user/repos',
      body: { name: 'pekarna-roza', private: false, description: 'Пекарна Роза' },
    });
  });

  it('makes a private repository and leaves Pages off unless asked', async () => {
    github = fakeGitHub({ repository: null });
    const owner = await registerUser(context.app);
    const project = await projectWithHeading(owner);
    const answer = await create(owner, project.id, { name: 'tayno', private: true });
    expect(answer.json()).toMatchObject({ private: true, pagesUrl: null, pagesFailed: false });
  });

  it('remembers the repository, and one project has one', async () => {
    github = fakeGitHub({ repository: null });
    const owner = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const project = await projectWithHeading(owner);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    expect((await get(owner, project.id)).json()).toEqual({ repository: null });

    const made = await create(owner, project.id, { name: 'roza', licence: 'gpl-3.0' });
    const { repository } = (await get(viewer, project.id)).json();
    expect(made.json()).toEqual({
      ...repository,
      pagesFailed: false,
      fileCount: expect.any(Number),
    });
    expect(repository.licence).toBe('gpl-3.0');

    const again = await create(owner, project.id, { name: 'roza-2' });
    expect([again.statusCode, again.json().code]).toEqual([409, 'github_already_linked']);
    const stranger = await registerUser(context.app);
    expect((await get(stranger, project.id)).statusCode).toBe(404);
  });

  it('sends changes as a commit that says what changed, and none when nothing did', async () => {
    github = fakeGitHub({ repository: null });
    const owner = await registerUser(context.app);
    const project = await projectWithHeading(owner);
    expect((await push(owner, project.id)).json().code).toBe('github_not_linked');
    await create(owner, project.id, { name: 'roza' });
    const first = github.refs.get('main');

    const same = await push(owner, project.id);
    expect(same.statusCode).toBe(200);
    expect(same.json()).toMatchObject({
      changed: false,
      files: { added: 0, changed: 0, removed: 0 },
    });
    expect(github.refs.get('main')).toBe(first);

    await saveOperations(context.app, owner, project, 1, [insertSection(1, 'Нови питки')]);
    const answer = await push(owner, project.id);
    const commit = github.refs.get('main')!;
    expect(answer.json()).toMatchObject({
      changed: true,
      commitUrl: `https://github.com/ana/roza/commit/${commit}`,
      repository: { lastCommit: commit },
    });
    expect(answer.body).not.toContain('test-token');
    expect(github.commits.get(commit)?.message).toMatch(/^Обнови „/);
    expect(github.published('main').get('index.html')).toContain('Нови питки');
    expect(github.published('main').get('LICENSE')).toBe(fakeLicence('mit'));
  });

  it('says when the repository is gone or the token refused, and lets no viewer push', async () => {
    github = fakeGitHub({ repository: null });
    const owner = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const project = await projectWithHeading(owner);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    await create(owner, project.id, { name: 'roza' });

    expect((await push(viewer, project.id)).statusCode).toBe(403);
    const refused = await push(owner, project.id, 'expired');
    expect([refused.statusCode, refused.json().code]).toEqual([422, 'github_token_invalid']);
    github.removeRepository();
    const gone = await push(owner, project.id);
    expect([gone.statusCode, gone.json().code]).toEqual([404, 'github_repository_missing']);
  });

  it('keeps when to push, and forgets the repository when asked', async () => {
    github = fakeGitHub({ repository: null });
    const owner = await registerUser(context.app);
    const project = await projectWithHeading(owner);
    const inject = (method: 'PATCH' | 'DELETE', payload?: Record<string, unknown>) =>
      context.app.inject({
        method,
        url: `/api/projects/${project.id}/github-repository`,
        cookies: owner.cookies,
        ...(payload && { payload }),
      });
    expect((await inject('PATCH', { push: 'manual' })).json().code).toBe('github_not_linked');
    await create(owner, project.id, { name: 'roza' });
    expect((await inject('PATCH', { push: 'publish' })).json()).toMatchObject({ push: 'publish' });
    expect((await inject('PATCH', { push: 'never' })).statusCode).toBe(400);

    expect((await inject('DELETE')).statusCode).toBe(204);
    expect((await get(owner, project.id)).json()).toEqual({ repository: null });
    // It stays on GitHub.
    expect(github.published('main').has('index.html')).toBe(true);
  });

  it('answers in codes the studio turns into words', async () => {
    const owner = await registerUser(context.app);
    const project = await projectWithHeading(owner);

    github = fakeGitHub({ repository: 'pekarna' });
    const taken = await create(owner, project.id, { name: 'pekarna' });
    expect([taken.statusCode, taken.json().code]).toEqual([409, 'github_name_taken']);

    github = fakeGitHub({ repository: null });
    const expired = await create(owner, project.id, { name: 'nova', token: 'expired' });
    // Not 401, which would sign the person out of the studio.
    expect([expired.statusCode, expired.json().code]).toEqual([422, 'github_token_invalid']);

    github = fakeGitHub({ repository: null, canCreate: false });
    const noScope = await create(owner, project.id, { name: 'nova' });
    expect([noScope.statusCode, noScope.json().code]).toEqual([403, 'github_forbidden']);

    const badName = await create(owner, project.id, { name: 'пекарна' });
    expect(badName.statusCode).toBe(400);
  });

  it('never sends the token back or lets a viewer do it', async () => {
    github = fakeGitHub({ repository: null });
    const owner = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const project = await projectWithHeading(owner);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');

    const refused = await create(viewer, project.id, { name: 'x' });
    expect(refused.statusCode).toBe(403);
    expect(github.calls).toEqual([]);

    const done = await create(owner, project.id, { name: 'x' });
    expect(done.body).not.toContain('test-token');
  });
});

describe('githubHttpError', () => {
  it('names the repository when it was made before the failure', () => {
    const repository = {
      fullName: 'ana/x',
      owner: 'ana',
      name: 'x',
      url: 'https://github.com/ana/x',
      defaultBranch: 'main',
      private: false,
    };
    const error = githubHttpError(
      new RepositoryCreatedError(new DeployError('host_failed', 'no'), repository),
    );
    expect(error.statusCode).toBe(502);
    expect(error.body).toMatchObject({
      code: 'github_failed',
      repositoryUrl: 'https://github.com/ana/x',
    });
    expect(githubHttpError(new DeployError('network', 'x')).body.code).toBe('github_unreachable');
  });
});
