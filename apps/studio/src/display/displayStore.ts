import { create } from 'zustand';

import { setPlainLanguage } from '../i18n';
import {
  applyDisplayAttributes,
  defaultDisplayPreferences,
  type DisplayPreferences,
  readDisplayPreferences,
  writeDisplayPreferences,
} from './preferences';

/** What the operating system asks for, in the media queries the modes follow. */
export const systemQueries = {
  highContrast: '(prefers-contrast: more)',
  reducedMotion: '(prefers-reduced-motion: reduce)',
  dark: '(prefers-color-scheme: dark)',
} as const;

export type SystemPreferences = Record<keyof typeof systemQueries, boolean>;

/** The system's wishes now; none where the browser cannot tell (tests, very old browsers). */
export function readSystemPreferences(win: Window = window): SystemPreferences {
  const matches = (query: string) =>
    typeof win.matchMedia === 'function' && win.matchMedia(query).matches;
  return {
    highContrast: matches(systemQueries.highContrast),
    reducedMotion: matches(systemQueries.reducedMotion),
    dark: matches(systemQueries.dark),
  };
}

/**
 * The modes in effect: what people chose, plus high contrast and less motion whenever the system
 * asks for them, so the CSS needs only the data attributes.
 */
export function effectivePreferences(
  chosen: DisplayPreferences,
  system: SystemPreferences,
): DisplayPreferences {
  return {
    ...chosen,
    highContrast: chosen.highContrast || system.highContrast,
    reducedMotion: chosen.reducedMotion || system.reducedMotion,
    // "As the system": light or dark as the system is now.
    theme: chosen.theme === 'system' ? (system.dark ? 'dark' : 'light') : chosen.theme,
  };
}

/** Shows the modes: the visual ones as attributes on <html>, plain language in every text. */
export function applyDisplayPreferences(
  chosen: DisplayPreferences,
  system: SystemPreferences = readSystemPreferences(),
  root: HTMLElement = document.documentElement,
): void {
  applyDisplayAttributes(effectivePreferences(chosen, system), root);
  setPlainLanguage(chosen.plainLanguage);
}

interface DisplayState {
  /** What people chose (not what the system adds). */
  preferences: DisplayPreferences;
  /** Changes some modes, applies them at once and remembers them in this browser. */
  change(update: Partial<DisplayPreferences>): void;
  /** All modes back off. */
  reset(): void;
  /** Applies the choices of an earlier visit; call once before the first render. */
  restore(): void;
}

export const useDisplayStore = create<DisplayState>()((set, get) => ({
  preferences: { ...defaultDisplayPreferences },
  change: (update) => {
    const preferences = { ...get().preferences, ...update };
    writeDisplayPreferences(preferences);
    applyDisplayPreferences(preferences);
    set({ preferences });
  },
  reset: () => get().change(defaultDisplayPreferences),
  restore: () => {
    const preferences = readDisplayPreferences();
    applyDisplayPreferences(preferences);
    set({ preferences });
  },
}));

/**
 * Keeps the modes in step with the system: when someone turns on "more contrast" or "reduce
 * motion" while the studio is open, it follows at once. Returns the function that stops it.
 */
export function followSystemPreferences(win: Window = window): () => void {
  if (typeof win.matchMedia !== 'function') return () => undefined;
  const onChange = () => applyDisplayPreferences(useDisplayStore.getState().preferences);
  const lists = Object.values(systemQueries).map((query) => win.matchMedia(query));
  for (const list of lists) list.addEventListener('change', onChange);
  return () => {
    for (const list of lists) list.removeEventListener('change', onChange);
  };
}
