import {
  type ExpectedBlock,
  fixtureExpectations,
  type PrimitiveKind,
  primitiveKinds,
  type Sketch,
  testSetFileSchema,
} from '@ssb/sketch';
import { createStore, get, set, type UseStore } from 'idb-keyval';
import { z } from 'zod';

/**
 * Collecting drawings from people for the sketch test set (A21). A session is one person's
 * drawings: shapes they were asked for, and two pages from a short description. It is kept in
 * this browser (IndexedDB) until it is downloaded as a test set file.
 */

export type CollectTask =
  | { kind: 'shape'; id: string; shape: PrimitiveKind }
  | { kind: 'page'; id: string; page: 'blog' | 'twoColumns'; expected: ExpectedBlock[] };

/** Every shape twice, then the two pages. */
export const collectTasks: readonly CollectTask[] = [
  ...[1, 2].flatMap((round) =>
    primitiveKinds.map((shape): CollectTask => ({ kind: 'shape', id: `${shape}-${round}`, shape })),
  ),
  { kind: 'page', id: 'page-blog', page: 'blog', expected: fixtureExpectations.blog },
  {
    kind: 'page',
    id: 'page-two-columns',
    page: 'twoColumns',
    expected: fixtureExpectations.twoColumns,
  },
];

/** A short anonymous code for a participant, e.g. "p482". Never a name. */
export function newParticipantCode(random: () => number = Math.random): string {
  return `p${String(Math.floor(random() * 900) + 100)}`;
}

export interface Participant {
  code: string;
  /** "Моята ръка понякога трепери" – said by the person, with consent. */
  tremor: boolean;
}

/** One finished drawing of a task. */
export type CollectedDrawing =
  | {
      task: string;
      kind: 'shape';
      shape: PrimitiveKind;
      device: 'mouse' | 'touch' | 'pen';
      strokes: { x: number; y: number }[][];
      recordedAt: string;
    }
  | {
      task: string;
      kind: 'page';
      device: 'mouse' | 'touch' | 'pen';
      sketch: Sketch;
      expected: ExpectedBlock[];
      recordedAt: string;
    };

/** One person's drawings as a file of the test set (packages/sketch/test-set). */
export function sessionFile(
  participant: Participant,
  drawings: readonly CollectedDrawing[],
  date: string,
) {
  const about = (drawing: CollectedDrawing) => ({
    id: `${date}-${participant.code}-${drawing.task}`,
    source: 'person' as const,
    author: participant.code,
    device: drawing.device,
    tremor: participant.tremor,
    recordedAt: drawing.recordedAt,
  });
  return testSetFileSchema.parse({
    version: 1,
    shapes: drawings.flatMap((drawing) =>
      drawing.kind === 'shape'
        ? [{ ...about(drawing), kind: drawing.shape, strokes: drawing.strokes }]
        : [],
    ),
    pages: drawings.flatMap((drawing) =>
      drawing.kind === 'page'
        ? [{ ...about(drawing), sketch: drawing.sketch, expected: drawing.expected }]
        : [],
    ),
  });
}

export type SessionFile = ReturnType<typeof sessionFile>;

/** The sessions collected in this browser, kept until they are downloaded and labelled. */
export interface SessionStorage {
  list(): Promise<SessionFile[]>;
  add(file: SessionFile): Promise<void>;
  clear(): Promise<void>;
}

const sessionsKey = 'sessions';

export function createSessionStorage(
  open: () => UseStore = () => createStore('ssb-lab', 'collected'),
): SessionStorage {
  let store: UseStore | null = null;
  const db = () => (store ??= open());
  const read = async (): Promise<SessionFile[]> => {
    try {
      const parsed = z.array(testSetFileSchema).safeParse(await get(sessionsKey, db()));
      return parsed.success ? parsed.data : [];
    } catch {
      return [];
    }
  };
  return {
    list: read,
    add: async (file) => {
      await set(sessionsKey, [...(await read()), file], db());
    },
    clear: async () => {
      await set(sessionsKey, [], db());
    },
  };
}

export const collectedSessions = createSessionStorage();
