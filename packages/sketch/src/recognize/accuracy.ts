import { z } from 'zod';

import type { Point } from '../geometry.js';
import type { Recognizer } from './classify.js';
import { makeTemplate, type PrimitiveKind, primitiveKinds, type Template } from './templates.js';

/** A drawing recorded by a person with the shape it is meant to be. */
export interface RecordedSample {
  kind: PrimitiveKind;
  strokes: Point[][];
}

const pointSchema = z.object({ x: z.number().finite(), y: z.number().finite() });

/** Recorded samples as stored in the browser or downloaded as JSON. */
export const recordedSamplesSchema = z.array(
  z.object({
    kind: z.enum(primitiveKinds),
    strokes: z.array(z.array(pointSchema).min(1).max(5_000)).min(1).max(20),
  }),
);

/** Recorded samples as extra templates for the recognizer. */
export function samplesToTemplates(samples: readonly RecordedSample[]): Template[] {
  return samples.map((sample) => makeTemplate(sample.kind, sample.strokes));
}

export interface Accuracy {
  right: number;
  total: number;
  /** Per kind: how many of its samples were recognized right. */
  byKind: Partial<Record<PrimitiveKind, { right: number; total: number }>>;
  /** What each wrong one was taken for, e.g. "rectangle → circle": 2. */
  mistakes: Record<string, number>;
}

/** How many samples the recognizer gets right: the baseline accuracy of the plan (A12). */
export function measureAccuracy(
  samples: readonly RecordedSample[],
  recognizer: Recognizer,
): Accuracy {
  const result: Accuracy = { right: 0, total: 0, byKind: {}, mistakes: {} };
  for (const sample of samples) {
    const found = recognizer.recognizeStrokes(sample.strokes).kind;
    const kind = (result.byKind[sample.kind] ??= { right: 0, total: 0 });
    result.total += 1;
    kind.total += 1;
    if (found === sample.kind) {
      result.right += 1;
      kind.right += 1;
    } else {
      const key = `${sample.kind} → ${found}`;
      result.mistakes[key] = (result.mistakes[key] ?? 0) + 1;
    }
  }
  return result;
}
