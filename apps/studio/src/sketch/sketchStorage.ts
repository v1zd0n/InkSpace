import { emptySketch, type Sketch, sketchSchema } from '@ssb/sketch';
import { createStore, get, set, type UseStore } from 'idb-keyval';

/**
 * The sketch of each project, kept in the browser (IndexedDB) so it is still there after
 * leaving the page or closing the tab. Best effort: when IndexedDB is blocked, the sketch lives
 * only while the page is open.
 */
export interface SketchStorage {
  load(projectId: string): Promise<Sketch>;
  save(projectId: string, sketch: Sketch): Promise<void>;
}

export function createSketchStorage(
  open: () => UseStore = () => createStore('ssb-sketches', 'sketches'),
): SketchStorage {
  let store: UseStore | null = null;
  const db = () => {
    store ??= open();
    return store;
  };

  return {
    async load(projectId) {
      try {
        // A broken or old copy is ignored rather than crashing the canvas.
        const parsed = sketchSchema.safeParse(await get(projectId, db()));
        return parsed.success ? parsed.data : emptySketch();
      } catch {
        return emptySketch();
      }
    },
    async save(projectId, sketch) {
      try {
        await set(projectId, sketch, db());
      } catch {
        // Blocked or full: the sketch stays in memory.
      }
    },
  };
}

export const sketchStorage = createSketchStorage();
