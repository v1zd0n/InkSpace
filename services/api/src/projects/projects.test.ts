import { defaultTokens } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import {
  createProject,
  insertSection,
  registerUser,
  saveOperations,
  useTestApp,
} from '../test/helpers.js';

describe('projects', () => {
  const context = useTestApp();

  describe('POST /api/projects', () => {
    it('creates a project owned by the user, with an empty home page', async () => {
      const user = await registerUser(context.app);
      const response = await context.app.inject({
        method: 'POST',
        url: '/api/projects',
        cookies: user.cookies,
        payload: { name: '  Пекарна  ' },
      });

      expect(response.statusCode).toBe(201);
      const project = response.json();
      expect(project).toEqual({
        id: expect.any(String),
        name: 'Пекарна',
        role: 'owner',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        publishedAt: null,
        url: null,
        homePageId: expect.any(String),
        favourite: false,
        archived: false,
        pageCount: 1,
        preview: {
          colours: {
            background: defaultTokens.colors.background,
            text: defaultTokens.colors.text,
            primary: defaultTokens.colors.primary,
          },
          blocks: [],
        },
      });
      expect(new Date(project.createdAt).toISOString()).toBe(project.createdAt);

      const page = await context.app.inject({
        method: 'GET',
        url: `/api/projects/${project.id}/pages/${project.homePageId}`,
        cookies: user.cookies,
      });
      expect(page.json()).toMatchObject({
        version: 0,
        page: { id: project.homePageId, slug: '', root: { type: 'page', children: [] } },
      });
    });

    it('refuses an empty or too long name', async () => {
      const user = await registerUser(context.app);
      for (const [name, code] of [
        ['   ', 'required'],
        ['я'.repeat(101), 'too_long'],
      ]) {
        const response = await context.app.inject({
          method: 'POST',
          url: '/api/projects',
          cookies: user.cookies,
          payload: { name },
        });
        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject({
          code: 'validation_failed',
          fields: { name: code },
        });
      }
    });

    it('needs a session', async () => {
      const response = await context.app.inject({
        method: 'POST',
        url: '/api/projects',
        payload: { name: 'Сайт' },
      });
      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({ code: 'unauthorized' });
    });
  });

  describe('GET /api/projects', () => {
    it('lists only the user’s own projects, the last changed first', async () => {
      const user = await registerUser(context.app);
      const other = await registerUser(context.app);
      const first = await createProject(context.app, user, 'Първи');
      await createProject(context.app, user, 'Втори');
      await createProject(context.app, other, 'Чужд');

      // Changing the first project moves it to the top.
      await saveOperations(context.app, user, first, 0, [insertSection()]);

      const response = await context.app.inject({
        method: 'GET',
        url: '/api/projects',
        cookies: user.cookies,
      });
      expect(response.statusCode).toBe(200);
      expect(response.json().items.map((project: { name: string }) => project.name)).toEqual([
        'Първи',
        'Втори',
      ]);
    });

    it('needs a session', async () => {
      const response = await context.app.inject({ method: 'GET', url: '/api/projects' });
      expect(response.statusCode).toBe(401);
    });
  });

  describe('GET /api/projects/:projectId', () => {
    it('opens the user’s project', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user, 'Портфолио');
      const response = await context.app.inject({
        method: 'GET',
        url: `/api/projects/${project.id}`,
        cookies: user.cookies,
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ id: project.id, name: 'Портфолио', role: 'owner' });
    });

    it('answers 404 for someone else’s project and for ids that do not exist', async () => {
      const owner = await registerUser(context.app);
      const stranger = await registerUser(context.app);
      const project = await createProject(context.app, owner);

      for (const id of [project.id, '00000000-0000-4000-8000-000000000000', 'not-a-uuid']) {
        const response = await context.app.inject({
          method: 'GET',
          url: `/api/projects/${id}`,
          cookies: stranger.cookies,
        });
        expect(response.statusCode).toBe(404);
        expect(response.json()).toMatchObject({ code: 'not_found' });
      }
    });
  });

  describe('GET /api/projects/:projectId/site', () => {
    it('returns the settings, the default tokens and the list of pages', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user, 'Сайт');
      const response = await context.app.inject({
        method: 'GET',
        url: `/api/projects/${project.id}/site`,
        cookies: user.cookies,
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        version: 0,
        settings: { name: 'Сайт', language: 'bg' },
        tokens: defaultTokens,
        pages: [{ id: project.homePageId, slug: '', title: 'Начало' }],
      });
    });
  });

  describe('POST /api/projects/:projectId/site/operations', () => {
    it('changes the design tokens and raises the site version', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      const response = await context.app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/site/operations`,
        cookies: user.cookies,
        payload: {
          baseVersion: 0,
          operations: [{ type: 'updateTokens', patch: { colors: { primary: '#112233' } } }],
        },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ version: 1 });

      const site = await context.app.inject({
        method: 'GET',
        url: `/api/projects/${project.id}/site`,
        cookies: user.cookies,
      });
      expect(site.json()).toMatchObject({ version: 1, tokens: { colors: { primary: '#112233' } } });
    });

    it('refuses an old base version and invalid operations', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      const url = `/api/projects/${project.id}/site/operations`;
      const ok = { type: 'updateTokens', patch: { colors: { primary: '#112233' } } };
      await context.app.inject({
        method: 'POST',
        url,
        cookies: user.cookies,
        payload: { baseVersion: 0, operations: [ok] },
      });

      const conflict = await context.app.inject({
        method: 'POST',
        url,
        cookies: user.cookies,
        payload: { baseVersion: 0, operations: [ok] },
      });
      expect(conflict.statusCode).toBe(409);
      expect(conflict.json()).toMatchObject({ code: 'version_conflict', currentVersion: 1 });

      const invalid = await context.app.inject({
        method: 'POST',
        url,
        cookies: user.cookies,
        payload: {
          baseVersion: 1,
          operations: [{ type: 'updateTokens', patch: { colors: { primary: 'red' } } }],
        },
      });
      expect(invalid.statusCode).toBe(400);
      expect(invalid.json()).toMatchObject({ code: 'invalid_operations' });
    });
  });
});
