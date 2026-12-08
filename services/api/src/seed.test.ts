import { describe, expect, it } from 'vitest';

import { seed, seedAccount, teamSeedAccounts } from './seed.js';
import { sessionCookies, useTestApp } from './test/helpers.js';

describe('seed', () => {
  const context = useTestApp();

  async function login(account: { email: string; password: string } = seedAccount) {
    const response = await context.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: account.email, password: account.password },
    });
    expect(response.statusCode).toBe(200);
    return sessionCookies(response);
  }

  it('creates the one test account, which owns the demo site and so may do everything', async () => {
    await seed(context.db);

    const cookies = await login();
    const projects = await context.app.inject({ method: 'GET', url: '/api/projects', cookies });
    expect(projects.json().items).toEqual([
      expect.objectContaining({ name: 'Пекарна „Слънце“', role: 'owner' }),
    ]);
  });

  it.each(teamSeedAccounts)(
    'creates a test account with only the $role role in the demo site',
    async (account) => {
      await seed(context.db);
      const cookies = await login(account);
      const projects = await context.app.inject({ method: 'GET', url: '/api/projects', cookies });
      expect(projects.json().items).toEqual([
        expect.objectContaining({ name: 'Пекарна „Слънце“', role: account.role }),
      ]);
    },
  );

  it('gives the demo site a real page that loads', async () => {
    await seed(context.db);
    const cookies = await login();
    const [project] = (
      await context.app.inject({ method: 'GET', url: '/api/projects', cookies })
    ).json().items;
    const page = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/pages/${project.homePageId}`,
      cookies,
    });
    expect(page.statusCode).toBe(200);
    expect(page.json().page.root.children.length).toBeGreaterThan(0);
  });

  it('can run twice without making duplicates', async () => {
    await seed(context.db);
    await seed(context.db);
    const cookies = await login();
    const projects = await context.app.inject({ method: 'GET', url: '/api/projects', cookies });
    expect(projects.json().items).toHaveLength(1);
  });

  it('refuses to run in production', async () => {
    await expect(seed(context.db, { NODE_ENV: 'production' })).rejects.toThrow(/production/);
  });
});
