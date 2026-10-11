import 'fake-indexeddb/auto';

import { createStore } from 'idb-keyval';
import { describe, expect, it } from 'vitest';

import { createOfflineQueue } from './offlineQueue';

const op = { type: 'updateMeta', id: 'hero', patch: { name: 'Начало' } } as const;
let n = 0;
const freshQueue = () => createOfflineQueue(() => createStore(`test-${n++}`, 'unsaved'));

describe('offline queue', () => {
  it('keeps the unsaved operations of each page until they are cleared', async () => {
    const queue = freshQueue();
    expect(await queue.read('blog', 'home')).toBeUndefined();

    await queue.write('blog', 'home', { baseVersion: 3, operations: [op] });
    await queue.write('blog', 'about', { baseVersion: 1, operations: [] });
    expect(await queue.read('blog', 'home')).toEqual({ baseVersion: 3, operations: [op] });
    expect(await queue.read('other', 'home')).toBeUndefined();

    await queue.clear('blog', 'home');
    expect(await queue.read('blog', 'home')).toBeUndefined();
    expect(await queue.read('blog', 'about')).toEqual({ baseVersion: 1, operations: [] });
  });

  it('ignores data that is not a list of operations', async () => {
    const queue = freshQueue();
    await queue.write('blog', 'home', {
      baseVersion: 1,
      operations: [{ type: 'explode' } as never],
    });
    expect(await queue.read('blog', 'home')).toBeUndefined();
  });

  it('never fails when IndexedDB cannot be used', async () => {
    const queue = createOfflineQueue(() => {
      throw new Error('IndexedDB is blocked');
    });
    await expect(queue.write('blog', 'home', { baseVersion: 1, operations: [op] })).resolves.toBe(
      undefined,
    );
    expect(await queue.read('blog', 'home')).toBeUndefined();
    await expect(queue.clear('blog', 'home')).resolves.toBe(undefined);
  });
});
