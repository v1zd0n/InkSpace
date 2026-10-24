import { describe, expect, it } from 'vitest';

import {
  createProject,
  insertSection,
  registerUser,
  saveOperations,
  type TestProject,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import { addProjectMember, hasRole } from './members.js';

describe('roles', () => {
  const context = useTestApp();

  async function team() {
    const owner = await registerUser(context.app);
    const editor = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const stranger = await registerUser(context.app);
    const project = await createProject(context.app, owner);
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    return { owner, editor, viewer, stranger, project };
  }

  function get(user: TestUser, url: string) {
    return context.app.inject({ method: 'GET', url, cookies: user.cookies });
  }

  function restore(user: TestUser, project: TestProject, version: number, baseVersion: number) {
    return context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/pages/${project.homePageId}/versions/${version}/restore`,
      cookies: user.cookies,
      payload: { baseVersion },
    });
  }

  it('every member sees the project in their list, with their own role', async () => {
    const { owner, editor, viewer, project } = await team();
    for (const [user, role] of [
      [owner, 'owner'],
      [editor, 'editor'],
      [viewer, 'viewer'],
    ] as const) {
      const response = await get(user, '/api/projects');
      expect(response.json().items).toEqual([expect.objectContaining({ id: project.id, role })]);
    }
  });

  it('a viewer can read the project, its site, pages and versions', async () => {
    const { viewer, project } = await team();
    const base = `/api/projects/${project.id}`;
    for (const url of [
      base,
      `${base}/site`,
      `${base}/pages/${project.homePageId}`,
      `${base}/pages/${project.homePageId}/versions`,
    ]) {
      expect((await get(viewer, url)).statusCode).toBe(200);
    }
  });

  it('a viewer cannot save, change the design or restore (403 forbidden)', async () => {
    const { owner, viewer, project } = await team();
    await saveOperations(context.app, owner, project, 0, [insertSection()]);

    const save = await saveOperations(context.app, viewer, project, 1, [insertSection(1)]);
    expect(save.statusCode).toBe(403);
    expect(save.json()).toMatchObject({ code: 'forbidden' });

    const tokens = await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/site/operations`,
      cookies: viewer.cookies,
      payload: {
        baseVersion: 0,
        operations: [{ type: 'updateTokens', patch: { colors: { primary: '#000000' } } }],
      },
    });
    expect(tokens.statusCode).toBe(403);

    expect((await restore(viewer, project, 0, 1)).statusCode).toBe(403);
  });

  it('an editor can save and restore', async () => {
    const { editor, project } = await team();
    const save = await saveOperations(context.app, editor, project, 0, [insertSection()]);
    expect(save.statusCode).toBe(200);
    expect((await restore(editor, project, 0, 1)).statusCode).toBe(200);
  });

  it('someone who is not a member gets 404 everywhere, as if the project did not exist', async () => {
    const { stranger, project } = await team();
    const base = `/api/projects/${project.id}`;
    for (const url of [base, `${base}/site`, `${base}/pages/${project.homePageId}`]) {
      expect((await get(stranger, url)).statusCode).toBe(404);
    }
    const save = await saveOperations(context.app, stranger, project, 0, [insertSection()]);
    expect(save.statusCode).toBe(404);
    expect((await restore(stranger, project, 0, 0)).statusCode).toBe(404);
  });
});

describe('hasRole', () => {
  it('ranks owner above editor above viewer', () => {
    expect(hasRole('owner', 'editor')).toBe(true);
    expect(hasRole('editor', 'editor')).toBe(true);
    expect(hasRole('viewer', 'editor')).toBe(false);
    expect(hasRole('viewer', 'viewer')).toBe(true);
    expect(hasRole('editor', 'owner')).toBe(false);
  });
});
