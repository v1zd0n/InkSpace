import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { defineModule } from './define.js';
import { dispatch } from './dispatch.js';
import { createModuleRegistry, ModuleDefinitionError } from './registry.js';
import { memoryModuleStore } from './store.js';
import type { RouteBuilder, SiteModules } from './types.js';

/** A small module for the tests: visitors sign a guestbook, the owner reads it. */
const guestbook = defineModule({
  id: 'guestbook',
  labels: {
    bg: { name: 'Книга за гости', description: 'Посетителите оставят поздрав.' },
    en: { name: 'Guestbook', description: 'Visitors leave a greeting.' },
  },
  blocks: ['contact-form'],
  settings: z.object({ maxLength: z.number().int().min(10).max(500), open: z.boolean() }),
  defaultSettings: { maxLength: 100, open: true },
  routes: (r) => [
    r.post(
      '/entries',
      z.object({ name: z.string().min(1), text: z.string().min(1) }),
      async ({ body }, ctx) => {
        if (!ctx.settings.open) return { status: 403, body: { code: 'closed' } };
        const text = body.text.slice(0, ctx.settings.maxLength);
        const record = await ctx.store.insert('entries', { name: body.name, text });
        return { status: 201, body: { id: record.id } };
      },
    ),
    r.get('/entries', async (_request, ctx) => {
      const entries = await ctx.store.list('entries');
      return { status: 200, body: { items: entries.map((entry) => entry.data) } };
    }),
    r.get('/boom', async () => {
      throw new Error('secret detail');
    }),
  ],
  panel: {
    async load(ctx) {
      return { entries: await ctx.store.count('entries') };
    },
  },
});

const site = (modules: SiteModules['modules'] = {}): SiteModules => ({
  siteId: 'site-1',
  modules: { guestbook: { enabled: true, settings: {} }, ...modules },
});

describe('createModuleRegistry', () => {
  it('lists the modules for the studio, in its language, with which are on', () => {
    const registry = createModuleRegistry([guestbook]);
    expect(registry.catalog('bg', site())).toEqual([
      {
        id: 'guestbook',
        name: 'Книга за гости',
        description: 'Посетителите оставят поздрав.',
        enabled: true,
      },
    ]);
    expect(registry.catalog('en', { siteId: 's', modules: {} })[0]).toMatchObject({
      name: 'Guestbook',
      enabled: false,
    });
  });

  it('fills settings with the defaults and checks them', () => {
    const registry = createModuleRegistry([guestbook]);
    expect(registry.settings('guestbook', { maxLength: 20 })).toEqual({
      maxLength: 20,
      open: true,
    });
    expect(registry.settings('guestbook', undefined)).toEqual({ maxLength: 100, open: true });
    expect(() => registry.settings('guestbook', { maxLength: 5 })).toThrow();
    expect(() => registry.settings('nope', {})).toThrow(/Unknown module/);
  });

  it('refuses broken definitions when the server starts', () => {
    const bad = (change: object) => () =>
      createModuleRegistry([{ ...guestbook, ...change } as typeof guestbook]);
    expect(() => createModuleRegistry([guestbook, guestbook])).toThrow(ModuleDefinitionError);
    expect(bad({ id: 'Guest Book' })).toThrow(/id/);
    expect(bad({ defaultSettings: { maxLength: 1, open: true } })).toThrow(/default settings/);
    const ok = async () => ({ status: 200, body: {} });
    expect(bad({ routes: (r: RouteBuilder) => [r.get('/x', ok), r.get('/x', ok)] })).toThrow(
      /twice/,
    );
    expect(bad({ routes: (r: RouteBuilder) => [r.get('x', ok)] })).toThrow(/path/);
    expect(() => createModuleRegistry([guestbook], { blockTypes: ['heading'] })).toThrow(
      /contact-form/,
    );
    expect(() => createModuleRegistry([guestbook], { blockTypes: ['contact-form'] })).not.toThrow();
  });

  it('loads the data of the management panel with the site’s own store', async () => {
    const registry = createModuleRegistry([guestbook]);
    const store = memoryModuleStore();
    await store.forModule('site-1', 'guestbook').insert('entries', { name: 'А', text: 'Б' });
    expect(await registry.panelData('guestbook', site(), store)).toEqual({ entries: 1 });
    expect(await registry.panelData('guestbook', site(), store, 'site-2')).toBeNull();
  });
});

describe('dispatch', () => {
  const setup = () => ({ registry: createModuleRegistry([guestbook]), store: memoryModuleStore() });

  it('runs a module endpoint with its settings and its own store', async () => {
    const { registry, store } = setup();
    const post = await dispatch(registry, store, site(), {
      moduleId: 'guestbook',
      method: 'POST',
      path: '/entries',
      body: { name: 'Ана', text: 'Здравейте от Пловдив' },
    });
    expect(post.status).toBe(201);
    const get = await dispatch(registry, store, site(), {
      moduleId: 'guestbook',
      method: 'GET',
      path: '/entries',
    });
    expect(get).toEqual({
      status: 200,
      body: { items: [{ name: 'Ана', text: 'Здравейте от Пловдив' }] },
    });
  });

  it('gives each site its own data', async () => {
    const { registry, store } = setup();
    const request = { moduleId: 'guestbook', method: 'POST' as const, path: '/entries' };
    await dispatch(registry, store, site(), { ...request, body: { name: 'a', text: 'b' } });
    const other = await dispatch(
      registry,
      store,
      { ...site(), siteId: 'site-2' },
      { ...request, method: 'GET' },
    );
    expect(other.body).toEqual({ items: [] });
  });

  it('uses the site’s settings', async () => {
    const { registry, store } = setup();
    const closed = site({ guestbook: { enabled: true, settings: { open: false } } });
    const answer = await dispatch(registry, store, closed, {
      moduleId: 'guestbook',
      method: 'POST',
      path: '/entries',
      body: { name: 'a', text: 'b' },
    });
    expect(answer).toEqual({ status: 403, body: { code: 'closed' } });
  });

  it('answers 404 for unknown or switched-off modules and unknown paths', async () => {
    const { registry, store } = setup();
    const get = (moduleId: string, path: string, s = site()) =>
      dispatch(registry, store, s, { moduleId, method: 'GET', path });
    expect((await get('nope', '/entries')).status).toBe(404);
    expect((await get('guestbook', '/other')).status).toBe(404);
    const off = site({ guestbook: { enabled: false, settings: {} } });
    expect((await get('guestbook', '/entries', off)).status).toBe(404);
    expect((await get('guestbook', '/entries', { siteId: 's', modules: {} })).status).toBe(404);
  });

  it('answers 400 with the fields when the body does not fit', async () => {
    const { registry, store } = setup();
    const answer = await dispatch(registry, store, site(), {
      moduleId: 'guestbook',
      method: 'POST',
      path: '/entries',
      body: { name: '' },
    });
    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({
      code: 'validation_failed',
      fields: { name: expect.any(String), text: expect.any(String) },
    });
  });

  it('answers 500 without the error’s details when a module fails', async () => {
    const { registry, store } = setup();
    const answer = await dispatch(registry, store, site(), {
      moduleId: 'guestbook',
      method: 'GET',
      path: '/boom',
    });
    expect(answer).toEqual({ status: 500, body: { code: 'module_failed' } });
  });
});

describe('memoryModuleStore', () => {
  it('lists newest first with a limit, and counts', async () => {
    let tick = 0;
    const store = memoryModuleStore(() => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)));
    const scoped = store.forModule('s', 'm');
    for (const n of [1, 2, 3]) await scoped.insert('things', { n });
    expect((await scoped.list('things', { limit: 2 })).map((record) => record.data)).toEqual([
      { n: 3 },
      { n: 2 },
    ]);
    expect(await scoped.count('things')).toBe(3);
    expect(await store.forModule('s', 'other').count('things')).toBe(0);
  });
});
