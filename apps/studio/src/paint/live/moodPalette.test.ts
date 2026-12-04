import { moodColors } from '@ssb/paint';
import { beforeEach, describe, expect, it } from 'vitest';

import { loadMoodPalette, readMoodPalette, saveMoodPalette } from './moodPalette';

beforeEach(() => window.localStorage.clear());

describe('the colours of the moods', () => {
  it('are the usual ones until people choose their own; broken values stay usual', () => {
    expect(readMoodPalette(null)).toEqual(moodColors);
    expect(readMoodPalette('not json')).toEqual(moodColors);
    expect(readMoodPalette('{"happy":"#FF00AA","sad":"blue","angry":12}')).toEqual({
      ...moodColors,
      happy: '#ff00aa',
    });
  });

  it('are kept in this browser, only the ones that differ', () => {
    saveMoodPalette({ ...moodColors, sad: '#123456' });
    expect(window.localStorage.getItem('ssb.paint.moodColours')).toBe('{"sad":"#123456"}');
    expect(loadMoodPalette()).toEqual({ ...moodColors, sad: '#123456' });
    saveMoodPalette(moodColors);
    expect(loadMoodPalette()).toEqual(moodColors);
  });
});
