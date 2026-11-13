import { z } from 'zod';

import {
  type KeyValueStorage,
  readStorage,
  safeLocalStorage,
  writeStorage,
} from '../utils/storage';

/**
 * How the studio looks and speaks, chosen by each person (A19). The choices are kept in this
 * browser; a value that is missing or broken counts as off, so an old or damaged entry never
 * breaks the studio.
 */
export const displayPreferencesSchema = z.object({
  /** Bigger text, and buttons, fields and rows of at least 48 × 48 px. */
  largeTargets: z.boolean().catch(false),
  /** Black on white, strong borders, no soft colours. The system's "more contrast" also turns it on. */
  highContrast: z.boolean().catch(false),
  /** Andika, a font made for people learning to read, with more space between letters and lines. */
  readableFont: z.boolean().catch(false),
  /** No animations or transitions. The system's "reduce motion" also turns it on. */
  reducedMotion: z.boolean().catch(false),
  /** Simpler words and more help in the studio's texts. */
  plainLanguage: z.boolean().catch(false),
  /** Light or dark, or as the system says. High contrast wins over dark. */
  theme: z.enum(['system', 'light', 'dark']).catch('light'),
});
export type DisplayPreferences = z.infer<typeof displayPreferencesSchema>;
export type DisplayTheme = DisplayPreferences['theme'];
export const displayThemes = ['light', 'dark', 'system'] as const satisfies readonly DisplayTheme[];
/** The modes that are switched on and off (the theme is a choice of three). */
export type DisplayMode = Exclude<keyof DisplayPreferences, 'theme'>;

/** The modes in the order the settings show them. */
export const displayModes = [
  'largeTargets',
  'highContrast',
  'readableFont',
  'reducedMotion',
  'plainLanguage',
] as const satisfies readonly DisplayMode[];

export const defaultDisplayPreferences: Readonly<DisplayPreferences> = {
  largeTargets: false,
  highContrast: false,
  readableFont: false,
  reducedMotion: false,
  plainLanguage: false,
  theme: 'light',
};

const storageKey = 'ssb.display';

/** The choices saved in an earlier visit, or all modes off. */
export function readDisplayPreferences(
  storage: KeyValueStorage | null = safeLocalStorage(),
): DisplayPreferences {
  const saved = readStorage(storage, storageKey);
  if (!saved) return { ...defaultDisplayPreferences };
  try {
    return displayPreferencesSchema.parse(JSON.parse(saved));
  } catch {
    return { ...defaultDisplayPreferences };
  }
}

export function writeDisplayPreferences(
  preferences: DisplayPreferences,
  storage: KeyValueStorage | null = safeLocalStorage(),
): void {
  writeStorage(storage, storageKey, JSON.stringify(preferences));
}

/**
 * The data attribute on <html> that turns on each visual mode in the CSS
 * (`:root[data-contrast='high']` and so on). Plain language changes texts, not looks.
 */
export const modeAttributes = {
  largeTargets: ['targets', 'large'],
  highContrast: ['contrast', 'high'],
  readableFont: ['font', 'readable'],
  reducedMotion: ['motion', 'reduced'],
} as const satisfies Partial<Record<DisplayMode, readonly [string, string]>>;

/** Sets or removes the data attributes of the visual modes on `root`. */
export function applyDisplayAttributes(
  preferences: DisplayPreferences,
  root: HTMLElement = document.documentElement,
): void {
  for (const [mode, [name, value]] of Object.entries(modeAttributes)) {
    if (preferences[mode as keyof typeof modeAttributes]) root.dataset[name] = value;
    else delete root.dataset[name];
  }
  // Dark only as a resolved choice, and never with high contrast (black on white).
  if (preferences.theme === 'dark' && !preferences.highContrast) root.dataset.theme = 'dark';
  else delete root.dataset.theme;
}
