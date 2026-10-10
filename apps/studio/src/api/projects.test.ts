import { describe, expect, it } from 'vitest';

import { demoAccount } from '../mocks/db';
import { mockDb } from '../test/server';
import { login, register } from './auth';
import { getProject, listProjects } from './projects';

describe('projects API against the mock', () => {
  it('needs a session', async () => {
    await expect(listProjects()).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
  });

  it('lists the projects of the user, most recently changed first', async () => {
    await login({ email: demoAccount.email, password: demoAccount.password });

    const projects = await listProjects();

    expect(projects.map((project) => project.id)).toEqual([
      'demo-blog',
      'demo-bakery',
      'demo-portfolio',
    ]);
  });

  it('returns one project', async () => {
    await login({ email: demoAccount.email, password: demoAccount.password });

    await expect(getProject('demo-blog')).resolves.toMatchObject({
      id: 'demo-blog',
      name: 'Моят блог',
    });
  });

  it('answers 404 for unknown projects and for projects of other users', async () => {
    await register({ name: 'Иван', email: 'ivan@primer.bg', password: 'tainaparola' });

    await expect(listProjects()).resolves.toEqual([]);
    await expect(getProject('demo-blog')).rejects.toMatchObject({ status: 404 });
    await expect(getProject('missing')).rejects.toMatchObject({ status: 404, code: 'not_found' });
    expect(mockDb.sessionUser()?.email).toBe('ivan@primer.bg');
  });
});
