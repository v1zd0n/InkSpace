import { describe, expect, it } from 'vitest';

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

describe('PUT …/pages/{pageId}/seo', () => {
  const context = useTestApp();

  function saveSeo(user: TestUser, project: TestProject, baseVersion: number, seo: unknown) {
    return context.app.inject({
      method: 'PUT',
      url: `/api/projects/${project.id}/pages/${project.homePageId}/seo`,
      cookies: user.cookies,
      payload: { baseVersion, seo },
    });
  }

  async function loadPage(user: TestUser, project: TestProject) {
    const response = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/pages/${project.homePageId}`,
      cookies: user.cookies,
    });
    return response.json();
  }

  function restore(user: TestUser, project: TestProject, version: number, baseVersion: number) {
    return context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/pages/${project.homePageId}/versions/${version}/restore`,
      cookies: user.cookies,
      payload: { baseVersion },
    });
  }

  const bakery = {
    title: 'Пекарна Зора – хляб от квас',
    description: 'Хляб и козунак, изпечени всяка сутрин в Пловдив.',
    noindex: false,
  };

  it('saves the texts as a new version of the page', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);

    const response = await saveSeo(user, project, 0, bakery);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ version: 1 });
    expect(await loadPage(user, project)).toMatchObject({ version: 1, page: { seo: bakery } });

    const versions = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/pages/${project.homePageId}/versions`,
      cookies: user.cookies,
    });
    expect(versions.json().items[0]).toMatchObject({ version: 1, kind: 'edit', operationCount: 0 });
  });

  it('brings the earlier texts back when an earlier version is restored', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    await saveSeo(user, project, 0, { title: 'Първо' }); // version 1
    await saveOperations(context.app, user, project, 1, [insertSection(0)]); // version 2
    await saveSeo(user, project, 2, bakery); // version 3

    // Back to version 2: the section stays, the texts are those of version 1.
    const toTwo = await restore(user, project, 2, 3);
    expect(toTwo.statusCode).toBe(200);
    expect(toTwo.json().page.seo).toEqual({ title: 'Първо' });
    expect(toTwo.json().page.root.children).toHaveLength(1);

    // Back to version 0: no section, no texts.
    const toZero = await restore(user, project, 0, 4);
    expect(toZero.json().page).toMatchObject({ seo: {}, root: { children: [] } });

    // The restores can be undone too: version 3's texts come back.
    const toThree = await restore(user, project, 3, 5);
    expect(toThree.json().page.seo).toEqual(bakery);
  });

  it('refuses texts that are too long or fields that do not exist', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);

    const long = await saveSeo(user, project, 0, { description: 'а'.repeat(161) });
    expect(long.statusCode).toBe(400);
    expect(long.json()).toMatchObject({
      code: 'validation_failed',
      fields: { seo: 'invalid' },
    });
    expect((await saveSeo(user, project, 0, { keywords: 'хляб' })).statusCode).toBe(400);
    expect((await loadPage(user, project)).version).toBe(0);
  });

  it('answers 409 when the page changed since baseVersion', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    await saveOperations(context.app, user, project, 0, [insertSection(0)]);

    const response = await saveSeo(user, project, 0, bakery);
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: 'version_conflict', currentVersion: 1 });
  });

  it('is only for editors and owners', async () => {
    const owner = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const stranger = await registerUser(context.app);
    const project = await createProject(context.app, owner);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');

    expect((await saveSeo(viewer, project, 0, bakery)).statusCode).toBe(403);
    expect((await saveSeo(stranger, project, 0, bakery)).statusCode).toBe(404);
    expect((await saveSeo({ ...owner, cookies: {} }, project, 0, bakery)).statusCode).toBe(401);
    const missing = await context.app.inject({
      method: 'PUT',
      url: `/api/projects/${project.id}/pages/no-such-page/seo`,
      cookies: owner.cookies,
      payload: { baseVersion: 0, seo: bakery },
    });
    expect(missing.statusCode).toBe(404);
  });
});
