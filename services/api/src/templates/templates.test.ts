import { describe, expect, it } from 'vitest';

import { memoryStorage } from '../media/storage.js';
import { addProjectMember } from '../projects/members.js';
import {
  createProject,
  insertSection,
  multipart,
  registerUser,
  saveOperations,
  useTestApp,
} from '../test/helpers.js';
import { testImage } from '../test/images.js';

describe('templates', () => {
  const context = useTestApp({ storage: memoryStorage() });

  const json = <T>(response: { json: () => unknown }) => response.json() as T;

  it('keep a frozen copy of a site, apart from the sites, and make new sites from it', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/media`,
      cookies: owner.cookies,
      ...multipart(await testImage(64, 64), 'hlyab.png', 'image/png'),
    });

    const saved = await context.app.inject({
      method: 'POST',
      url: '/api/templates',
      cookies: owner.cookies,
      payload: { projectId: project.id, name: 'Моята пекарна' },
    });
    expect(saved.statusCode).toBe(201);
    const template = json<{ id: string; name: string; pageCount: number }>(saved);
    expect(template).toMatchObject({ name: 'Моята пекарна', pageCount: 1 });

    // A change to the site afterwards does not reach the template.
    const later = await saveOperations(context.app, owner, project, 0, [
      insertSection(0, 'По-късно'),
    ]);
    expect(later.statusCode).toBe(200);

    const list = await context.app.inject({
      method: 'GET',
      url: '/api/templates',
      cookies: owner.cookies,
    });
    expect(json<{ items: { id: string }[] }>(list).items.map((item) => item.id)).toEqual([
      template.id,
    ]);
    const projects = await context.app.inject({
      method: 'GET',
      url: '/api/projects',
      cookies: owner.cookies,
    });
    expect(json<{ items: { id: string }[] }>(projects).items.map((item) => item.id)).toEqual([
      project.id,
    ]);

    const made = await context.app.inject({
      method: 'POST',
      url: `/api/templates/${template.id}/sites`,
      cookies: owner.cookies,
      payload: { name: 'Втора пекарна' },
    });
    expect(made.statusCode).toBe(201);
    const site = json<{ id: string; name: string }>(made);
    expect(site.name).toBe('Втора пекарна');
    const page = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${site.id}/site`,
      cookies: owner.cookies,
    });
    expect(page.statusCode).toBe(200);
    expect(JSON.stringify(page.json())).not.toContain('По-късно');
    expect(
      json<{ items: { id: string }[] }>(
        await context.app.inject({ method: 'GET', url: '/api/projects', cookies: owner.cookies }),
      ).items.map((item) => item.id),
    ).toContain(site.id);

    const removed = await context.app.inject({
      method: 'DELETE',
      url: `/api/templates/${template.id}`,
      cookies: owner.cookies,
    });
    expect(removed.statusCode).toBe(204);
    expect(
      json<{ items: unknown[] }>(
        await context.app.inject({ method: 'GET', url: '/api/templates', cookies: owner.cookies }),
      ).items,
    ).toEqual([]);
    // The site made from it stays.
    expect(
      (
        await context.app.inject({
          method: 'GET',
          url: `/api/projects/${site.id}`,
          cookies: owner.cookies,
        })
      ).statusCode,
    ).toBe(200);
  });

  it('are made by editors of a site and used only by their owner', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    const viewer = await registerUser(context.app);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    const asViewer = await context.app.inject({
      method: 'POST',
      url: '/api/templates',
      cookies: viewer.cookies,
      payload: { projectId: project.id, name: 'Чужд' },
    });
    expect(asViewer.statusCode).toBe(403);

    const saved = await context.app.inject({
      method: 'POST',
      url: '/api/templates',
      cookies: owner.cookies,
      payload: { projectId: project.id, name: 'Мой' },
    });
    const template = json<{ id: string }>(saved);
    const stranger = await registerUser(context.app);
    for (const request of [
      {
        method: 'POST' as const,
        url: `/api/templates/${template.id}/sites`,
        payload: { name: 'X' },
      },
      { method: 'DELETE' as const, url: `/api/templates/${template.id}` },
    ]) {
      expect((await context.app.inject({ ...request, cookies: stranger.cookies })).statusCode).toBe(
        404,
      );
    }
    // A site is not a template.
    expect(
      (
        await context.app.inject({
          method: 'DELETE',
          url: `/api/templates/${project.id}`,
          cookies: owner.cookies,
        })
      ).statusCode,
    ).toBe(404);
    const empty = await context.app.inject({
      method: 'POST',
      url: '/api/templates',
      cookies: owner.cookies,
      payload: { projectId: project.id, name: '  ' },
    });
    expect(empty.statusCode).toBe(400);
  });
});
