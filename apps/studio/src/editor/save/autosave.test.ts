import {
  applyOp,
  defaultTokens,
  findBlock,
  type Operation,
  type Page,
  type SiteOperation,
} from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VersionConflictError } from '../../api/pages';
import { useEditorStore } from '../editorStore';
import { createAutosaver, siteQueueKey, useSaveStatus } from './autosave';
import type { OfflineQueue, QueuedChanges } from './offlineQueue';

const store = () => useEditorStore.getState();
const status = () => useSaveStatus.getState().status;
const rename = (name: string): Operation => ({ type: 'updateMeta', id: 'hero', patch: { name } });

function memoryQueue() {
  const kept = new Map<string, QueuedChanges>();
  const queue: OfflineQueue = {
    read: async (projectId, pageId) => kept.get(`${projectId}/${pageId}`),
    write: async (projectId, pageId, changes) => void kept.set(`${projectId}/${pageId}`, changes),
    clear: async (projectId, pageId) => void kept.delete(`${projectId}/${pageId}`),
  };
  return {
    queue,
    kept: () => kept.get('demo-blog/blog-home'),
    keptSite: () => kept.get(`demo-blog/${siteQueueKey}`),
  };
}

function load(version = 1) {
  store().loadPage({
    projectId: 'demo-blog',
    site: {
      settings: { name: 'Моят блог', language: 'bg' },
      tokens: defaultTokens,
      pages: [{ id: 'blog-home', slug: '', title: 'Блогът на Мария' }],
    },
    page: fixtures.blogHome,
    version,
    siteVersion: 4,
  });
}

let online = true;
const save = vi.fn<(...args: [string, string, number, Operation[]]) => Promise<number>>();
const saveSite = vi.fn<(...args: [string, number, SiteOperation[]]) => Promise<number>>();
const darker: SiteOperation = { type: 'updateTokens', patch: { colors: { primary: '#123456' } } };
let saver: ReturnType<typeof createAutosaver>;
let serverPage: { page: Page; version: number };
const serverSite = {
  settings: { name: 'Моят блог', language: 'bg' },
  tokens: { ...defaultTokens, colors: { ...defaultTokens.colors, text: '#000000' } },
  pages: [{ id: 'blog-home', slug: '', title: 'Блогът на Мария' }],
};
let memory: ReturnType<typeof memoryQueue>;

beforeEach(() => {
  vi.useFakeTimers();
  online = true;
  save.mockReset();
  save.mockImplementation(async (_project, _page, base) => base + 1);
  saveSite.mockReset();
  saveSite.mockImplementation(async (_project, base) => base + 1);
  memory = memoryQueue();
  useSaveStatus.setState({ status: 'saved', conflicts: [] });
  load();
  serverPage = { page: fixtures.blogHome, version: 1 };
  saver = createAutosaver({
    save,
    saveSite,
    fetchPage: async () => serverPage,
    fetchSite: async () => ({ ...serverSite, version: 7 }),
    queue: memory.queue,
    isOnline: () => online,
  });
  saver.start();
});

afterEach(() => {
  saver.stop();
  vi.useRealTimers();
});

describe('autosave', () => {
  it('saves two seconds after the last change, with the version the changes were made on', async () => {
    store().apply([rename('А')], 'преименуване');
    expect(status()).toBe('unsaved');
    await vi.advanceTimersByTimeAsync(1500);
    store().apply([rename('Б')], 'преименуване');
    await vi.advanceTimersByTimeAsync(1999);
    expect(save).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledWith('demo-blog', 'blog-home', 1, [rename('А'), rename('Б')]);
    expect(status()).toBe('saved');
    expect(store().pending).toEqual([]);
    expect(store().pageVersion).toBe(2);
    expect(memory.kept()).toBeUndefined();
  });

  it('keeps unsaved changes in IndexedDB at once, before they are saved', async () => {
    store().apply([rename('А')], 'преименуване');
    await vi.advanceTimersByTimeAsync(0);
    expect(memory.kept()).toEqual({ baseVersion: 1, operations: [rename('А')] });
  });

  it('sends changes made during a save in the next batch, on the new version', async () => {
    let finish: (version: number) => void = () => {};
    save.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    store().apply([rename('А')], 'преименуване');
    await vi.advanceTimersByTimeAsync(2000);
    expect(status()).toBe('saving');

    store().apply([rename('Б')], 'преименуване');
    finish(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(store().pending).toEqual([rename('Б')]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenLastCalledWith('demo-blog', 'blog-home', 2, [rename('Б')]);
    expect(status()).toBe('saved');
  });

  it('waits offline with the changes kept, and saves when the connection is back', async () => {
    online = false;
    store().apply([rename('А')], 'преименуване');
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).not.toHaveBeenCalled();
    expect(status()).toBe('offline');
    expect(memory.kept()?.operations).toEqual([rename('А')]);

    online = true;
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(1);
    expect(status()).toBe('saved');
    expect(memory.kept()).toBeUndefined();
  });

  it('treats a failed request as offline and tries again later', async () => {
    save.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    store().apply([rename('А')], 'преименуване');
    await vi.advanceTimersByTimeAsync(2000);
    expect(status()).toBe('offline');
    expect(store().pending).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(status()).toBe('saved');
  });

  it('stops on a version conflict and keeps the changes', async () => {
    save.mockRejectedValueOnce(new VersionConflictError(5));
    store().apply([rename('А')], 'преименуване');
    await vi.advanceTimersByTimeAsync(2000);
    expect(status()).toBe('conflict');
    expect(memory.kept()?.operations).toEqual([rename('А')]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('saves at once on flush, e.g. before another page opens', async () => {
    store().apply([rename('А')], 'преименуване');
    await saver.flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(status()).toBe('saved');
  });
});

describe('autosave of site changes (design tokens)', () => {
  it('saves token changes with the site version, apart from the page', async () => {
    store().applySite([darker], 'основен цвят');
    expect(memory.keptSite()?.operations).toBeUndefined();
    await vi.advanceTimersByTimeAsync(0);
    expect(memory.keptSite()).toEqual({ baseVersion: 4, operations: [darker] });

    await vi.advanceTimersByTimeAsync(2000);
    expect(saveSite).toHaveBeenCalledWith('demo-blog', 4, [darker]);
    expect(save).not.toHaveBeenCalled();
    expect(store().siteVersion).toBe(5);
    expect(store().sitePending).toEqual([]);
    expect(memory.keptSite()).toBeUndefined();
    expect(status()).toBe('saved');
  });

  it('saves page and site changes made together, each where it belongs', async () => {
    store().apply([rename('А')], 'преименуване');
    store().applySite([darker], 'основен цвят');
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledWith('demo-blog', 'blog-home', 1, [rename('А')]);
    expect(saveSite).toHaveBeenCalledWith('demo-blog', 4, [darker]);
    expect(status()).toBe('saved');
  });

  it('brings back kept site changes for the same site version', async () => {
    await memory.queue.write('demo-blog', siteQueueKey, { baseVersion: 4, operations: [darker] });
    expect(await saver.restore('demo-blog', 'blog-home')).toBe(1);
    expect(store().site?.tokens.colors.primary).toBe('#123456');
    expect(store().sitePending).toEqual([darker]);
  });
});

describe('restoring kept changes', () => {
  it('re-applies changes kept for the same version and saves them', async () => {
    await memory.queue.write('demo-blog', 'blog-home', {
      baseVersion: 1,
      operations: [rename('Офлайн')],
    });

    expect(await saver.restore('demo-blog', 'blog-home')).toBe(1);
    expect(findBlock(store().page!, 'hero')?.block.meta?.name).toBe('Офлайн');
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledWith('demo-blog', 'blog-home', 1, [rename('Офлайн')]);
  });

  it('drops kept changes whose batch already reached the server', async () => {
    load(2);
    await memory.queue.write('demo-blog', 'blog-home', {
      baseVersion: 1,
      operations: [rename('А')],
    });
    expect(await saver.restore('demo-blog', 'blog-home')).toBe(0);
    expect(memory.kept()).toBeUndefined();
    expect(store().pending).toEqual([]);
  });

  it('keeps changes made on an older page and says the page changed elsewhere', async () => {
    load(5);
    await memory.queue.write('demo-blog', 'blog-home', {
      baseVersion: 1,
      operations: [rename('А')],
    });
    expect(await saver.restore('demo-blog', 'blog-home')).toBe(0);
    expect(memory.kept()).toBeDefined();
    expect(status()).toBe('conflict');
  });

  it('restores nothing when nothing was kept', async () => {
    expect(await saver.restore('demo-blog', 'blog-home')).toBe(0);
  });
});

describe('resolving a conflict', () => {
  const title = (text: string): Operation => ({
    type: 'updateProps',
    id: 'hero-title',
    patch: { text },
  });

  async function conflictOnPage() {
    save.mockRejectedValueOnce(new VersionConflictError(2));
    store().apply([title('Моето заглавие')], 'промяна');
    await vi.advanceTimersByTimeAsync(2000);
    expect(useSaveStatus.getState()).toMatchObject({ status: 'conflict', conflicts: ['page'] });
  }

  it('waits for a choice and sends nothing on top of the conflict', async () => {
    await conflictOnPage();
    store().apply([rename('Още')], 'преименуване');
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('keeps the changes by applying them on the latest version and saving them', async () => {
    await conflictOnPage();
    // Someone else renamed the footer meanwhile: version 2 on the server.
    serverPage = {
      page: applyOp(fixtures.blogHome, rename('Друг')).page,
      version: 2,
    };
    expect(await saver.resolveConflict('keep')).toBe(true);
    const page = store().page!;
    expect(findBlock(page, 'hero-title')?.block.props.text).toBe('Моето заглавие');
    expect(findBlock(page, 'hero')?.block.meta?.name).toBe('Друг');
    expect(save).toHaveBeenLastCalledWith('demo-blog', 'blog-home', 2, [title('Моето заглавие')]);
    expect(useSaveStatus.getState()).toMatchObject({ status: 'saved', conflicts: [] });
  });

  it('says when the changes no longer fit, and changes nothing', async () => {
    await conflictOnPage();
    serverPage = {
      page: applyOp(fixtures.blogHome, { type: 'remove', id: 'hero-title' }).page,
      version: 2,
    };
    expect(await saver.resolveConflict('keep')).toBe(false);
    expect(findBlock(store().page!, 'hero-title')?.block.props.text).toBe('Моето заглавие');
    expect(useSaveStatus.getState().conflicts).toEqual(['page']);
  });

  it('drops the changes and shows the latest version when they are discarded', async () => {
    await conflictOnPage();
    serverPage = { page: applyOp(fixtures.blogHome, rename('Друг')).page, version: 2 };
    expect(await saver.resolveConflict('discard')).toBe(true);
    expect(findBlock(store().page!, 'hero-title')?.block.props.text).toBe('Блогът на Мария');
    expect(store().pageVersion).toBe(2);
    expect(store().pending).toEqual([]);
    expect(memory.kept()).toBeUndefined();
    expect(useSaveStatus.getState()).toMatchObject({ status: 'saved', conflicts: [] });
  });

  it('resolves a conflict of the theme the same way', async () => {
    saveSite.mockRejectedValueOnce(new VersionConflictError(7));
    store().applySite([darker], 'основен цвят');
    await vi.advanceTimersByTimeAsync(2000);
    expect(useSaveStatus.getState().conflicts).toEqual(['site']);

    expect(await saver.resolveConflict('keep')).toBe(true);
    expect(store().site?.tokens.colors).toMatchObject({ primary: '#123456', text: '#000000' });
    expect(saveSite).toHaveBeenLastCalledWith('demo-blog', 7, [darker]);
  });

  it('offers the same choice for changes kept from a closed tab on an older version', async () => {
    load(5);
    await memory.queue.write('demo-blog', 'blog-home', {
      baseVersion: 1,
      operations: [title('Офлайн')],
    });
    expect(await saver.restore('demo-blog', 'blog-home')).toBe(0);
    expect(useSaveStatus.getState().conflicts).toEqual(['page']);
    serverPage = { page: fixtures.blogHome, version: 5 };
    expect(await saver.resolveConflict('keep')).toBe(true);
    expect(findBlock(store().page!, 'hero-title')?.block.props.text).toBe('Офлайн');
    expect(save).toHaveBeenLastCalledWith('demo-blog', 'blog-home', 5, [title('Офлайн')]);
  });
});
