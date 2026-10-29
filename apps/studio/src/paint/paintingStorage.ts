import type { Drawing, PaintAction } from '@ssb/paint';
import { createStore, del, get, set, type UseStore } from 'idb-keyval';
import { z } from 'zod';

import { readDrawings } from './drawings/drawingSchema';

/** A painting of a project, kept in the browser. */
export interface Painting {
  id: string;
  name: string;
  width: number;
  height: number;
  /** `#rrggbb` or `transparent`. */
  background: string;
  /** The painted layer as PNG (without the background); null while it is empty. */
  image: Blob | null;
  actions: PaintAction[];
  /** The drawings over it, which stay movable (kept as strokes, not in the picture). */
  drawings?: Drawing[];
  updatedAt: number;
  /** Where the painting went on the site the last time it was placed there. */
  placed?: { url: string; blockId?: string };
}

/** What is kept of every painting in the list (without its picture, so the list is light). */
export type PaintingEntry = Omit<Painting, 'image' | 'actions' | 'drawings'>;

const entrySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  background: z.string(),
  updatedAt: z.number(),
  placed: z.object({ url: z.string(), blockId: z.string().optional() }).optional(),
});

const actionSchema = z.object({ tool: z.string() }).loose();

/** What the list keeps of a painting: everything but its picture and its actions. */
export function entryOf(painting: Painting): PaintingEntry {
  const { id, name, width, height, background, updatedAt, placed } = painting;
  const entry: PaintingEntry = { id, name, width, height, background, updatedAt };
  if (placed) entry.placed = placed;
  return entry;
}

/**
 * The paintings of each project in IndexedDB: a list per project and every painting on its own.
 * Best effort: when IndexedDB is blocked, paintings live only while the page is open.
 */
export interface PaintingStorage {
  list(projectId: string): Promise<PaintingEntry[]>;
  load(projectId: string, id: string): Promise<Painting | null>;
  save(projectId: string, painting: Painting): Promise<void>;
  remove(projectId: string, id: string): Promise<void>;
}

export function createPaintingStorage(
  open: () => UseStore = () => createStore('ssb-paintings', 'paintings'),
): PaintingStorage {
  let store: UseStore | null = null;
  const db = () => {
    store ??= open();
    return store;
  };
  const listKey = (projectId: string) => `${projectId}:list`;
  const itemKey = (projectId: string, id: string) => `${projectId}:${id}`;

  const readList = async (projectId: string): Promise<PaintingEntry[]> => {
    try {
      const parsed = z.array(entrySchema).safeParse(await get(listKey(projectId), db()));
      return parsed.success ? parsed.data : [];
    } catch {
      return [];
    }
  };

  return {
    async list(projectId) {
      return (await readList(projectId)).sort((a, b) => b.updatedAt - a.updatedAt);
    },
    async load(projectId, id) {
      try {
        const value: unknown = await get(itemKey(projectId, id), db());
        const entry = entrySchema.safeParse(value);
        if (!entry.success || typeof value !== 'object' || value === null) return null;
        const { image, actions, drawings } = value as {
          image?: unknown;
          actions?: unknown;
          drawings?: unknown;
        };
        const parsedActions = z.array(actionSchema).safeParse(actions);
        return {
          ...entry.data,
          image: image instanceof Blob ? image : null,
          actions: parsedActions.success ? (parsedActions.data as PaintAction[]) : [],
          drawings: readDrawings(drawings),
        };
      } catch {
        return null;
      }
    },
    async save(projectId, painting) {
      try {
        const entry = entryOf(painting);
        const list = (await readList(projectId)).filter((item) => item.id !== painting.id);
        await set(itemKey(projectId, painting.id), painting, db());
        await set(listKey(projectId), [entry, ...list], db());
      } catch {
        // Blocked or full: the painting stays in memory.
      }
    },
    async remove(projectId, id) {
      try {
        const list = (await readList(projectId)).filter((item) => item.id !== id);
        await del(itemKey(projectId, id), db());
        await set(listKey(projectId), list, db());
      } catch {
        // Nothing to remove.
      }
    },
  };
}

export const paintingStorage = createPaintingStorage();

/** A short id for a new painting. */
export function newPaintingId(): string {
  return `art${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
