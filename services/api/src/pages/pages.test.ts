import { newBlock } from '@ssb/blocks';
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

describe('pages', () => {
  const context = useTestApp();

  async function loadPage(user: TestUser, project: TestProject, pageId = project.homePageId) {
    return context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/pages/${pageId}`,
      cookies: user.cookies,
    });
  }

  describe('GET /api/projects/:projectId/pages/:pageId', () => {
    it('loads a page with its version', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      const response = await loadPage(user, project);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ version: 0, page: { id: project.homePageId } });
    });

    it('answers 404 for a page of another project', async () => {
      const user = await registerUser(context.app);
      const mine = await createProject(context.app, user, 'Моят');
      const other = await createProject(context.app, user, 'Друг');
      const response = await loadPage(user, mine, other.homePageId);
      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({ code: 'not_found' });
    });
  });

  describe('POST /api/projects/:projectId/pages/:pageId/operations', () => {
    it('applies valid operations and raises the version by one', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);

      const response = await saveOperations(context.app, user, project, 0, [
        insertSection(0, 'Добре дошли'),
        insertSection(1, 'За нас'),
      ]);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ version: 1 });

      const page = (await loadPage(user, project)).json();
      expect(page.version).toBe(1);
      expect(
        page.page.root.children.map(
          (section: { children: { props: { text: string } }[] }) => section.children[0]?.props.text,
        ),
      ).toEqual(['Добре дошли', 'За нас']);
    });

    it('refuses an old base version with the current version', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      await saveOperations(context.app, user, project, 0, [insertSection()]);

      const response = await saveOperations(context.app, user, project, 0, [insertSection()]);
      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ code: 'version_conflict', currentVersion: 1 });
    });

    it('refuses operations with a wrong shape', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      for (const operations of [
        [{ type: 'explode', id: 'root' }],
        [{ type: 'remove' }],
        [{ type: 'remove', id: 'Not A Valid Id' }],
        [],
        'remove everything',
      ]) {
        const response = await saveOperations(context.app, user, project, 0, operations as never);
        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject({ code: 'invalid_operations' });
      }
    });

    it('refuses more than 500 operations', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      const operations = Array.from({ length: 501 }, (_, index) => insertSection(index));
      const response = await saveOperations(context.app, user, project, 0, operations);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ code: 'invalid_operations' });
    });

    it('refuses operations on blocks that do not exist, and saves nothing (all or nothing)', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);

      const response = await saveOperations(context.app, user, project, 0, [
        insertSection(),
        { type: 'remove', id: 'no-such-block' },
      ]);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ code: 'invalid_operations' });

      const page = (await loadPage(user, project)).json();
      expect(page.version).toBe(0);
      expect(page.page.root.children).toEqual([]);
    });

    it('refuses a block where its type is not allowed (checked with the block registry)', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      // A heading cannot sit directly in the page root, only inside a section or column.
      const response = await saveOperations(context.app, user, project, 0, [
        { type: 'insert', parentId: 'root', index: 0, block: newBlock('heading', { id: 'title' }) },
      ]);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ code: 'invalid_operations' });
    });

    it('refuses props that the block type does not accept', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      await saveOperations(context.app, user, project, 0, [insertSection()]);
      const page = (await loadPage(user, project)).json();
      const headingId: string = page.page.root.children[0].children[0].id;

      const response = await saveOperations(context.app, user, project, 1, [
        { type: 'updateProps', id: headingId, patch: { level: 99 } },
      ]);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ code: 'invalid_operations' });
    });

    it('answers 404 for a page that does not exist', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      const response = await saveOperations(
        context.app,
        user,
        project,
        0,
        [insertSection()],
        'nope',
      );
      expect(response.statusCode).toBe(404);
    });
  });
});
