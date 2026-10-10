import { parseHex, toHex } from '@ssb/a11y';

import {
  type KeyValueStorage,
  readStorage,
  safeLocalStorage,
  writeStorage,
} from '../../utils/storage';

const storageKey = 'ssb.recentColours';

/** How many recent colours the picker offers. */
export const recentColourLimit = 8;

/** Colours picked lately, newest first, as #rrggbb. Broken saved data gives an empty list. */
export function readRecentColours(storage: KeyValueStorage | null = safeLocalStorage()): string[] {
  try {
    const saved: unknown = JSON.parse(readStorage(storage, storageKey) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((value): value is string => typeof value === 'string' && parseHex(value) !== null)
      .map((value) => toHex(parseHex(value)!))
      .slice(0, recentColourLimit);
  } catch {
    return [];
  }
}

/** Puts a colour first in the recent colours (once) and returns the new list. */
export function rememberColour(
  colour: string,
  storage: KeyValueStorage | null = safeLocalStorage(),
): string[] {
  const rgb = parseHex(colour);
  const current = readRecentColours(storage);
  if (!rgb) return current;
  const hex = toHex(rgb);
  const next = [hex, ...current.filter((value) => value !== hex)].slice(0, recentColourLimit);
  writeStorage(storage, storageKey, JSON.stringify(next));
  return next;
}
