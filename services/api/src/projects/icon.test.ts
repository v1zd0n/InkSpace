import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { projects } from '../db/schema.js';
import { memoryStorage } from '../media/storage.js';
import { subdomainPublisher } from '../publishing/publish.js';
import { createProject, multipart, registerUser, useTestApp } from '../test/helpers.js';
import { testImage } from '../test/images.js';
import { addProjectMember } from './members.js';

describe('the icon of a published site', () => {
  const root = mkdtempSync(join(tmpdir(), 'ssb-icon-'));
  const sites = { root, baseDomain: 'sites.example.bg', scheme: 'https' as const };
  const context = useTestApp({
    storage: memoryStorage(),
    publishing: { publisher: subdomainPublisher(sites) },
  });

  async function projectWithPicture() {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    const upload = await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/media`,
      cookies: owner.cookies,
      ...multipart(await testImage(256, 256), 'ikona.png', 'image/png'),
    });
    expect(upload.statusCode).toBe(201);
    const fileName = upload.json<{ url: string }>().url.replace(/^\/media\//, '');
    return { owner, project, fileName };
  }

  const save = (cookies: Record<string, string>, projectId: string, icon: string | null) =>
    context.app.inject({
      method: 'PUT',
      url: `/api/projects/${projectId}/icon`,
      cookies,
      payload: { icon },
    });

  it('is made from the name until a picture of the project is chosen, then that one', async () => {
    const { owner, project, fileName } = await projectWithPicture();
    const read = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/icon`,
      cookies: owner.cookies,
    });
    expect(read.json()).toEqual({ icon: null });

    const saved = await save(owner.cookies, project.id, fileName);
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual({ icon: fileName });

    const published = await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/publish`,
      cookies: owner.cookies,
    });
    expect(published.statusCode).toBe(200);
    const [row] = await context.db.select().from(projects).where(eq(projects.id, project.id));
    const folder = join(root, row!.siteName!);
    expect(readFileSync(join(folder, 'index.html'), 'utf8')).toContain(
      `<link rel="icon" href="/media/${fileName}">`,
    );
    expect(existsSync(join(folder, 'media', fileName))).toBe(true);
    expect(existsSync(join(folder, 'favicon.svg'))).toBe(false);

    expect((await save(owner.cookies, project.id, null)).json()).toEqual({ icon: null });
  });

  it('takes only a picture of the same project, and only from an editor or the owner', async () => {
    const { owner, project, fileName } = await projectWithPicture();
    const other = await projectWithPicture();
    const foreign = await save(owner.cookies, project.id, other.fileName);
    expect(foreign.statusCode).toBe(400);
    expect(foreign.json()).toMatchObject({
      code: 'validation_failed',
      fields: { icon: 'invalid' },
    });

    const viewer = await registerUser(context.app);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    expect((await save(viewer.cookies, project.id, fileName)).statusCode).toBe(403);
    const stranger = await registerUser(context.app);
    expect((await save(stranger.cookies, project.id, fileName)).statusCode).toBe(404);
  });
});
