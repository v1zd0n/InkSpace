import { describe, expect, it } from 'vitest';

import {
  createProject,
  registerUser,
  saveOperations,
  type TestProject,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';

interface Block {
  id: string;
  type: string;
  props: Record<string, unknown>;
  children: Block[];
}

describe('the pages of a site', () => {
  const context = useTestApp();

  const addPage = (user: TestUser, project: TestProject, title: string) =>
    context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/pages`,
      cookies: user.cookies,
      payload: { title },
    });

  const site = async (user: TestUser, project: TestProject) =>
    (
      await context.app.inject({
        method: 'GET',
        url: `/api/projects/${project.id}/site`,
        cookies: user.cookies,
      })
    ).json() as { pages: { id: string; slug: string; title: string }[] };

  const page = async (user: TestUser, project: TestProject, pageId: string) =>
    (
      await context.app.inject({
        method: 'GET',
        url: `/api/projects/${project.id}/pages/${pageId}`,
        cookies: user.cookies,
      })
    ).json() as { version: number; page: { root: Block } };

  const menuOf = (root: Block) =>
    root.children.find((block) => block.type === 'navigation')?.props.links;

  it('adds a page joined to the others by the menu of every page', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user, 'Моят блог');

    const response = await addPage(user, project, 'За нас');
    expect(response.statusCode).toBe(201);
    const created = response.json() as { version: number; page: { id: string; slug: string } };
    expect(created).toMatchObject({ version: 0, page: { slug: 'za-nas', title: 'За нас' } });

    expect((await site(user, project)).pages.map((entry) => entry.slug)).toEqual(['', 'za-nas']);
    // The home page had no menu: it gets one, a new version.
    const home = await page(user, project, project.homePageId);
    expect(home.version).toBe(1);
    expect(menuOf(home.page.root)).toBe('Начало | /\nЗа нас | /za-nas/');
    const about = await page(user, project, created.page.id);
    expect(menuOf(about.page.root)).toBe('Начало | /\nЗа нас | /za-nas/');

    // The same title again gets an address of its own.
    const again = (await addPage(user, project, 'За нас')).json();
    expect(again.page.slug).toBe('za-nas-2');
    expect(menuOf((await page(user, project, project.homePageId)).page.root)).toBe(
      'Начало | /\nЗа нас | /za-nas/\nЗа нас | /za-nas-2/',
    );
  });

  it('keeps the menu links that are not about pages', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const saved = await saveOperations(context.app, user, project, 0, [
      {
        type: 'insert',
        parentId: 'root',
        index: 0,
        block: {
          id: 'nav',
          type: 'navigation',
          props: { links: 'Начало | #main\nКонтакти | #kontakti' },
          style: {},
          children: [],
        },
      },
    ]);
    expect(saved.statusCode).toBe(200);
    await addPage(user, project, 'Галерия');
    expect(menuOf((await page(user, project, project.homePageId)).page.root)).toBe(
      'Начало | /\nГалерия | /galeria/\nКонтакти | #kontakti',
    );
  });

  it('deletes a page and takes its link out of every menu, but never the home page', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const about = (await addPage(user, project, 'За нас')).json();
    const contact = (await addPage(user, project, 'Контакти')).json();

    const deleted = await context.app.inject({
      method: 'DELETE',
      url: `/api/projects/${project.id}/pages/${about.page.id}`,
      cookies: user.cookies,
    });
    expect(deleted.statusCode).toBe(204);
    expect((await site(user, project)).pages.map((entry) => entry.slug)).toEqual(['', 'kontakti']);
    expect(menuOf((await page(user, project, contact.page.id)).page.root)).toBe(
      'Начало | /\nКонтакти | /kontakti/',
    );

    const home = await context.app.inject({
      method: 'DELETE',
      url: `/api/projects/${project.id}/pages/${project.homePageId}`,
      cookies: user.cookies,
    });
    expect(home.statusCode).toBe(400);
    expect(home.json()).toMatchObject({ code: 'home_page' });
  });

  it('needs a title, and keeps pages to their project and its editors', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const empty = await addPage(user, project, '');
    expect(empty.statusCode).toBe(400);

    const stranger = await registerUser(context.app);
    expect((await addPage(stranger, project, 'Чужда')).statusCode).toBe(404);
    const gone = await context.app.inject({
      method: 'DELETE',
      url: `/api/projects/${project.id}/pages/nyama`,
      cookies: user.cookies,
    });
    expect(gone.statusCode).toBe(404);
  });

  const change = (user: TestUser, project: TestProject, pageId: string, body: object) =>
    context.app.inject({
      method: 'PATCH',
      url: `/api/projects/${project.id}/pages/${pageId}`,
      cookies: user.cookies,
      payload: body,
    });

  it('renames a page: a new address, and every menu follows', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const about = (await addPage(user, project, 'За нас')).json();

    const renamed = await change(user, project, about.page.id, { title: 'Екип' });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json().pages.map((entry: { slug: string }) => entry.slug)).toEqual(['', 'ekip']);
    const renamedPage = await page(user, project, about.page.id);
    expect(renamedPage.page).toMatchObject({ title: 'Екип', slug: 'ekip' });
    expect(menuOf(renamedPage.page.root)).toBe('Начало | /\nЕкип | /ekip/');

    // The home page keeps its address.
    await change(user, project, project.homePageId, { title: 'Добре дошли' });
    expect((await site(user, project)).pages[0]).toMatchObject({ slug: '', title: 'Добре дошли' });
    expect(menuOf((await page(user, project, about.page.id)).page.root)).toBe(
      'Добре дошли | /\nЕкип | /ekip/',
    );
  });

  it('moves a page in the order of the menu, the home page first', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    await addPage(user, project, 'А');
    const b = (await addPage(user, project, 'Б')).json();

    const moved = await change(user, project, b.page.id, { position: 1 });
    expect(moved.json().pages.map((entry: { title: string }) => entry.title)).toEqual([
      'Начало',
      'Б',
      'А',
    ]);
    expect(menuOf((await page(user, project, project.homePageId)).page.root)).toBe(
      'Начало | /\nБ | /b/\nА | /a/',
    );
    const first = await change(user, project, b.page.id, { position: 0 });
    expect(first.json().pages[0].title).toBe('Начало');
  });

  it('copies a page with its blocks under a new title', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const about = (await addPage(user, project, 'За нас')).json();
    const copy = await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/pages`,
      cookies: user.cookies,
      payload: { title: 'За нас 2', copyOf: about.page.id },
    });
    expect(copy.statusCode).toBe(201);
    const copied = copy.json();
    expect(copied.page).toMatchObject({ title: 'За нас 2', slug: 'za-nas-2' });
    expect(copied.page.root.children.map((block: Block) => block.type)).toEqual(
      about.page.root.children.map((block: Block) => block.type),
    );
    const missing = await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/pages`,
      cookies: user.cookies,
      payload: { title: 'Х', copyOf: 'nyama' },
    });
    expect(missing.statusCode).toBe(404);
  });
});
