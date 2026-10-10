import { describe, expect, it } from 'vitest';

import { readRecentColours, recentColourLimit, rememberColour } from './recentColours';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe('recent colours', () => {
  it('starts empty and remembers colours newest first, each once', () => {
    const storage = memoryStorage();
    expect(readRecentColours(storage)).toEqual([]);
    rememberColour('#112233', storage);
    rememberColour('#445566', storage);
    expect(rememberColour('#112233', storage)).toEqual(['#112233', '#445566']);
    expect(readRecentColours(storage)).toEqual(['#112233', '#445566']);
  });

  it('stores colours as lower-case #rrggbb and ignores anything else', () => {
    const storage = memoryStorage();
    rememberColour('#ABC', storage);
    rememberColour('red', storage);
    expect(readRecentColours(storage)).toEqual(['#aabbcc']);
  });

  it(`keeps only the last ${recentColourLimit}`, () => {
    const storage = memoryStorage();
    for (let index = 0; index < 12; index += 1) {
      rememberColour(`#0000${index.toString(16).padStart(2, '0')}`, storage);
    }
    const recent = readRecentColours(storage);
    expect(recent).toHaveLength(recentColourLimit);
    expect(recent[0]).toBe('#00000b');
  });

  it('survives broken saved data and blocked storage', () => {
    expect(readRecentColours(memoryStorage({ 'ssb.recentColours': '{nope' }))).toEqual([]);
    expect(readRecentColours(memoryStorage({ 'ssb.recentColours': '{"a":1}' }))).toEqual([]);
    expect(
      readRecentColours(memoryStorage({ 'ssb.recentColours': '["#123456", 5, "x"]' })),
    ).toEqual(['#123456']);
    expect(readRecentColours(null)).toEqual([]);
    // Without storage the colour is still in the returned list, just not saved.
    expect(rememberColour('#123456', null)).toEqual(['#123456']);
    expect(readRecentColours(null)).toEqual([]);
  });
});
