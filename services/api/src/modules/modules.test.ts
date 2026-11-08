import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { newBlock } from '@ssb/blocks';
import { memoryMailer } from '@ssb/runtime';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { projects } from '../db/schema.js';
import { addProjectMember } from '../projects/members.js';
import { subdomainPublisher } from '../publishing/publish.js';
import { databaseSiteDirectory } from '../runtime/sites.js';
import { buildSiteRuntime } from '../runtime/start.js';
import {
  createProject,
  registerUser,
  saveOperations,
  type TestProject,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import { catalogLanguage, enabledModules, modulesOnByDefault } from './modules.js';

describe('module helpers', () => {
  it('names the modules in English only when the studio asks for it', () => {
    expect(catalogLanguage('en-GB,en;q=0.9')).toBe('en');
    expect(catalogLanguage('bg-BG,bg;q=0.9,en;q=0.8')).toBe('bg');
    expect(catalogLanguage(undefined)).toBe('bg');
    expect([...modulesOnByDefault]).toEqual(['contact-form', 'visits']);
  });
});

describe('feature modules', () => {
  const root = mkdtempSync(join(tmpdir(), 'ssb-modules-'));
  const context = useTestApp({
    publishing: {
      publisher: subdomainPublisher({ root, baseDomain: 'localhost:3000', scheme: 'http' }),
      runtimeUrl: 'http://127.0.0.1:3002',
    },
  });
  let runtime: FastifyInstance;

  beforeAll(async () => {
    runtime = await buildSiteRuntime({
      db: context.db,
      mailer: memoryMailer(),
      manageToken: 'test-token',
      logger: false,
    });
  });
  afterAll(() => runtime.close());

  async function site() {
    const owner = await registerUser(context.app);
    const editor = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    return { owner, editor, viewer, project, base: `/api/projects/${project.id}/modules` };
  }

  const call = (
    user: TestUser,
    method: 'GET' | 'PATCH' | 'POST',
    url: string,
    payload?: object,
    headers?: Record<string, string>,
  ) => context.app.inject({ method, url, cookies: user.cookies, payload, headers });

  const turn = (owner: TestUser, project: TestProject, moduleId: string, enabled: boolean) =>
    call(owner, 'PATCH', `/api/projects/${project.id}/modules/${moduleId}`, { enabled });

  async function publish(owner: TestUser, project: TestProject) {
    const response = await call(owner, 'POST', `/api/projects/${project.id}/publish`);
    expect(response.statusCode).toBe(200);
    return readFileSync(join(root, 'pekarna', 'index.html'), 'utf8');
  }

  it("lists the runtime's modules, on by default, in the studio's language", async () => {
    const { viewer, base } = await site();
    const list = await call(viewer, 'GET', base);
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual({
      items: [
        {
          id: 'contact-form',
          name: 'Форма за контакт',
          description: expect.any(String),
          enabled: true,
        },
        { id: 'visits', name: expect.any(String), description: expect.any(String), enabled: true },
      ],
    });
    const english = await call(viewer, 'GET', base, undefined, { 'accept-language': 'en' });
    expect(english.json().items[0].name).toBe('Contact form');
  });

  it('turns visitor stats off and on: the counter leaves the pages with the next publish', async () => {
    const { owner, project, base } = await site();
    expect(await publish(owner, project)).toContain('/m/visits/hit');

    const off = await turn(owner, project, 'visits', false);
    expect(off.statusCode).toBe(200);
    expect(off.json().items.find((item: { id: string }) => item.id === 'visits').enabled).toBe(
      false,
    );
    expect((await call(owner, 'GET', base)).json()).toEqual(off.json());
    expect([...(await enabledModules(context.db, project.id))]).toEqual(['contact-form']);
    const sites = databaseSiteDirectory(context.db);
    expect((await sites.findById(project.id))?.modules.visits?.enabled).toBe(false);
    expect(await publish(owner, project)).not.toContain('/m/visits/hit');

    await turn(owner, project, 'visits', true);
    expect((await sites.findById(project.id))?.modules.visits?.enabled).toBe(true);
    expect(await publish(owner, project)).toContain('/m/visits/hit');
  });

  it('a contact form that is off takes no messages, at once', async () => {
    const { owner, project } = await site();
    const form = newBlock('contact-form', { id: 'contact' });
    const section = newBlock('section', { id: 'end', children: [form] });
    await saveOperations(context.app, owner, project, 0, [
      { type: 'insert', parentId: 'root', index: 0, block: section },
    ]);
    await publish(owner, project);
    const [row] = await context.db
      .select({ key: projects.siteKey })
      .from(projects)
      .where(eq(projects.id, project.id));
    const send = () =>
      runtime.inject({
        method: 'POST',
        url: `/sites/${row?.key}/m/contact-form/submit?formId=contact`,
        payload: { name: 'Мария', email: 'maria@example.com', message: 'Здравейте!' },
      });
    expect((await send()).statusCode).toBe(201);
    await turn(owner, project, 'contact-form', false);
    expect((await send()).statusCode).toBe(404);
    await turn(owner, project, 'contact-form', true);
    expect((await send()).statusCode).toBe(201);
  });

  it('only the owner turns modules on and off; unknown modules and bad bodies are refused', async () => {
    const { owner, editor, viewer, project, base } = await site();
    expect((await turn(editor, project, 'visits', false)).statusCode).toBe(403);
    expect((await turn(viewer, project, 'visits', false)).statusCode).toBe(403);
    expect((await turn(owner, project, 'events', true)).statusCode).toBe(404);
    const bad = await call(owner, 'PATCH', `${base}/visits`, { enabled: 'yes' });
    expect(bad.statusCode).toBe(400);
    const stranger = await registerUser(context.app);
    expect((await call(stranger, 'GET', base)).statusCode).toBe(404);
    expect((await call(editor, 'GET', base)).statusCode).toBe(200);
  });
});
