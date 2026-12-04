import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { newBlock } from '@ssb/blocks';
import { DeployError } from '@ssb/deploy';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../app.js';
import { media } from '../db/schema.js';
import { memoryStorage } from '../media/storage.js';
import { addProjectMember } from '../projects/members.js';
import {
  createProject,
  insertSection,
  registerUser,
  saveOperations,
  type TestProject,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import { type Publisher, subdomainPublisher } from './publish.js';

const baseDomain = 'localhost:3000';

describe('publishing', () => {
  const context = useTestApp();
  const root = mkdtempSync(join(tmpdir(), 'ssb-sites-'));
  const storage = memoryStorage();
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({
      db: context.db,
      storage,
      publishing: {
        publisher: subdomainPublisher({ root, baseDomain, scheme: 'http' }),
        serve: { root, baseDomain },
      },
      logger: false,
    });
  });
  afterAll(() => app.close());

  const post = (user: TestUser, url: string) =>
    app.inject({ method: 'POST', url: `/api${url}`, cookies: user.cookies });
  const get = (user: TestUser, url: string) =>
    app.inject({ method: 'GET', url: `/api${url}`, cookies: user.cookies });
  /** A request to a published site, as a browser sends it to `<name>.localhost:3000`. */
  const visit = (site: string, path = '/') =>
    app.inject({ method: 'GET', url: path, headers: { host: `${site}.${baseDomain}` } });

  async function projectWithHeading(user: TestUser, name: string, heading: string) {
    const project = await createProject(app, user, name);
    const saved = await saveOperations(app, user, project, 0, [insertSection(0, heading)]);
    expect(saved.statusCode).toBe(200);
    return project;
  }

  it('builds the site, puts it online at an address from its name and serves it', async () => {
    const owner = await registerUser(app);
    const project = await projectWithHeading(owner, 'Пекарна Роза', 'Топъл хляб всеки ден');

    const published = await post(owner, `/projects/${project.id}/publish`);
    expect(published.statusCode).toBe(200);
    const result = published.json();
    expect(result.url).toBe('http://pekarna-roza.localhost:3000/');
    expect(Date.parse(result.publishedAt)).not.toBeNaN();

    // The files are in the site's folder, and the project knows where it is.
    expect(readdirSync(join(root, 'pekarna-roza'))).toEqual(
      expect.arrayContaining(['index.html', '404.html', 'robots.txt', 'sitemap.xml']),
    );
    const view = (await get(owner, `/projects/${project.id}`)).json();
    expect(view).toMatchObject({ url: result.url, publishedAt: result.publishedAt });

    const home = await visit('pekarna-roza');
    expect(home.statusCode).toBe(200);
    expect(home.headers['content-type']).toMatch(/text\/html/);
    expect(home.body).toContain('Топъл хляб всеки ден');
    expect(home.body).toContain('http://pekarna-roza.localhost:3000/');

    const missing = await visit('pekarna-roza', '/nyama-takava');
    expect(missing.statusCode).toBe(404);
    expect(missing.body).toContain('<html');
  });

  it('gives a second project with the same name its own address', async () => {
    const owner = await registerUser(app);
    const first = await projectWithHeading(owner, 'Моят сайт', 'Първият');
    const second = await projectWithHeading(owner, 'Моят сайт', 'Вторият');
    expect((await post(owner, `/projects/${first.id}/publish`)).json().url).toBe(
      'http://moyat-sayt.localhost:3000/',
    );
    expect((await post(owner, `/projects/${second.id}/publish`)).json().url).toBe(
      'http://moyat-sayt-2.localhost:3000/',
    );
    // A project keeps its address when published again.
    expect((await post(owner, `/projects/${first.id}/publish`)).json().url).toBe(
      'http://moyat-sayt.localhost:3000/',
    );
    expect((await visit('moyat-sayt-2')).body).toContain('Вторият');
  });

  it('keeps every publication and puts an earlier one online again', async () => {
    const owner = await registerUser(app);
    const project = await projectWithHeading(owner, 'Музей', 'Старото заглавие');
    await post(owner, `/projects/${project.id}/publish`);
    await saveOperations(app, owner, project, 1, [insertSection(1, 'Нова зала')]);
    await post(owner, `/projects/${project.id}/publish`);
    expect((await visit('muzey')).body).toContain('Нова зала');

    const list = (await get(owner, `/projects/${project.id}/publications`)).json().items;
    expect(list).toHaveLength(2);
    expect(list.map((item: { current: boolean }) => item.current)).toEqual([true, false]);
    const older = list[1];

    const restored = await post(owner, `/projects/${project.id}/publications/${older.id}/restore`);
    expect(restored.statusCode).toBe(200);
    expect(restored.json().url).toBe('http://muzey.localhost:3000/');
    const page = (await visit('muzey')).body;
    expect(page).toContain('Старото заглавие');
    expect(page).not.toContain('Нова зала');

    const after = (await get(owner, `/projects/${project.id}/publications`)).json().items;
    expect(after.find((item: { current: boolean }) => item.current).id).toBe(older.id);
  });

  it('takes the site offline and keeps the project, its publications and its address', async () => {
    const owner = await registerUser(app);
    const project = await projectWithHeading(owner, 'Ателие', 'Ръчна керамика');
    await post(owner, `/projects/${project.id}/publish`);
    expect((await visit('atelie')).statusCode).toBe(200);

    const offline = await post(owner, `/projects/${project.id}/unpublish`);
    expect(offline.statusCode).toBe(204);
    expect(existsSync(join(root, 'atelie'))).toBe(false);
    expect((await visit('atelie')).statusCode).toBe(404);
    const view = (await get(owner, `/projects/${project.id}`)).json();
    expect(view).toMatchObject({ url: null, publishedAt: null });
    const list = (await get(owner, `/projects/${project.id}/publications`)).json().items;
    expect(list).toHaveLength(1);
    expect(list[0].current).toBe(false);

    // Nothing is online now, so there is nothing to take down.
    const again = await post(owner, `/projects/${project.id}/unpublish`);
    expect(again.statusCode).toBe(409);
    expect(again.json().code).toBe('not_published');

    // Publishing again brings it back at the same address.
    const back = await post(owner, `/projects/${project.id}/publish`);
    expect(back.json().url).toBe('http://atelie.localhost:3000/');
    expect((await visit('atelie')).body).toContain('Ръчна керамика');
  });

  it('lets editors take the site offline, not viewers or strangers', async () => {
    const owner = await registerUser(app);
    const editor = await registerUser(app);
    const viewer = await registerUser(app);
    const stranger = await registerUser(app);
    const project = await createProject(app, owner, 'Отбор офлайн');
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    await post(owner, `/projects/${project.id}/publish`);

    expect((await post(viewer, `/projects/${project.id}/unpublish`)).statusCode).toBe(403);
    expect((await post(stranger, `/projects/${project.id}/unpublish`)).statusCode).toBe(404);
    const anonymous = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/unpublish`,
    });
    expect(anonymous.statusCode).toBe(401);
    expect((await post(editor, `/projects/${project.id}/unpublish`)).statusCode).toBe(204);
  });

  it("copies the project's own pictures and never another project's", async () => {
    const owner = await registerUser(app);
    const project = await createProject(app, owner, 'Галерия');
    const other = await createProject(app, owner, 'Друг');
    const ownId = crypto.randomUUID();
    const otherId = crypto.randomUUID();
    for (const [id, projectId] of [
      [ownId, project.id],
      [otherId, other.id],
    ] as const) {
      await storage.put(`${id}.png`, new Uint8Array([1, 2, 3]), 'image/png');
      await context.db.insert(media).values({
        id,
        projectId,
        fileName: `${id}.png`,
        contentType: 'image/png',
        size: 3,
        width: 1,
        height: 1,
        variants: [],
      });
    }
    const picture = (src: string, id: string) =>
      newBlock('image', { id, props: { src, alt: 'Снимка от залата', decorative: false } });
    const section = newBlock('section', {
      id: 'gallery',
      children: [picture(`/media/${ownId}.png`, 'own'), picture(`/media/${otherId}.png`, 'other')],
    });
    const saved = await saveOperations(app, owner, project, 0, [
      { type: 'insert', parentId: 'root', index: 0, block: section },
    ]);
    expect(saved.statusCode).toBe(200);

    expect((await post(owner, `/projects/${project.id}/publish`)).statusCode).toBe(200);
    const pictures = readdirSync(join(root, 'galeriya', 'media'));
    expect(pictures).toEqual([`${ownId}.png`]);
    expect([...readFileSync(join(root, 'galeriya', 'media', `${ownId}.png`))]).toEqual([1, 2, 3]);
    expect((await visit('galeriya', `/media/${ownId}.png`)).headers['content-type']).toBe(
      'image/png',
    );
  });

  it('lets editors publish, viewers only look, and hides the project from others', async () => {
    const owner = await registerUser(app);
    const editor = await registerUser(app);
    const viewer = await registerUser(app);
    const stranger = await registerUser(app);
    const project: TestProject = await createProject(app, owner, 'Отбор');
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');

    expect((await post(editor, `/projects/${project.id}/publish`)).statusCode).toBe(200);
    expect((await post(viewer, `/projects/${project.id}/publish`)).statusCode).toBe(403);
    expect((await get(viewer, `/projects/${project.id}/publications`)).statusCode).toBe(200);
    expect((await post(stranger, `/projects/${project.id}/publish`)).statusCode).toBe(404);
    expect((await get(stranger, `/projects/${project.id}/publications`)).statusCode).toBe(404);
    const anonymous = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/publish`,
    });
    expect(anonymous.statusCode).toBe(401);
  });

  it('answers 404 for a publication that is not of this project', async () => {
    const owner = await registerUser(app);
    const first = await createProject(app, owner, 'Едно');
    const second = await createProject(app, owner, 'Две');
    await post(owner, `/projects/${first.id}/publish`);
    await post(owner, `/projects/${second.id}/publish`);
    const [ofFirst] = (await get(owner, `/projects/${first.id}/publications`)).json().items;
    const wrong = await post(owner, `/projects/${second.id}/publications/${ofFirst.id}/restore`);
    expect(wrong.statusCode).toBe(404);
    const unknown = await post(owner, `/projects/${first.id}/publications/not-an-id/restore`);
    expect(unknown.statusCode).toBe(404);
  });
});

describe('publishing when it cannot go online', () => {
  const context = useTestApp();

  const setup = async (publisher: Publisher | null) => {
    const app = await buildApp({
      db: context.db,
      storage: memoryStorage(),
      publishing: publisher ? { publisher } : null,
      logger: false,
    });
    const owner = await registerUser(app);
    const project = await createProject(app, owner, 'Сайт');
    const publish = () =>
      app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/publish`,
        cookies: owner.cookies,
      });
    return { app, owner, project, publish };
  };

  it('answers 503 when publishing is not set up', async () => {
    const { app, publish } = await setup(null);
    const answer = await publish();
    expect(answer.statusCode).toBe(503);
    expect(answer.json().code).toBe('publishing_unavailable');
    await app.close();
  });

  it('answers 502 and still says the site is online when the host does not remove it', async () => {
    const stuck: Publisher = {
      urlOf: (name) => `https://${name}.example.bg/`,
      deploy: async (name) => `https://${name}.example.bg/`,
      remove: () => Promise.reject(new Error('The host is down')),
    };
    const { app, owner, project, publish } = await setup(stuck);
    expect((await publish()).statusCode).toBe(200);
    const answer = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/unpublish`,
      cookies: owner.cookies,
    });
    expect(answer.statusCode).toBe(502);
    expect(answer.json().code).toBe('unpublish_failed');
    const view = await app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}`,
      cookies: owner.cookies,
    });
    expect(view.json().url).toBe('https://sayt.example.bg/');
    await app.close();
  });

  it('answers 503 to taking a site offline when publishing is not set up', async () => {
    const { app, owner, project } = await setup(null);
    const answer = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/unpublish`,
      cookies: owner.cookies,
    });
    expect(answer.statusCode).toBe(503);
    await app.close();
  });

  it('answers 502 and keeps no publication when the host refuses the files', async () => {
    const failing: Publisher = {
      urlOf: (name) => `https://${name}.example.bg/`,
      deploy: () => Promise.reject(new DeployError('host_failed', 'The host is down')),
      remove: async () => {},
    };
    const { app, owner, project, publish } = await setup(failing);
    const answer = await publish();
    expect(answer.statusCode).toBe(502);
    expect(answer.json().code).toBe('publish_failed');
    const list = await app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/publications`,
      cookies: owner.cookies,
    });
    expect(list.json().items).toEqual([]);
    await app.close();
  });
});
