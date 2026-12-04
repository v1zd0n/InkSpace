import { describe, expect, it } from 'vitest';

import { buildApp } from './app.js';
import type { Database } from './db/client.js';
import { memoryStorage } from './media/storage.js';
import { useTestApp } from './test/helpers.js';

describe('GET /api/health', () => {
  const context = useTestApp();

  it('says the API and the database are up', async () => {
    const response = await context.app.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', database: 'ok' });
  });

  it('answers 503 when the database cannot be reached', async () => {
    const brokenDb = {
      execute: () => Promise.reject(new Error('connection refused')),
    } as unknown as Database;
    const app = await buildApp({ db: brokenDb, storage: memoryStorage(), logger: false });
    try {
      const response = await app.inject({ method: 'GET', url: '/api/health' });
      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual({ status: 'error', database: 'down' });
    } finally {
      await app.close();
    }
  });

  it('answers unknown addresses with not_found', async () => {
    const response = await context.app.inject({ method: 'GET', url: '/api/nothing-here' });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: 'not_found' });
  });

  it('shows a page, not JSON, to a browser on a domain that leads to no site', async () => {
    const page = await context.app.inject({
      method: 'GET',
      url: '/',
      headers: { host: 'www.removed-domain.bg' },
    });
    expect(page.statusCode).toBe(404);
    expect(page.headers['content-type']).toMatch(/text\/html/);
    expect(page.body).toContain('Няма такъв сайт');
    const posted = await context.app.inject({ method: 'POST', url: '/kontakti' });
    expect(posted.json()).toMatchObject({ code: 'not_found' });
  });
});
