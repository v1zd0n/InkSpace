import { describe, expect, it } from 'vitest';

import { seed, seedAccounts } from './seed.js';
import { sessionCookies, useTestApp } from './test/helpers.js';

describe('seed', () => {
  const context = useTestApp();

  async function login(email: string, password: string) {
    const response = await context.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password },
    });
    expect(response.statusCode).toBe(200);
    return sessionCookies(response);
  }

  it('creates one account for every role, all members of the demo project', async () => {
    await seed(context.db);

    expect(seedAccounts.map((account) => account.role)).toEqual(['owner', 'editor', 'viewer']);
    for (const account of seedAccounts) {
      const cookies = await login(account.email, account.password);
      const projects = await context.app.inject({ method: 'GET', url: '/api/projects', cookies });
      expect(projects.json().items).toEqual([
        expect.objectContaining({ name: 'Пекарна „Слънце“', role: account.role }),
      ]);
    }
  });

  it('gives the demo project a real page that loads', async () => {
    await seed(context.db);
    const owner = seedAccounts[0];
    const cookies = await login(owner.email, owner.password);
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
    const owner = seedAccounts[0];
    const cookies = await login(owner.email, owner.password);
    const projects = await context.app.inject({ method: 'GET', url: '/api/projects', cookies });
    expect(projects.json().items).toHaveLength(1);
  });

  it('refuses to run in production', async () => {
    await expect(seed(context.db, { NODE_ENV: 'production' })).rejects.toThrow(/production/);
  });
});
