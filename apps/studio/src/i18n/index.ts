import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import {
  type KeyValueStorage,
  readStorage,
  safeLocalStorage,
  writeStorage,
} from '../utils/storage';
import bg from './locales/bg.json';
import en from './locales/en.json';

export const languages = ['bg', 'en'] as const;
export type Language = (typeof languages)[number];

/** Bulgarian is the default language of the studio; English is the second one. */
export const defaultLanguage: Language = 'bg';

const storageKey = 'ssb.language';

export const resources = {
  bg: { translation: bg },
  en: { translation: en },
} as const;

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (languages as readonly string[]).includes(value);
}

/** The language the user picked last time, or Bulgarian. */
export function readSavedLanguage(storage: KeyValueStorage | null = safeLocalStorage()): Language {
  const saved = readStorage(storage, storageKey);
  return isLanguage(saved) ? saved : defaultLanguage;
}

export const i18n = i18next.createInstance();

// Screen readers pick the pronunciation from the lang attribute, so it follows the UI language.
i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
});

void i18n.use(initReactI18next).init({
  resources,
  lng: defaultLanguage,
  fallbackLng: defaultLanguage,
  supportedLngs: languages,
  // React escapes text itself.
  interpolation: { escapeValue: false },
  initAsync: false,
});

/** Switches the studio language and remembers the choice. */
export async function setLanguage(
  language: Language,
  storage: KeyValueStorage | null = safeLocalStorage(),
): Promise<void> {
  writeStorage(storage, storageKey, language);
  await i18n.changeLanguage(language);
}

/** Restores the language saved in an earlier visit. */
export async function restoreLanguage(
  storage: KeyValueStorage | null = safeLocalStorage(),
): Promise<void> {
  await i18n.changeLanguage(readSavedLanguage(storage));
}
