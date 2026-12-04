import { type Mood, moodColors } from '@ssb/paint';

import { readStorage, safeLocalStorage, writeStorage } from '../../utils/storage';

/** The colour of each mood the camera tells apart (a calm face keeps the colour). */
export type MoodPalette = Readonly<Record<Exclude<Mood, 'neutral'>, string>>;

/** The moods with a colour, in the order they are listed. */
export const paletteMoods = Object.keys(moodColors) as (keyof MoodPalette)[];

const storageKey = 'ssb.paint.moodColours';
const isHex = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

/** The colours kept in this browser over the usual ones; broken values give the usual colour. */
export function readMoodPalette(text: string | null): MoodPalette {
  let kept: Record<string, unknown> = {};
  try {
    const parsed: unknown = text ? JSON.parse(text) : {};
    if (parsed && typeof parsed === 'object') kept = parsed as Record<string, unknown>;
  } catch {
    // Not JSON: the usual colours.
  }
  return Object.fromEntries(
    paletteMoods.map((mood) => {
      const colour = kept[mood];
      return [mood, isHex(colour) ? colour.toLowerCase() : moodColors[mood]];
    }),
  ) as MoodPalette;
}

/** The colours of the moods as this browser keeps them. */
export const loadMoodPalette = () => readMoodPalette(readStorage(safeLocalStorage(), storageKey));

/** Keeps the colours of the moods in this browser (only the ones that differ from the usual). */
export function saveMoodPalette(palette: MoodPalette): void {
  const own = Object.fromEntries(
    paletteMoods.filter((mood) => palette[mood] !== moodColors[mood]).map((m) => [m, palette[m]]),
  );
  writeStorage(safeLocalStorage(), storageKey, Object.keys(own).length ? JSON.stringify(own) : '');
}
