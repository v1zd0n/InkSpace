import { newBlock } from '@ssb/blocks';
import { describe, expect, it } from 'vitest';

import { addProjectMember } from '../projects/members.js';
import { databaseModuleStore } from '../runtime/sites.js';
import {
  createProject,
  registerUser,
  saveOperations,
  type TestProject,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import { contactFormsOf } from './forms.js';

describe('the forms of the Management tab', () => {
  const context = useTestApp();

  const call = (user: TestUser, method: 'GET' | 'PUT', url: string, payload?: object) =>
    context.app.inject({
      method,
      url: `/api/projects${url}`,
      cookies: user.cookies,
      ...(payload && { payload }),
    });

  /** A project whose home page has two contact forms, one inside a column. */
  async function projectWithForms() {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    const section = newBlock('section', {
      id: 'end',
      children: [
        newBlock('contact-form', { id: 'kontakt' }),
        newBlock('columns', {
          id: 'cols',
          children: [
            newBlock('column', {
              id: 'col',
              children: [newBlock('contact-form', { id: 'poruchki' })],
            }),
          ],
        }),
      ],
    });
    const saved = await saveOperations(context.app, owner, project, 0, [
      { type: 'insert', parentId: 'root', index: 0, block: section },
    ]);
    expect(saved.statusCode).toBe(200);
    return { owner, project };
  }

  /** A message as the runtime keeps it when a visitor sends a form. */
  const receive = (project: TestProject, formId: string, name: string) =>
    databaseModuleStore(context.db)
      .forModule(project.id, 'contact-form')
      .insert('submissions', { formId, name, email: `${name}@example.bg`, message: `От ${name}` });

  describe('settings', () => {
    it('has no address at first, keeps one and forgets it again', async () => {
      const { owner, project } = await projectWithForms();
      const url = `/${project.id}/forms/settings`;
      expect((await call(owner, 'GET', url)).json()).toEqual({ recipient: null });

      const saved = await call(owner, 'PUT', url, { recipient: 'Poruchki@Pekarna.bg' });
      expect(saved.statusCode).toBe(200);
      expect(saved.json()).toEqual({ recipient: 'poruchki@pekarna.bg' });
      expect((await call(owner, 'GET', url)).json()).toEqual({ recipient: 'poruchki@pekarna.bg' });

      expect((await call(owner, 'PUT', url, { recipient: null })).json()).toEqual({
        recipient: null,
      });
    });

    it('refuses what is not an email address', async () => {
      const { owner, project } = await projectWithForms();
      const response = await call(owner, 'PUT', `/${project.id}/forms/settings`, {
        recipient: 'не е адрес',
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().fields).toEqual({ recipient: 'invalid_email' });
    });
  });

  describe('forms and messages', () => {
    it("lists the site's forms with how many messages each got", async () => {
      const { owner, project } = await projectWithForms();
      await receive(project, 'kontakt', 'maria');
      await receive(project, 'kontakt', 'ivan');
      await receive(project, 'poruchki', 'petar');
      await receive(project, 'old-form', 'nobody');

      const response = await call(owner, 'GET', `/${project.id}/forms`);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        recipient: null,
        items: [
          { id: 'kontakt', pageId: project.homePageId, pageTitle: 'Начало', submissions: 2 },
          { id: 'poruchki', pageId: project.homePageId, pageTitle: 'Начало', submissions: 1 },
        ],
      });
    });

    it("gives one form's messages, the newest first", async () => {
      const { owner, project } = await projectWithForms();
      await receive(project, 'kontakt', 'maria');
      await receive(project, 'poruchki', 'petar');
      await receive(project, 'kontakt', 'ivan');

      const response = await call(owner, 'GET', `/${project.id}/forms/kontakt/submissions`);
      expect(response.statusCode).toBe(200);
      const { items } = response.json();
      expect(items.map((item: { name: string }) => item.name)).toEqual(['ivan', 'maria']);
      expect(items[0]).toEqual({
        id: expect.any(String),
        formId: 'kontakt',
        receivedAt: expect.any(String),
        name: 'ivan',
        email: 'ivan@example.bg',
        message: 'От ivan',
      });
      expect((await call(owner, 'GET', `/${project.id}/forms/nyama/submissions`)).statusCode).toBe(
        404,
      );
    });
  });

  it('lets viewers see the forms, but not the messages or the settings change', async () => {
    const { project } = await projectWithForms();
    const viewer = await registerUser(context.app);
    const stranger = await registerUser(context.app);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');

    expect((await call(viewer, 'GET', `/${project.id}/forms/settings`)).statusCode).toBe(200);
    expect((await call(viewer, 'GET', `/${project.id}/forms`)).statusCode).toBe(200);
    expect((await call(viewer, 'GET', `/${project.id}/forms/kontakt/submissions`)).statusCode).toBe(
      403,
    );
    expect(
      (await call(viewer, 'PUT', `/${project.id}/forms/settings`, { recipient: null })).statusCode,
    ).toBe(403);
    expect((await call(stranger, 'GET', `/${project.id}/forms`)).statusCode).toBe(404);
    expect((await call(stranger, 'GET', `/${project.id}/forms/settings`)).statusCode).toBe(404);
  });
});

describe('contactFormsOf', () => {
  it('finds contact forms at any depth, in page order', () => {
    const page = newBlock('page', {
      id: 'root',
      children: [
        newBlock('section', { id: 'a', children: [newBlock('contact-form', { id: 'one' })] }),
        newBlock('contact-form', { id: 'two' }),
      ],
    });
    expect(contactFormsOf(page).map((block) => block.id)).toEqual(['one', 'two']);
  });
});
