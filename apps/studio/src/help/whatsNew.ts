import { readStorage, safeLocalStorage, writeStorage } from '../utils/storage';

/**
 * What is new in the studio: a version and its points, whose texts are under
 * `help.whatsNew.items.<id>`. A new version (a new date) shows the card again, once.
 */
export const whatsNew = {
  version: '2026-11-16',
  items: [
    'siteStarters',
    'drawings',
    'projectsOrder',
    'siteCheck',
    'templates',
    'download',
    'help',
  ],
} as const;

export type WhatsNewItem = (typeof whatsNew.items)[number];

const seenKey = 'ssb.whatsNew';

/** Whether the card about this version is still to be shown. */
export function whatsNewUnseen(storage: Storage | null = safeLocalStorage()): boolean {
  return readStorage(storage, seenKey) !== whatsNew.version;
}

/** The card was read: it stays away until the next version. */
export function markWhatsNewSeen(storage: Storage | null = safeLocalStorage()): void {
  writeStorage(storage, seenKey, whatsNew.version);
}
