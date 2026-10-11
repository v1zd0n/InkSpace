import {
  type Operation,
  operationSchema,
  type SiteOperation,
  siteOperationSchema,
} from '@ssb/schema';
import { createStore, del, get, set, type UseStore } from 'idb-keyval';
import { z } from 'zod';

/** Operations of one page (or of the site) that the server does not have yet. */
export interface QueuedChanges {
  /** The version the operations were made on. */
  readonly baseVersion: number;
  readonly operations: readonly (Operation | SiteOperation)[];
}

/**
 * Unsaved operations of each page, kept in IndexedDB until the server has them, so closing the
 * tab, a crash or a lost connection never loses work. Best effort: when the browser blocks
 * IndexedDB, nothing is kept and nothing fails.
 */
export interface OfflineQueue {
  read(projectId: string, pageId: string): Promise<QueuedChanges | undefined>;
  write(projectId: string, pageId: string, changes: QueuedChanges): Promise<void>;
  clear(projectId: string, pageId: string): Promise<void>;
}

const queuedSchema = z.object({
  baseVersion: z.number().int().min(0),
  operations: z.array(z.union([operationSchema, siteOperationSchema])),
});

const keyOf = (projectId: string, pageId: string) => `${projectId}/${pageId}`;

export function createOfflineQueue(
  open: () => UseStore = () => createStore('ssb-studio', 'unsaved'),
) {
  let store: UseStore | null = null;
  const db = () => {
    store ??= open();
    return store;
  };

  const queue: OfflineQueue = {
    async read(projectId, pageId) {
      try {
        const parsed = queuedSchema.safeParse(await get(keyOf(projectId, pageId), db()));
        return parsed.success ? parsed.data : undefined;
      } catch {
        return undefined;
      }
    },
    async write(projectId, pageId, changes) {
      try {
        await set(keyOf(projectId, pageId), changes, db());
      } catch {
        // IndexedDB is blocked or full; the changes stay in memory and are saved when possible.
      }
    },
    async clear(projectId, pageId) {
      try {
        await del(keyOf(projectId, pageId), db());
      } catch {
        // Nothing was kept, so there is nothing to clear.
      }
    },
  };
  return queue;
}
