import { randomUUID } from 'node:crypto';

import type { ModuleStore, StoredRecord } from './types.js';

/** Keeps module data in memory: for tests and local development. */
export function memoryModuleStore(now: () => Date = () => new Date()): ModuleStore {
  const collections = new Map<string, StoredRecord[]>();
  return {
    forModule(siteId, moduleId) {
      const records = (collection: string) => {
        const key = JSON.stringify([siteId, moduleId, collection]);
        let list = collections.get(key);
        if (!list) collections.set(key, (list = []));
        return list;
      };
      return {
        async insert(collection, data) {
          const record = { id: randomUUID(), createdAt: now(), data: structuredClone(data) };
          records(collection).push(record);
          return structuredClone(record);
        },
        async list(collection, { limit = 100 } = {}) {
          return structuredClone(records(collection).toReversed().slice(0, limit));
        },
        async count(collection) {
          return records(collection).length;
        },
      };
    },
  };
}
