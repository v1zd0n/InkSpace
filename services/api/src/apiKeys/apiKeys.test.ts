import { describe, expect, it } from 'vitest';

import { apiKeys } from '../db/schema.js';
import { addProjectMember } from '../projects/members.js';
import {
  createProject,
  registerUser,
  type TestProject,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import { hashApiKey, isApiKey, isUnderProject, maxApiKeys, newApiKey } from './apiKeys.js';

describe('API key helpers', () => {
  it('makes long random keys that are told apart from Supabase tokens by their prefix', () => {
    const key = newApiKey();
    expect(key).toMatch(/^ssb_[\w-]{43}$/);
    expect(newApiKey()).not.toBe(key);
    expect(isApiKey(key)).toBe(true);
    expect(isApiKey('eyJhbGciOiJFUzI1NiJ9.e30.x')).toBe(false);
    expect(hashApiKey(key)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("knows the paths of a site's own endpoints", () => {
    expect(isUnderProject('/api/projects/abc', 'abc')).toBe(true);
    expect(isUnderProject('/api/projects/abc/pages/home', 'abc')).toBe(true);
    expect(isUnderProject('/api/projects/abcd', 'abc')).toBe(false);
    expect(isUnderProject('/api/projects', 'abc')).toBe(false);
    expect(isUnderProject('/api/auth/me', 'abc')).toBe(false);
  });
});

describe('API keys', () => {
  const context = useTestApp();

  async function site() {
    const owner = await registerUser(context.app, { name: 'Ана' });
    const editor = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    return { owner, editor, viewer, project, base: `/api/projects/${project.id}/api-keys` };
  }

  const call = (user: TestUser, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) =>
    context.app.inject({ method, url, cookies: user.cookies, payload });

  async function makeKey(owner: TestUser, project: TestProject, name = 'Склад') {
    const response = await call(owner, 'POST', `/api/projects/${project.id}/api-keys`, { name });
    expect(response.statusCode).toBe(201);
    return response.json<{ key: string; items: { id: string; preview: string }[] }>();
  }

  const withKey = (key: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    context.app.inject({ method, url, headers: { authorization: `Bearer ${key}` }, payload });

  it('shows the whole key once; the list has only its end, and only its hash is kept', async () => {
    const { owner, project, base } = await site();
    const { key, items } = await makeKey(owner, project, ' Склад ');
    expect(items).toEqual([
      {
        id: expect.any(String),
        name: 'Склад',
        createdAt: expect.any(String),
        lastUsedAt: null,
        preview: `…${key.slice(-4)}`,
      },
    ]);
    const list = await call(owner, 'GET', base);
    expect(list.json()).toEqual({ items });
    expect(list.body).not.toContain(key);
    const [row] = await context.db.select().from(apiKeys);
    expect(row?.keyHash).toBe(hashApiKey(key));
    expect(JSON.stringify(row)).not.toContain(key);
  });

  it("reads the site's endpoints, as its owner, and notes when it was last used", async () => {
    const { owner, project, base } = await site();
    const { key } = await makeKey(owner, project);
    const read = await withKey(key, 'GET', `/api/projects/${project.id}/site`);
    expect(read.statusCode).toBe(200);
    expect(read.json()).toMatchObject({ settings: { name: 'Пекарна' } });
    const page = await withKey(
      key,
      'GET',
      `/api/projects/${project.id}/pages/${project.homePageId}`,
    );
    expect(page.statusCode).toBe(200);
    const [listed] = (await call(owner, 'GET', base)).json().items;
    expect(Date.parse(listed.lastUsedAt)).toBeGreaterThan(Date.now() - 60_000);
  });

  it('never changes anything, never reads another site or the account', async () => {
    const { owner, project } = await site();
    const other = await createProject(context.app, owner, 'Друг сайт');
    const { key } = await makeKey(owner, project);
    const write = await withKey(key, 'POST', `/api/projects/${project.id}/publish`);
    expect(write.statusCode).toBe(403);
    expect(write.json()).toMatchObject({ code: 'api_key_read_only' });
    for (const url of [`/api/projects/${other.id}`, '/api/projects', '/api/auth/me']) {
      const response = await withKey(key, 'GET', url);
      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({ code: 'api_key_scope' });
    }
    // Not even with a path that only starts like its own site's.
    const tricky = await withKey(key, 'GET', `/api/projects/${project.id}x`);
    expect(tricky.json()).toMatchObject({ code: 'api_key_scope' });
  });

  it('an unknown or deleted key is nobody', async () => {
    const { owner, project, base } = await site();
    const { key, items } = await makeKey(owner, project);
    expect((await withKey(newApiKey(), 'GET', `/api/projects/${project.id}`)).statusCode).toBe(401);
    const deleted = await call(owner, 'DELETE', `${base}/${items[0]?.id}`);
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toEqual({ items: [] });
    expect((await withKey(key, 'GET', `/api/projects/${project.id}`)).statusCode).toBe(401);
    expect((await call(owner, 'DELETE', `${base}/${items[0]?.id}`)).statusCode).toBe(404);
    expect((await call(owner, 'DELETE', `${base}/nonsense`)).statusCode).toBe(404);
  });

  it('only the owner makes and deletes keys; editors see the list, viewers do not', async () => {
    const { owner, editor, viewer, project, base } = await site();
    const { items } = await makeKey(owner, project);
    expect((await call(editor, 'GET', base)).statusCode).toBe(200);
    expect((await call(viewer, 'GET', base)).statusCode).toBe(403);
    expect((await call(editor, 'POST', base, { name: 'x' })).statusCode).toBe(403);
    expect((await call(editor, 'DELETE', `${base}/${items[0]?.id}`)).statusCode).toBe(403);
    const stranger = await registerUser(context.app);
    expect((await call(stranger, 'GET', base)).statusCode).toBe(404);
  });

  it('checks the name and keeps at most 20 keys per site', async () => {
    const { owner, project, base } = await site();
    for (const name of ['', '   ', 'x'.repeat(61)]) {
      expect((await call(owner, 'POST', base, { name })).statusCode).toBe(400);
    }
    for (let index = 0; index < maxApiKeys; index += 1) await makeKey(owner, project, `К${index}`);
    const tooMany = await call(owner, 'POST', base, { name: 'Още' });
    expect(tooMany.statusCode).toBe(400);
    expect(tooMany.json()).toMatchObject({ code: 'too_many_keys' });
  });
});
