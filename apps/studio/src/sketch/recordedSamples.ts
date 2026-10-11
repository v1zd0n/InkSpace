import {
  createRecognizer,
  defaultTemplates,
  type RecordedSample,
  type Recognizer,
  recordedSamplesSchema,
  samplesToTemplates,
} from '@ssb/sketch';

import {
  type KeyValueStorage,
  readStorage,
  safeLocalStorage,
  writeStorage,
} from '../utils/storage';

/** Where the template recorder keeps the drawings people recorded (this browser only). */
export const samplesKey = 'ssb.sketch.samples';

export function readSamples(
  storage: KeyValueStorage | null = safeLocalStorage(),
): RecordedSample[] {
  const text = readStorage(storage, samplesKey);
  if (!text) return [];
  try {
    const parsed = recordedSamplesSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function writeSamples(
  samples: readonly RecordedSample[],
  storage: KeyValueStorage | null = safeLocalStorage(),
): void {
  writeStorage(storage, samplesKey, JSON.stringify(samples));
}

/** The recognizer with the program's templates plus the drawings recorded in this browser. */
export function recognizerWithSamples(storage?: KeyValueStorage | null): Recognizer {
  return createRecognizer([...defaultTemplates(), ...samplesToTemplates(readSamples(storage))]);
}
