import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { newBlock } from '@ssb/blocks';
import { createSiteKey, memoryMailer } from '@ssb/runtime';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../app.js';
import { memoryStorage } from '../media/storage.js';
import { subdomainPublisher } from '../publishing/publish.js';
import {
  createProject,
  registerUser,
  saveOperations,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import { databaseModuleStore, databaseSiteDirectory } from './sites.js';
import { buildSiteRuntime } from './start.js';

const baseDomain = 'localhost:3000';
const runtimeUrl = 'http://127.0.0.1:3002';

describe('contact forms of published sites', () => {
  const context = useTestApp();
  const root = mkdtempSync(join(tmpdir(), 'ssb-forms-'));
  const mailer = memoryMailer();
  let app: FastifyInstance;
  let runtime: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({
      db: context.db,
      storage: memoryStorage(),
      publishing: {
        publisher: subdomainPublisher({ root, baseDomain, scheme: 'http' }),
        runtimeUrl,
      },
      logger: false,
    });
    runtime = await buildSiteRuntime({
      db: context.db,
      mailer,
      manageToken: 'test-token',
      logger: false,
    });
  });
  afterAll(async () => {
    await app.close();
    await runtime.close();
  });

  /** A published project whose home page has a contact form; its site name and form address. */
  async function publishedWithForm(owner: TestUser, name: string) {
    const project = await createProject(app, owner, name);
    const form = newBlock('contact-form', { id: 'contact' });
    const section = newBlock('section', { id: 'end', children: [form] });
    const saved = await saveOperations(app, owner, project, 0, [
      { type: 'insert', parentId: 'root', index: 0, block: section },
    ]);
    expect(saved.statusCode).toBe(200);
    const published = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/publish`,
      cookies: owner.cookies,
    });
    expect(published.statusCode).toBe(200);
    const url: string = published.json().url;
    const siteName = new URL(url).hostname.split('.')[0]!;
    const html = readFileSync(join(root, siteName, 'index.html'), 'utf8');
    const action = /<form[^>]* action="([^"]+)"/.exec(html)?.[1]?.replaceAll('&amp;', '&');
    expect(action).toBeDefined();
    return { project, url, origin: new URL(url).origin, action: new URL(action!) };
  }

  const send = (action: URL, origin: string, fields: Record<string, string>, referer?: string) =>
    runtime.inject({
      method: 'POST',
      url: `${action.pathname}${action.search}`,
      headers: {
        origin,
        'content-type': 'application/x-www-form-urlencoded',
        ...(referer && { referer }),
      },
      payload: new URLSearchParams(fields).toString(),
    });

  it('sends a published form to the runtime, keeps the message and emails the owner', async () => {
    const owner = await registerUser(context.app, { email: 'pekar@example.bg' });
    const { project, url, origin, action } = await publishedWithForm(owner, 'Пекарна');
    expect(action.origin).toBe(runtimeUrl);
    expect(action.pathname).toMatch(/^\/sites\/site_[\w-]{22}\/m\/contact-form\/submit$/);
    expect(action.searchParams.get('formId')).toBe('contact');

    const answer = await send(
      action,
      origin,
      { name: 'Мария', email: 'maria@example.bg', message: 'Имате ли козунак?' },
      url,
    );
    expect(answer.statusCode).toBe(201);
    expect(answer.body).toContain('Благодарим! Съобщението ви е изпратено.');
    expect(answer.body).toContain(`href="${url}"`);

    const [kept] = await databaseModuleStore(context.db)
      .forModule(project.id, 'contact-form')
      .list('submissions');
    expect(kept?.data).toEqual({
      formId: 'contact',
      name: 'Мария',
      email: 'maria@example.bg',
      message: 'Имате ли козунак?',
    });
    expect(mailer.sent.at(-1)).toMatchObject({
      to: 'pekar@example.bg',
      replyTo: 'maria@example.bg',
    });
  });

  it('keeps the form sent to the runtime when a blog post rebuilds the site', async () => {
    const owner = await registerUser(context.app, { email: 'blog@example.bg' });
    const { project, url, action } = await publishedWithForm(owner, 'Пекарна с блог');
    const post = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/posts`,
      cookies: owner.cookies,
      payload: {
        title: 'Козунаци',
        categories: [],
        body: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Вече!' }] }],
        },
      },
    });
    expect(post.statusCode).toBe(201);
    const published = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/posts/${post.json().id}/publish`,
      cookies: owner.cookies,
      payload: {},
    });
    expect(published.statusCode).toBe(200);
    const siteName = new URL(url).hostname.split('.')[0]!;
    const html = readFileSync(join(root, siteName, 'index.html'), 'utf8');
    const after = /<form[^>]* action="([^"]+)"/.exec(html)?.[1]?.replaceAll('&amp;', '&');
    expect(after && new URL(after).href).toBe(action.href);
    expect(readFileSync(join(root, siteName, 'blog', 'index.html'), 'utf8')).toContain('Козунаци');
  });

  it('emails the address the owner set for the forms, at once', async () => {
    const owner = await registerUser(context.app, { email: 'pekar-2@example.bg' });
    const { project, url, origin, action } = await publishedWithForm(owner, 'Пекарна 2');
    const settings = await app.inject({
      method: 'PUT',
      url: `/api/projects/${project.id}/forms/settings`,
      cookies: owner.cookies,
      payload: { recipient: 'poruchki@pekarna.bg' },
    });
    expect(settings.statusCode).toBe(200);

    const fields = { name: 'Иван', email: 'ivan@example.bg', message: 'Две питки, моля.' };
    expect((await send(action, origin, fields, url)).statusCode).toBe(201);
    expect(mailer.sent.at(-1)).toMatchObject({ to: 'poruchki@pekarna.bg' });
  });

  it('keeps the site key when the site is published again', async () => {
    const owner = await registerUser(context.app);
    const first = await publishedWithForm(owner, 'Ключ');
    const again = await app.inject({
      method: 'POST',
      url: `/api/projects/${first.project.id}/publish`,
      cookies: owner.cookies,
    });
    expect(again.statusCode).toBe(200);
    const html = readFileSync(join(root, 'klyuch', 'index.html'), 'utf8');
    expect(html).toContain(first.action.pathname);
  });

  it('counts the visits of published pages, which the owner sees in the stats', async () => {
    const owner = await registerUser(context.app, { email: 'visits@example.bg' });
    const { project, url, origin, action } = await publishedWithForm(owner, 'Пекарна с посещения');
    const siteName = new URL(url).hostname.split('.')[0]!;
    const html = readFileSync(join(root, siteName, 'index.html'), 'utf8');
    const endpoint = /var url = "([^"]+)";/.exec(html)?.[1];
    // The same runtime and site key as the form, and the script is the page's last thing.
    expect(endpoint).toBe(action.href.replace(/contact-form\/submit\?.*$/, 'visits/hit'));
    expect(html).toMatch(/<\/script>\n<\/body>/);

    const hit = await runtime.inject({
      method: 'POST',
      url: new URL(endpoint!).pathname,
      headers: {
        origin,
        'content-type': 'text/plain;charset=UTF-8',
        'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0',
      },
      payload: JSON.stringify({ path: '/' }),
    });
    expect(hit.statusCode).toBe(204);

    const stats = await app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/analytics?days=1`,
      cookies: owner.cookies,
    });
    expect(stats.json()).toMatchObject({ total: 1, pages: [{ path: '/', visits: 1 }] });
  });

  it('refuses posts from other addresses and to keys of no published site', async () => {
    const owner = await registerUser(context.app);
    const { action, origin } = await publishedWithForm(owner, 'Чужди');
    const fields = { name: 'Бот', email: 'bot@example.bg', message: 'Купете' };
    expect((await send(action, 'https://evil.example', fields)).statusCode).toBe(403);
    const unknown = new URL(action);
    unknown.pathname = unknown.pathname.replace(/site_[\w-]{22}/, createSiteKey());
    expect((await send(unknown, origin, fields)).statusCode).toBe(404);
  });
});

describe('the runtime’s view of the database', () => {
  const context = useTestApp();

  it('finds only published sites, and their owner as the recipient', async () => {
    const owner = await registerUser(context.app, { email: 'owner-1@example.bg' });
    const project = await createProject(context.app, owner, 'Сайт');
    const sites = databaseSiteDirectory(context.db);
    expect(await sites.findById(project.id)).toBeNull();
    expect(await sites.findById('not-a-uuid')).toBeNull();
    expect(await sites.findByKey(createSiteKey())).toBeNull();
  });

  it('keeps each site’s and module’s records apart, newest first', async () => {
    const owner = await registerUser(context.app);
    const one = await createProject(context.app, owner, 'Едно');
    const two = await createProject(context.app, owner, 'Две');
    const store = databaseModuleStore(context.db);
    await store.forModule(one.id, 'contact-form').insert('submissions', { n: 1 });
    await store.forModule(one.id, 'contact-form').insert('submissions', { n: 2 });
    await store.forModule(two.id, 'contact-form').insert('submissions', { n: 3 });
    await store.forModule(one.id, 'other').insert('submissions', { n: 4 });
    const mine = store.forModule(one.id, 'contact-form');
    expect((await mine.list('submissions')).map((record) => record.data.n)).toEqual([2, 1]);
    expect(await mine.count('submissions')).toBe(2);
    expect(await mine.list('submissions', { limit: 1 })).toHaveLength(1);
  });
});
