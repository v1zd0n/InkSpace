import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../app.js';
import { posts } from '../db/schema.js';
import { memoryStorage } from '../media/storage.js';
import { addProjectMember } from '../projects/members.js';
import { refreshSite, subdomainPublisher } from '../publishing/publish.js';
import {
  createProject,
  insertSection,
  registerUser,
  saveOperations,
  type TestProject,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import { publishDuePosts } from './posts.js';
import { startPostScheduler } from './schedule.js';

const paragraph = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const body = (...texts: string[]) => ({ type: 'doc', content: texts.map(paragraph) });

const stadium = {
  title: 'Римският стадион',
  body: body('Под главната улица на Пловдив.'),
  categories: [' Пловдив ', 'Античност', 'Пловдив'],
};

describe('the blog’s posts', () => {
  const context = useTestApp();
  const root = mkdtempSync(join(tmpdir(), 'ssb-blog-'));
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({
      db: context.db,
      storage: memoryStorage(),
      publishing: {
        publisher: subdomainPublisher({ root, baseDomain: 'localhost:3000', scheme: 'http' }),
      },
      logger: false,
    });
  });
  afterAll(() => app.close());

  const call = (
    user: TestUser,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    payload?: object,
  ) =>
    app.inject({ method, url: `/api${url}`, cookies: user.cookies, ...(payload && { payload }) });

  const create = (user: TestUser, project: TestProject, fields: object = stadium) =>
    call(user, 'POST', `/projects/${project.id}/posts`, fields);

  async function ownerWithProject(name?: string) {
    const owner = await registerUser(app);
    const project = await createProject(app, owner, name);
    return { owner, project };
  }

  describe('writing', () => {
    it('starts a draft with an address from the title, an excerpt and tidy categories', async () => {
      const { owner, project } = await ownerWithProject();
      const response = await create(owner, project);
      expect(response.statusCode).toBe(201);
      expect(response.json()).toEqual({
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        title: 'Римският стадион',
        slug: 'rimskiyat-stadion',
        status: 'draft',
        categories: ['Пловдив', 'Античност'],
        publishAt: null,
        publishedAt: null,
        updatedAt: expect.any(String),
        createdAt: expect.any(String),
        body: stadium.body,
        excerpt: 'Под главната улица на Пловдив.',
        version: 1,
      });

      // The same title again gets the next free address; an own address and excerpt are kept.
      expect((await create(owner, project)).json().slug).toBe('rimskiyat-stadion-2');
      const own = await create(owner, project, {
        ...stadium,
        slug: 'stadion',
        excerpt: ' Кратко. ',
      });
      expect(own.json()).toMatchObject({ slug: 'stadion', excerpt: 'Кратко.' });
    });

    it('lists the posts without their text, the most recently changed first', async () => {
      const { owner, project } = await ownerWithProject();
      const first = (await create(owner, project, { ...stadium, title: 'Първа' })).json();
      await create(owner, project, { ...stadium, title: 'Втора' });
      await call(owner, 'PUT', `/projects/${project.id}/posts/${first.id}`, {
        ...stadium,
        title: 'Първа, поправена',
        baseVersion: 1,
      });

      const list = await call(owner, 'GET', `/projects/${project.id}/posts`);
      expect(list.statusCode).toBe(200);
      const items = list.json().items;
      expect(items.map((item: { title: string }) => item.title)).toEqual([
        'Първа, поправена',
        'Втора',
      ]);
      expect(items[0]).not.toHaveProperty('body');
    });

    it('saves on the version it was made on, and refuses an older one with 409', async () => {
      const { owner, project } = await ownerWithProject();
      const post = (await create(owner, project)).json();
      const url = `/projects/${project.id}/posts/${post.id}`;

      const saved = await call(owner, 'PUT', url, {
        ...stadium,
        body: body('Нов текст.'),
        baseVersion: 1,
      });
      expect(saved.statusCode).toBe(200);
      expect(saved.json()).toMatchObject({ version: 2, excerpt: 'Нов текст.', slug: post.slug });

      const stale = await call(owner, 'PUT', url, { ...stadium, baseVersion: 1 });
      expect(stale.statusCode).toBe(409);
      expect(stale.json()).toMatchObject({ code: 'version_conflict', currentVersion: 2 });

      expect((await call(owner, 'GET', url)).json()).toMatchObject({
        version: 2,
        body: body('Нов текст.'),
      });
    });

    it('gives a renamed post a free address, and keeps its own when it has it', async () => {
      const { owner, project } = await ownerWithProject();
      await create(owner, project, { ...stadium, title: 'Музеят' });
      const post = (await create(owner, project, { ...stadium, title: 'Друго' })).json();
      const url = `/projects/${project.id}/posts/${post.id}`;
      const renamed = await call(owner, 'PUT', url, {
        ...stadium,
        title: 'Музеят',
        baseVersion: 1,
      });
      expect(renamed.json().slug).toBe('muzeyat-2');
      const again = await call(owner, 'PUT', url, { ...stadium, title: 'Музеят', baseVersion: 2 });
      expect(again.json().slug).toBe('muzeyat-2');
    });

    it('refuses an empty title, a bad address and a text that is not a document', async () => {
      const { owner, project } = await ownerWithProject();
      const empty = await create(owner, project, { ...stadium, title: '  ' });
      expect(empty.statusCode).toBe(400);
      expect(empty.json().fields).toEqual({ title: 'required' });
      expect((await create(owner, project, { ...stadium, slug: 'Не Така' })).statusCode).toBe(400);
      expect((await create(owner, project, { ...stadium, body: '<p>html</p>' })).statusCode).toBe(
        400,
      );
      // Nested deeper than any editor would: refused by the content check.
      let deep: object = paragraph('дълбоко');
      for (let level = 0; level < 25; level += 1) deep = { type: 'blockquote', content: [deep] };
      const tooDeep = await create(owner, project, {
        ...stadium,
        body: { type: 'doc', content: [deep] },
      });
      expect(tooDeep.statusCode).toBe(400);
      expect(tooDeep.json().fields).toEqual({ body: 'invalid' });
      expect((await call(owner, 'GET', `/projects/${project.id}/posts`)).json().items).toEqual([]);
    });

    it('deletes a post', async () => {
      const { owner, project } = await ownerWithProject();
      const post = (await create(owner, project)).json();
      const url = `/projects/${project.id}/posts/${post.id}`;
      expect((await call(owner, 'DELETE', url)).statusCode).toBe(204);
      expect((await call(owner, 'GET', url)).statusCode).toBe(404);
      expect((await call(owner, 'DELETE', url)).statusCode).toBe(404);
    });
  });

  describe('publishing posts', () => {
    it('publishes now, schedules for later, and takes a post back to a draft', async () => {
      const { owner, project } = await ownerWithProject();
      const post = (await create(owner, project)).json();
      const url = `/projects/${project.id}/posts/${post.id}`;

      const later = new Date(Date.now() + 86_400_000).toISOString();
      const scheduled = await call(owner, 'POST', `${url}/publish`, { at: later });
      expect(scheduled.statusCode).toBe(200);
      expect(scheduled.json()).toMatchObject({
        status: 'scheduled',
        publishAt: later,
        publishedAt: null,
        version: 2,
      });

      const now = await call(owner, 'POST', `${url}/publish`, {});
      expect(now.json()).toMatchObject({ status: 'published', publishAt: null, version: 3 });
      const firstOnline = now.json().publishedAt;
      expect(Date.parse(firstOnline)).toBeLessThanOrEqual(Date.now());

      // Publishing again keeps the time it first went online; a past time is now.
      const past = await call(owner, 'POST', `${url}/publish`, { at: '2020-01-01T00:00:00Z' });
      expect(past.json()).toMatchObject({ status: 'published', publishedAt: firstOnline });

      const draft = await call(owner, 'POST', `${url}/unpublish`);
      expect(draft.json()).toMatchObject({ status: 'draft', publishAt: null, publishedAt: null });
    });

    it('shows a scheduled post as published once its time has come, and the job marks it', async () => {
      const { owner, project } = await ownerWithProject();
      const post = (await create(owner, project)).json();
      const at = new Date(Date.now() - 60_000);
      await context.db
        .update(posts)
        .set({ status: 'scheduled', publishAt: at })
        .where(eq(posts.id, post.id));

      const [item] = (await call(owner, 'GET', `/projects/${project.id}/posts`)).json().items;
      expect(item).toMatchObject({
        status: 'published',
        publishAt: null,
        publishedAt: at.toISOString(),
      });

      expect(await publishDuePosts(context.db)).toEqual([project.id]);
      const [row] = await context.db.select().from(posts).where(eq(posts.id, post.id));
      expect(row).toMatchObject({ status: 'published', publishAt: null, publishedAt: at });
      expect(await publishDuePosts(context.db)).toEqual([]);
    });
  });

  describe('the published site', () => {
    async function publishedSite() {
      const { owner, project } = await ownerWithProject('Историята на Пловдив');
      await saveOperations(app, owner, project, 0, [insertSection(0, 'Добре дошли')]);
      const published = await call(owner, 'POST', `/projects/${project.id}/publish`);
      expect(published.statusCode).toBe(200);
      const folder = join(root, new URL(published.json().url).hostname.split('.')[0]!);
      return { owner, project, folder };
    }

    it('shows a published post at once, and only what was published of the pages', async () => {
      const { owner, project, folder } = await publishedSite();
      // A change of the page that is not published yet.
      await saveOperations(app, owner, project, 1, [insertSection(1, 'Още не')]);

      const post = (await create(owner, project)).json();
      await call(owner, 'POST', `/projects/${project.id}/posts/${post.id}/publish`, {});
      const page = readFileSync(join(folder, 'blog', 'rimskiyat-stadion', 'index.html'), 'utf8');
      expect(page).toContain('Под главната улица на Пловдив.');
      expect(readFileSync(join(folder, 'blog', 'index.html'), 'utf8')).toContain(
        'href="/blog/rimskiyat-stadion/"',
      );
      expect(readFileSync(join(folder, 'index.html'), 'utf8')).not.toContain('Още не');

      await call(owner, 'POST', `/projects/${project.id}/posts/${post.id}/unpublish`);
      expect(existsSync(join(folder, 'blog'))).toBe(false);
    });

    it('puts a scheduled post online by itself when its time comes', async () => {
      const { owner, project, folder } = await publishedSite();
      const post = (await create(owner, project)).json();
      const soon = new Date(Date.now() + 60_000);
      await call(owner, 'POST', `/projects/${project.id}/posts/${post.id}/publish`, {
        at: soon.toISOString(),
      });
      expect(existsSync(join(folder, 'blog'))).toBe(false);

      const errors: unknown[] = [];
      const scheduler = startPostScheduler({
        db: context.db,
        refreshSite: (projectId) =>
          refreshSite(
            {
              db: context.db,
              storage: memoryStorage(),
              publisher: subdomainPublisher({ root, baseDomain: 'localhost:3000', scheme: 'http' }),
            },
            projectId,
          ),
        intervalMs: 3_600_000,
        onError: (error) => errors.push(error),
        now: () => new Date(soon.getTime() + 1000),
      });
      await scheduler.runOnce();
      scheduler.stop();
      expect(errors).toEqual([]);
      expect(existsSync(join(folder, 'blog', 'rimskiyat-stadion', 'index.html'))).toBe(true);
    });

    it('leaves a site that is not online alone', async () => {
      const { owner, project } = await ownerWithProject();
      const post = (await create(owner, project)).json();
      const published = await call(
        owner,
        'POST',
        `/projects/${project.id}/posts/${post.id}/publish`,
        {},
      );
      expect(published.statusCode).toBe(200);
      expect(published.json().status).toBe('published');
    });
  });

  describe('who may do what', () => {
    it('lets viewers read, editors write, and hides the blog from strangers', async () => {
      const { owner, project } = await ownerWithProject();
      const viewer = await registerUser(app);
      const editor = await registerUser(app);
      const stranger = await registerUser(app);
      await addProjectMember(context.db, project.id, viewer.id, 'viewer');
      await addProjectMember(context.db, project.id, editor.id, 'editor');
      const post = (await create(editor, project)).json();
      const url = `/projects/${project.id}/posts/${post.id}`;

      expect((await call(viewer, 'GET', `/projects/${project.id}/posts`)).statusCode).toBe(200);
      expect((await call(viewer, 'GET', url)).statusCode).toBe(200);
      expect((await create(viewer, project)).statusCode).toBe(403);
      expect((await call(viewer, 'PUT', url, { ...stadium, baseVersion: 1 })).statusCode).toBe(403);
      expect((await call(viewer, 'POST', `${url}/publish`, {})).statusCode).toBe(403);
      expect((await call(viewer, 'POST', `${url}/unpublish`)).statusCode).toBe(403);
      expect((await call(viewer, 'DELETE', url)).statusCode).toBe(403);

      expect((await call(stranger, 'GET', `/projects/${project.id}/posts`)).statusCode).toBe(404);
      expect((await call(stranger, 'GET', url)).statusCode).toBe(404);
      expect((await call({ ...owner, cookies: {} }, 'GET', url)).statusCode).toBe(401);
      expect(
        (await call(owner, 'GET', `/projects/${project.id}/posts/not-a-post`)).statusCode,
      ).toBe(404);

      // A post of another project is not found through this one.
      const other = await ownerWithProject();
      expect(
        (await call(other.owner, 'GET', `/projects/${other.project.id}/posts/${post.id}`))
          .statusCode,
      ).toBe(404);
    });
  });
});
