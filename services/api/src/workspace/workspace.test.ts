import { newBlock } from '@ssb/blocks';
import { eq } from 'drizzle-orm';
import { posts, projects, projectMembers } from '../db/schema.js';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../media/storage.js';
import { addProjectMember } from '../projects/members.js';
import {
  createProject,
  multipart,
  registerUser,
  sectionBlock,
  useTestApp,
} from '../test/helpers.js';
import { testImage } from '../test/images.js';
import { remapMedia } from './duplicate.js';

describe('durable workspace', () => {
  const storage = memoryStorage();
  const context = useTestApp({ storage });
  it('keeps personal sections across projects and enforces member roles', async () => {
    const owner = await registerUser(context.app);
    const other = await registerUser(context.app);
    const source = await createProject(context.app, owner);
    const target = await createProject(context.app, owner);
    const url = `/api/projects/${source.id}/workspace`;
    expect(
      (await context.app.inject({ method: 'GET', url: `${url}?kind=section` })).statusCode,
    ).toBe(401);
    await addProjectMember(context.db, source.id, other.id, 'viewer');
    const input = { kind: 'section', name: 'Header', data: sectionBlock() };
    expect(
      (await context.app.inject({ method: 'POST', url, cookies: other.cookies, payload: input }))
        .statusCode,
    ).toBe(403);
    expect(
      (await context.app.inject({ method: 'POST', url, cookies: owner.cookies, payload: input }))
        .statusCode,
    ).toBe(201);
    const saved = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${target.id}/workspace?kind=section`,
      cookies: owner.cookies,
    });
    expect(saved.json().items).toHaveLength(1);
    expect(
      (
        await context.app.inject({
          method: 'GET',
          url: `${url}?kind=section`,
          cookies: other.cookies,
        })
      ).json().items,
    ).toHaveLength(0);
  });
  it('restores the complete page set and theme atomically, detects conflicts and backs up first', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const base = `/api/projects/${project.id}`;
    const url = `${base}/workspace`;
    const block = sectionBlock('Original title');
    await context.app.inject({
      method: 'POST',
      url: `${base}/pages/${project.homePageId}/operations`,
      cookies: user.cookies,
      payload: {
        baseVersion: 0,
        operations: [{ type: 'insert', parentId: 'root', index: 0, block }],
      },
    });
    const saved = await context.app.inject({
      method: 'POST',
      url,
      cookies: user.cookies,
      payload: { kind: 'version', name: 'First', data: {} },
    });
    expect(saved.statusCode).toBe(201);
    const checkpoint = saved.json();
    expect(checkpoint.data.pages).toHaveLength(1);
    const stale = (
      await context.app.inject({ method: 'GET', url: `${url}?kind=version`, cookies: user.cookies })
    ).json();
    expect(stale.items[0].data).toBeNull();
    await context.app.inject({
      method: 'POST',
      url: `${base}/pages/${project.homePageId}/operations`,
      cookies: user.cookies,
      payload: {
        baseVersion: 1,
        operations: [
          { type: 'updateProps', id: block.children[0]!.id, patch: { text: 'Changed title' } },
        ],
      },
    });
    await context.db
      .update(projects)
      .set({
        name: 'Changed name',
        settings: { ...checkpoint.data.settings, name: 'Changed name' },
        tokens: {
          ...checkpoint.data.tokens,
          colors: { ...checkpoint.data.tokens.colors, primary: '#ff0000' },
        },
        siteVersion: 1,
      })
      .where(eq(projects.id, project.id));
    await context.app.inject({
      method: 'POST',
      url: `${base}/pages`,
      cookies: user.cookies,
      payload: { title: 'Second' },
    });
    expect(
      (
        await context.app.inject({
          method: 'POST',
          url: `${url}/${checkpoint.id}/restore`,
          cookies: user.cookies,
          payload: { revision: stale.revision, backupName: 'Backup' },
        })
      ).statusCode,
    ).toBe(409);
    const current = (
      await context.app.inject({ method: 'GET', url: `${url}?kind=version`, cookies: user.cookies })
    ).json();
    const previousVersion = (
      await context.app.inject({
        method: 'GET',
        url: `${base}/pages/${project.homePageId}`,
        cookies: user.cookies,
      })
    ).json().version;
    const restored = await context.app.inject({
      method: 'POST',
      url: `${url}/${checkpoint.id}/restore`,
      cookies: user.cookies,
      payload: { revision: current.revision, backupName: 'Backup' },
    });
    expect(restored.statusCode, restored.body).toBe(200);
    const restoredSite = (
      await context.app.inject({ method: 'GET', url: `${base}/site`, cookies: user.cookies })
    ).json();
    expect(restoredSite.pages).toHaveLength(1);
    expect(restoredSite.tokens).toEqual(checkpoint.data.tokens);
    expect(restoredSite.settings).toEqual(checkpoint.data.settings);
    const restoredPage = (
      await context.app.inject({
        method: 'GET',
        url: `${base}/pages/${project.homePageId}`,
        cookies: user.cookies,
      })
    ).json();
    expect(restoredPage.page.root.children[0].children[0].props.text).toBe('Original title');
    expect(restoredPage.version).toBe(previousVersion + 1);
    const versions = (
      await context.app.inject({ method: 'GET', url: `${url}?kind=version`, cookies: user.cookies })
    ).json().items;
    expect(versions).toHaveLength(2);
    const backup = versions.find((entry: { name: string }) => entry.name === 'Backup');
    const detail = (
      await context.app.inject({ method: 'GET', url: `${url}/${backup.id}`, cookies: user.cookies })
    ).json();
    expect(detail.data.pages).toHaveLength(2);
  });
  it('copies image bytes and rewrites references so deleting the source leaves the copy intact', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const base = `/api/projects/${project.id}`;
    const picture = (
      await context.app.inject({
        method: 'POST',
        url: `${base}/media`,
        cookies: user.cookies,
        ...multipart(await testImage(1000, 500), 'photo.png', 'image/png'),
      })
    ).json();
    const block = newBlock('section', {
      id: 'section',
      children: [newBlock('image', { id: 'photo', props: { src: picture.url, alt: 'Picture' } })],
    });
    const document = (
      await context.app.inject({
        method: 'GET',
        url: `${base}/pages/${project.homePageId}`,
        cookies: user.cookies,
      })
    ).json();
    expect(
      (
        await context.app.inject({
          method: 'POST',
          url: `${base}/pages/${project.homePageId}/operations`,
          cookies: user.cookies,
          payload: {
            baseVersion: document.version,
            operations: [{ type: 'insert', parentId: document.page.root.id, index: 0, block }],
          },
        })
      ).statusCode,
    ).toBe(200);
    const copied = await context.app.inject({
      method: 'POST',
      url: `${base}/duplicate`,
      cookies: user.cookies,
      payload: { name: 'Copy' },
    });
    expect(copied.statusCode, copied.body).toBe(201);
    const copy = copied.json();
    expect(copy.url).toBeNull();
    expect(copy.role).toBe('owner');
    const page = (
      await context.app.inject({
        method: 'GET',
        url: `/api/projects/${copy.id}/pages/${copy.homePageId}`,
        cookies: user.cookies,
      })
    ).json().page;
    const copiedUrl = page.root.children[0].children[0].props.src;
    expect(copiedUrl).not.toBe(picture.url);
    expect(
      (await context.app.inject({ method: 'DELETE', url: base, cookies: user.cookies })).statusCode,
    ).toBe(204);
    expect((await context.app.inject({ method: 'GET', url: copiedUrl })).statusCode).toBe(200);
  });
  it('copies published and scheduled articles as drafts without copying the team', async () => {
    const user = await registerUser(context.app);
    const guest = await registerUser(context.app);
    const project = await createProject(context.app, user);
    await addProjectMember(context.db, project.id, guest.id, 'editor');
    for (const status of ['published', 'scheduled'] as const)
      await context.db.insert(posts).values({
        projectId: project.id,
        title: status,
        slug: status,
        status,
        body: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Article text' }] }],
        },
        excerpt: '',
        authorId: user.id,
        publishedAt: new Date(),
        publishAt: new Date(),
      });
    const copy = (
      await context.app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/duplicate`,
        cookies: user.cookies,
        payload: { name: 'Copy' },
      })
    ).json();
    const articles = await context.db.select().from(posts).where(eq(posts.projectId, copy.id));
    expect(articles).toHaveLength(2);
    expect(
      articles.every(
        (article) =>
          article.status === 'draft' && article.publishAt === null && article.publishedAt === null,
      ),
    ).toBe(true);
    expect(
      await context.db.select().from(projectMembers).where(eq(projectMembers.projectId, copy.id)),
    ).toHaveLength(1);
    expect(
      (await context.db.select().from(posts).where(eq(posts.projectId, project.id))).every(
        (article) => article.status !== 'draft',
      ),
    ).toBe(true);
  });
  it('remaps nested image URLs without changing text or mutating the source', () => {
    const source = {
      src: '/media/a.png',
      nested: [{ src: '/media/a.png' }],
      text: 'a.png',
      gallery: '/media/a.png | Caption\n/media/a.png | Another',
    };
    expect(remapMedia(source, new Map([['/media/a.png', '/media/b.png']]))).toEqual({
      src: '/media/b.png',
      nested: [{ src: '/media/b.png' }],
      text: 'a.png',
      gallery: '/media/b.png | Caption\n/media/b.png | Another',
    });
    expect(source.src).toBe('/media/a.png');
  });
});
