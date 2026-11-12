import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { media, pages, projectMembers, projects, users } from '../db/schema.js';
import { type FileStorage, memoryStorage } from '../media/storage.js';
import { subdomainPublisher } from '../publishing/publish.js';
import { createProject, multipart, registerUser, useTestApp } from '../test/helpers.js';
import { testImage } from '../test/images.js';
import { mediaKeys } from './delete.js';
import { addProjectMember } from './members.js';

describe('mediaKeys', () => {
  it('lists every upload and its smaller versions once', () => {
    expect(
      mediaKeys([
        { fileName: 'a.jpg', variants: [{ url: '/media/a-480.webp' }, { url: '/media/a.jpg' }] },
        { fileName: 'b.png', variants: [] },
      ]),
    ).toEqual(['a.jpg', 'a-480.webp', 'b.png']);
  });
});

/** The API with publishing to a temporary folder and pictures in memory (or the given store). */
function useDeleteApp(storage: FileStorage = memoryStorage()) {
  const root = mkdtempSync(join(tmpdir(), 'ssb-delete-'));
  const sites = { root, baseDomain: 'sites.example.bg', scheme: 'https' as const };
  const context = useTestApp({ storage, publishing: { publisher: subdomainPublisher(sites) } });

  /** An owner's project with a picture, published; plus an editor and a viewer. */
  async function publishedSite() {
    const owner = await registerUser(context.app);
    const editor = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    const upload = await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/media`,
      cookies: owner.cookies,
      ...multipart(await testImage(600, 400), 'hlyab.jpg', 'image/jpeg'),
    });
    expect(upload.statusCode).toBe(201);
    const published = await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/publish`,
      cookies: owner.cookies,
    });
    expect(published.statusCode).toBe(200);
    const [row] = await context.db.select().from(projects).where(eq(projects.id, project.id));
    return { owner, editor, viewer, project, siteFolder: join(root, row!.siteName!) };
  }

  const remove = (cookies: Record<string, string>, projectId: string) =>
    context.app.inject({ method: 'DELETE', url: `/api/projects/${projectId}`, cookies });

  return { context, publishedSite, remove };
}

describe('DELETE /projects/{projectId}', () => {
  const storage = memoryStorage();
  const { context, publishedSite, remove } = useDeleteApp(storage);

  it('deletes everything of the project: rows, pictures and the published site', async () => {
    const { owner, project, siteFolder } = await publishedSite();
    const other = await createProject(context.app, owner, 'Друг сайт');
    expect(storage.files.size).toBeGreaterThan(0);
    expect(existsSync(join(siteFolder, 'index.html'))).toBe(true);

    expect((await remove(owner.cookies, project.id)).statusCode).toBe(204);

    expect(await context.db.select().from(projects).where(eq(projects.id, project.id))).toEqual([]);
    expect(await context.db.select().from(pages).where(eq(pages.projectId, project.id))).toEqual(
      [],
    );
    expect(await context.db.select().from(media)).toEqual([]);
    expect(storage.files.size).toBe(0);
    expect(existsSync(siteFolder)).toBe(false);
    // Gone for everyone, and the owner's other projects stay.
    expect((await remove(owner.cookies, project.id)).statusCode).toBe(404);
    const list = await context.app.inject({
      method: 'GET',
      url: '/api/projects',
      cookies: owner.cookies,
    });
    expect(list.json().items.map((item: { id: string }) => item.id)).toEqual([other.id]);
  });

  it('lets only the owner delete; strangers do not learn it exists', async () => {
    const { editor, viewer, project } = await publishedSite();
    const stranger = await registerUser(context.app);
    expect((await remove(editor.cookies, project.id)).statusCode).toBe(403);
    expect((await remove(viewer.cookies, project.id)).statusCode).toBe(403);
    expect((await remove(stranger.cookies, project.id)).statusCode).toBe(404);
    expect((await remove({}, project.id)).statusCode).toBe(401);
    expect(
      await context.db.select().from(projects).where(eq(projects.id, project.id)),
    ).toHaveLength(1);
  });
});

describe('DELETE /projects/{projectId} when the pictures cannot be removed', () => {
  const working = memoryStorage();
  const broken: FileStorage = {
    ...working,
    delete: async () => {
      throw new Error('storage down');
    },
  };
  const { context, publishedSite, remove } = useDeleteApp(broken);

  it('still deletes the project and takes the site offline', async () => {
    const { owner, project, siteFolder } = await publishedSite();
    expect((await remove(owner.cookies, project.id)).statusCode).toBe(204);
    expect(await context.db.select().from(projects).where(eq(projects.id, project.id))).toEqual([]);
    expect(existsSync(siteFolder)).toBe(false);
  });
});

describe('DELETE /auth/me', () => {
  const storage = memoryStorage();
  const { context, publishedSite } = useDeleteApp(storage);

  it("deletes the person's own sites and leaves shared sites to the others", async () => {
    // The person owns one site alone (published, with a picture), owns one with someone else,
    // and edits a third person's site.
    const { owner: person, siteFolder } = await publishedSite();
    const partner = await registerUser(context.app);
    const shared = await createProject(context.app, person, 'Общ сайт');
    await addProjectMember(context.db, shared.id, partner.id, 'owner');
    const other = await registerUser(context.app);
    const theirs = await createProject(context.app, other, 'Чужд сайт');
    await addProjectMember(context.db, theirs.id, person.id, 'editor');

    const answer = await context.app.inject({
      method: 'DELETE',
      url: '/api/auth/me',
      cookies: person.cookies,
    });
    expect(answer.statusCode).toBe(204);

    const left = await context.db.select({ id: projects.id }).from(projects);
    expect(left.map((row) => row.id).sort()).toEqual([shared.id, theirs.id].sort());
    expect(existsSync(siteFolder)).toBe(false);
    expect(storage.files.size).toBe(0);
    expect(await context.db.select().from(users).where(eq(users.id, person.id))).toEqual([]);
    const members = await context.db.select().from(projectMembers);
    expect(members.some((member) => member.userId === person.id)).toBe(false);
    expect(members).toContainEqual(
      expect.objectContaining({ projectId: shared.id, userId: partner.id, role: 'owner' }),
    );

    // The session is gone with the person.
    const me = await context.app.inject({ url: '/api/auth/me', cookies: person.cookies });
    expect(me.statusCode).toBe(401);
  });

  it('needs a session', async () => {
    const answer = await context.app.inject({ method: 'DELETE', url: '/api/auth/me' });
    expect(answer.statusCode).toBe(401);
  });
});
