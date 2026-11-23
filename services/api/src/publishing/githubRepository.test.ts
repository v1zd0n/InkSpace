import { DeployError, RepositoryCreatedError } from '@ssb/deploy';
import { fakeGitHub } from '@ssb/deploy/testing';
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
      private: false,
      pagesUrl: 'https://ana.github.io/pekarna-roza/',
      pagesFailed: false,
      fileCount: expect.any(Number),
    });
    const files = github.published('main');
    expect(files.get('index.html')).toContain('Топъл хляб');
    expect(files.has('README.md')).toBe(false);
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
