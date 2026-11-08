import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { newBlock } from '@ssb/blocks';
import { memoryMailer } from '@ssb/runtime';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';

import { projects, webhooks } from '../db/schema.js';
import { addProjectMember } from '../projects/members.js';
import { subdomainPublisher } from '../publishing/publish.js';
import { buildSiteRuntime } from '../runtime/start.js';
import {
  createProject,
  registerUser,
  saveOperations,
  type TestProject,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import { memorySender, webhookSignature, type WebhookSender } from './deliver.js';
import { checkWebhookUrl, maxWebhooks, webhookNotifier } from './webhooks.js';

describe('webhook addresses', () => {
  it('takes public https addresses only', () => {
    expect(checkWebhookUrl(' https://hooks.example.com/in?x=1#part ')).toBe(
      'https://hooks.example.com/in?x=1',
    );
    for (const url of [
      'http://hooks.example.com/',
      'https://user:secret@hooks.example.com/',
      'https://localhost/',
      'https://shop.localhost/',
      'https://127.0.0.1/',
      'https://10.0.0.8/',
      'https://[::1]/',
      'ftp://example.com/',
      'not an address',
    ]) {
      expect(() => checkWebhookUrl(url), url).toThrow('public https');
    }
  });
});

describe('webhooks', () => {
  const sender = memorySender();
  const root = mkdtempSync(join(tmpdir(), 'ssb-webhooks-'));
  const context = useTestApp({
    webhookSender: sender,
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
      notify: webhookNotifier(context.db, sender, () => {}),
    });
  });
  afterAll(() => runtime.close());

  async function site() {
    sender.sent.length = 0;
    const owner = await registerUser(context.app);
    const editor = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    return { owner, editor, viewer, project, base: `/api/projects/${project.id}/webhooks` };
  }

  const call = (user: TestUser, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) =>
    context.app.inject({ method, url, cookies: user.cookies, payload });

  async function addHook(owner: TestUser, project: TestProject, events: string[], url?: string) {
    const response = await call(owner, 'POST', `/api/projects/${project.id}/webhooks`, {
      url: url ?? `https://hooks.example.com/${events.join('-')}`,
      events,
    });
    expect(response.statusCode).toBe(201);
    return response.json<{ items: { id: string; url: string; secret?: string }[] }>().items;
  }

  const publish = (owner: TestUser, project: TestProject) =>
    call(owner, 'POST', `/api/projects/${project.id}/publish`);

  it('adds, lists and deletes webhooks; the owner alone sees the secrets', async () => {
    const { owner, editor, project, base } = await site();
    const [hook] = await addHook(owner, project, ['published', 'published']);
    expect(hook).toEqual({
      id: expect.any(String),
      url: 'https://hooks.example.com/published-published',
      events: ['published'],
      createdAt: expect.any(String),
      secret: expect.stringMatching(/^whsec_[\w-]{32}$/),
    });
    expect((await call(owner, 'GET', base)).json()).toEqual({ items: [hook] });
    const { secret, ...withoutSecret } = hook!;
    expect(secret).toBeDefined();
    expect((await call(editor, 'GET', base)).json()).toEqual({ items: [withoutSecret] });

    const deleted = await call(owner, 'DELETE', `${base}/${hook!.id}`);
    expect(deleted.json()).toEqual({ items: [] });
    expect((await call(owner, 'DELETE', `${base}/${hook!.id}`)).statusCode).toBe(404);
    expect((await call(owner, 'DELETE', `${base}/nonsense`)).statusCode).toBe(404);
  });

  it('only the owner adds and deletes; viewers do not see them; strangers get 404', async () => {
    const { owner, editor, viewer, project, base } = await site();
    const [hook] = await addHook(owner, project, ['published']);
    const payload = { url: 'https://hooks.example.com/', events: ['published'] };
    expect((await call(editor, 'POST', base, payload)).statusCode).toBe(403);
    expect((await call(editor, 'DELETE', `${base}/${hook!.id}`)).statusCode).toBe(403);
    expect((await call(viewer, 'GET', base)).statusCode).toBe(403);
    const stranger = await registerUser(context.app);
    expect((await call(stranger, 'GET', base)).statusCode).toBe(404);
  });

  it('refuses bad addresses, no events, unknown events, and more than 10', async () => {
    const { owner, project, base } = await site();
    for (const payload of [
      { url: 'http://hooks.example.com/', events: ['published'] },
      { url: 'https://127.0.0.1/', events: ['published'] },
      { url: `https://example.com/${'x'.repeat(2048)}`, events: ['published'] },
      { url: 'https://hooks.example.com/', events: [] },
      { url: 'https://hooks.example.com/', events: ['deleted'] },
    ]) {
      const response = await call(owner, 'POST', base, payload);
      expect(response.statusCode, JSON.stringify(payload).slice(0, 80)).toBe(400);
      expect(response.json()).toMatchObject({ code: 'validation_failed' });
    }
    for (let index = 0; index < maxWebhooks; index += 1) {
      await addHook(owner, project, ['published'], `https://hooks.example.com/${index}`);
    }
    const tooMany = await call(owner, 'POST', base, {
      url: 'https://hooks.example.com/more',
      events: ['published'],
    });
    expect(tooMany.json()).toMatchObject({ code: 'too_many_webhooks' });
    expect(await context.db.select().from(webhooks)).toHaveLength(maxWebhooks);
  });

  it('sends a signed "published" after a publish and a restore, to its own hooks only', async () => {
    const { owner, project } = await site();
    const [hook] = await addHook(owner, project, ['published']);
    await addHook(owner, project, ['form-submitted']);
    const other = await createProject(context.app, owner, 'Друг');
    await addHook(owner, other, ['published'], 'https://other.example.com/');

    const published = await publish(owner, project);
    expect(published.statusCode).toBe(200);
    await vi.waitFor(() => expect(sender.sent).toHaveLength(1));
    const [delivery] = sender.sent;
    expect(delivery?.url).toBe(hook?.url);
    const body = JSON.parse(delivery!.body);
    expect(body).toEqual({
      id: delivery?.headers['x-ssb-delivery'],
      event: 'published',
      createdAt: expect.any(String),
      site: { id: project.id, url: published.json().url },
      data: published.json(),
    });
    const timestamp = delivery!.headers['x-ssb-timestamp']!;
    expect(delivery?.headers).toMatchObject({
      'x-ssb-event': 'published',
      'x-ssb-signature': webhookSignature(hook!.secret!, timestamp, delivery!.body),
    });

    const [publication] = (
      await call(owner, 'GET', `/api/projects/${project.id}/publications`)
    ).json().items;
    const restored = await call(
      owner,
      'POST',
      `/api/projects/${project.id}/publications/${publication.id}/restore`,
    );
    expect(restored.statusCode).toBe(200);
    await vi.waitFor(() => expect(sender.sent).toHaveLength(2));
    expect(JSON.parse(sender.sent[1]!.body)).toMatchObject({ event: 'published' });
  });

  it('sends "form-submitted" with the message when a visitor sends a contact form', async () => {
    const { owner, project } = await site();
    const [hook] = await addHook(owner, project, ['form-submitted']);
    const form = newBlock('contact-form', { id: 'contact' });
    const section = newBlock('section', { id: 'end', children: [form] });
    await saveOperations(context.app, owner, project, 0, [
      { type: 'insert', parentId: 'root', index: 0, block: section },
    ]);
    const published = await publish(owner, project);
    const [row] = await context.db
      .select({ key: projects.siteKey })
      .from(projects)
      .where(eq(projects.id, project.id));
    const sent = await runtime.inject({
      method: 'POST',
      url: `/sites/${row?.key}/m/contact-form/submit?formId=contact`,
      headers: { origin: new URL(published.json().url).origin },
      payload: { name: 'Мария', email: 'maria@example.com', message: 'Здравейте!' },
    });
    expect(sent.statusCode).toBe(201);
    await vi.waitFor(() => expect(sender.sent).toHaveLength(1));
    const [delivery] = sender.sent;
    expect(delivery?.url).toBe(hook?.url);
    expect(JSON.parse(delivery!.body)).toMatchObject({
      event: 'form-submitted',
      site: { id: project.id },
      data: {
        id: expect.any(String),
        formId: 'contact',
        name: 'Мария',
        email: 'maria@example.com',
        message: 'Здравейте!',
        receivedAt: expect.any(String),
      },
    });
  });

  it('a failing receiver is written to the log and never stops anything', async () => {
    const { owner, project } = await site();
    await addHook(owner, project, ['published'], 'https://down.example.com/');
    await addHook(owner, project, ['published'], 'https://up.example.com/');
    const delivered: string[] = [];
    const flaky: WebhookSender = {
      async send({ url }) {
        if (url.includes('down')) throw new Error('The receiver answered 500');
        delivered.push(url);
      },
    };
    const log: string[] = [];
    const notify = webhookNotifier(context.db, flaky, (line) => log.push(line));
    await expect(notify(project.id, 'published', { url: 'x' })).resolves.toBeUndefined();
    expect(delivered).toEqual(['https://up.example.com/']);
    expect(log).toEqual([
      'webhook published to https://down.example.com/ failed: The receiver answered 500',
    ]);
    // A site without hooks for the event sends nothing.
    await notify(project.id, 'form-submitted', {});
    expect(delivered).toHaveLength(1);
  });
});
