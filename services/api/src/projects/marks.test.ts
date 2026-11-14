import { describe, expect, it } from 'vitest';

import { addProjectMember } from './members.js';
import {
  createProject,
  insertSection,
  registerUser,
  saveOperations,
  useTestApp,
} from '../test/helpers.js';

interface Listed {
  id: string;
  favourite: boolean;
  archived: boolean;
  pageCount: number;
  preview: { blocks: string[] };
}

describe('marks on projects', () => {
  const context = useTestApp();

  const list = async (cookies: Record<string, string>) =>
    (await context.app.inject({ method: 'GET', url: '/api/projects', cookies })).json<{
      items: Listed[];
    }>().items;

  it('mark a favourite and put a project away, for the member alone', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    const editor = await registerUser(context.app);
    await addProjectMember(context.db, project.id, editor.id, 'viewer');

    const marked = await context.app.inject({
      method: 'PATCH',
      url: `/api/projects/${project.id}/mark`,
      cookies: editor.cookies,
      payload: { favourite: true, archived: true },
    });
    expect(marked.statusCode).toBe(200);
    expect(marked.json()).toMatchObject({ id: project.id, favourite: true, archived: true });

    expect(await list(editor.cookies)).toMatchObject([{ favourite: true, archived: true }]);
    // The owner's own list is as it was.
    expect(await list(owner.cookies)).toMatchObject([{ favourite: false, archived: false }]);

    const back = await context.app.inject({
      method: 'PATCH',
      url: `/api/projects/${project.id}/mark`,
      cookies: editor.cookies,
      payload: { archived: false },
    });
    // Only what is sent changes.
    expect(back.json()).toMatchObject({ favourite: true, archived: false });
  });

  it('are not for people outside the project', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner);
    const stranger = await registerUser(context.app);
    const response = await context.app.inject({
      method: 'PATCH',
      url: `/api/projects/${project.id}/mark`,
      cookies: stranger.cookies,
      payload: { favourite: true },
    });
    expect(response.statusCode).toBe(404);
    const wrong = await context.app.inject({
      method: 'PATCH',
      url: `/api/projects/${project.id}/mark`,
      cookies: owner.cookies,
      payload: { favourite: 'да' },
    });
    expect(wrong.statusCode).toBe(400);
  });

  it('come with the number of pages and a picture of the home page', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner);
    await saveOperations(context.app, owner, project, 0, [insertSection(0, 'Добре дошли')]);
    expect(await list(owner.cookies)).toMatchObject([
      { id: project.id, pageCount: 1, preview: { blocks: ['text'] } },
    ]);
  });
});
