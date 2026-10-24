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

describe('page versions', () => {
  const context = useTestApp();

  function listVersions(user: TestUser, project: TestProject, pageId = project.homePageId) {
    return context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/pages/${pageId}/versions`,
      cookies: user.cookies,
    });
  }

  function restore(user: TestUser, project: TestProject, version: number, baseVersion: number) {
    return context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/pages/${project.homePageId}/versions/${version}/restore`,
      cookies: user.cookies,
      payload: { baseVersion },
    });
  }

  async function loadPage(user: TestUser, project: TestProject) {
    const response = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/pages/${project.homePageId}`,
      cookies: user.cookies,
    });
    return response.json();
  }

  describe('GET …/versions', () => {
    it('lists every saved version, the newest first, with who saved it', async () => {
      const user = await registerUser(context.app, { name: 'Елена' });
      const project = await createProject(context.app, user);
      await saveOperations(context.app, user, project, 0, [insertSection(0), insertSection(1)]);
      await saveOperations(context.app, user, project, 1, [insertSection(2)]);

      const response = await listVersions(user, project);
      expect(response.statusCode).toBe(200);
      const { items } = response.json();
      expect(items).toEqual([
        {
          version: 2,
          kind: 'edit',
          operationCount: 1,
          restoredFrom: null,
          createdAt: expect.any(String),
          author: { id: user.id, name: 'Елена' },
        },
        expect.objectContaining({ version: 1, kind: 'edit', operationCount: 2 }),
        expect.objectContaining({ version: 0, kind: 'create', operationCount: 0 }),
      ]);
    });

    it('answers 404 for a page of a project the user cannot see', async () => {
      const owner = await registerUser(context.app);
      const stranger = await registerUser(context.app);
      const project = await createProject(context.app, owner);
      const response = await listVersions(stranger, project);
      expect(response.statusCode).toBe(404);
    });
  });

  describe('POST …/versions/:version/restore', () => {
    it('gives back exactly the page of that version, saved as a new version', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      await saveOperations(context.app, user, project, 0, [insertSection(0, 'Първа')]);
      const versionOne = await loadPage(user, project);
      await saveOperations(context.app, user, project, 1, [insertSection(1, 'Втора')]);
      await saveOperations(context.app, user, project, 2, [
        { type: 'remove', id: versionOne.page.root.children[0].id },
      ]);

      const response = await restore(user, project, 1, 3);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ version: 4, page: versionOne.page });

      const current = await loadPage(user, project);
      expect(current).toEqual({ version: 4, page: versionOne.page });

      // Nothing is lost: the restore is a new version, and the versions after 1 are still there.
      const { items } = (await listVersions(user, project)).json();
      expect(items.map((item: { version: number }) => item.version)).toEqual([4, 3, 2, 1, 0]);
      expect(items[0]).toMatchObject({ kind: 'restore', restoredFrom: 1 });
    });

    it('can go back to the empty page of version 0, and then forward again', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      const empty = await loadPage(user, project);
      await saveOperations(context.app, user, project, 0, [insertSection(0)]);
      const withSection = await loadPage(user, project);

      expect((await restore(user, project, 0, 1)).json()).toEqual({ version: 2, page: empty.page });
      expect((await restore(user, project, 1, 2)).json()).toEqual({
        version: 3,
        page: withSection.page,
      });
    });

    it('refuses an old base version', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      await saveOperations(context.app, user, project, 0, [insertSection()]);
      const response = await restore(user, project, 0, 0);
      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ code: 'version_conflict', currentVersion: 1 });
    });

    it('answers 404 for a version that does not exist', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      await saveOperations(context.app, user, project, 0, [insertSection()]);
      expect((await restore(user, project, 7, 1)).statusCode).toBe(404);
    });

    it('refuses to restore the version the page already has', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      await saveOperations(context.app, user, project, 0, [insertSection()]);
      const response = await restore(user, project, 1, 1);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ code: 'already_current' });
    });
  });
});
