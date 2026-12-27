import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import {
  type KeyValueStorage,
  readStorage,
  safeLocalStorage,
  writeStorage,
} from '../utils/storage';
import bg from './locales/bg.json';
import bgPlain from './locales/plain/bg.json';
import { workspaceBg, workspaceEn } from '../workspace/texts';

export const languages = ['bg', 'en'] as const;
export type Language = (typeof languages)[number];

/** Bulgarian is the default language of the studio; English is the second one. */
export const defaultLanguage: Language = 'bg';

const storageKey = 'ssb.language';

interface Texts {
  /** The usual texts. */
  translation: object;
  /**
   * Plain language (A19): simpler words for some of the usual keys (jargon, long help). A key
   * that has no plain text keeps the usual one, so the plain texts never need to be complete.
   */
  plain: object;
}

/**
 * The texts of each language that has been loaded. Bulgarian is part of the first script; the
 * English texts (a few hundred kilobytes) load only when someone switches to English.
 */
const loaded: Partial<Record<Language, Texts>> = { bg: { translation: bg, plain: bgPlain } };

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
  // A copy: plain language writes into the store, and the originals must stay to switch back.
  resources: { bg: { translation: structuredClone(bg), workspace: workspaceBg } },
  lng: defaultLanguage,
  fallbackLng: defaultLanguage,
  supportedLngs: languages,
  // React escapes text itself.
  interpolation: { escapeValue: false },
  initAsync: false,
});

let plainLanguage = false;

/** Puts a language's texts into the store: the usual ones, with the plain ones over them if on. */
function fillStore(language: Language, texts: Texts): void {
  // A copy, like at the start: the originals must stay to switch plain language off.
  i18n.addResourceBundle(language, 'translation', structuredClone(texts.translation), true, true);
  if (plainLanguage) i18n.addResourceBundle(language, 'translation', texts.plain, true, true);
}

/** Loads a language's texts once, before the studio switches to it. */
export async function loadLanguage(language: Language): Promise<void> {
  if (loaded[language]) return;
  const [translation, plain] = await Promise.all([
    import('./locales/en.json'),
    import('./locales/plain/en.json'),
  ]);
  const texts = { translation: translation.default, plain: plain.default };
  loaded[language] = texts;
  i18n.addResourceBundle(language, 'workspace', workspaceEn, true, true);
  fillStore(language, texts);
}

/** Switches the studio language and remembers the choice. */
export async function setLanguage(
  language: Language,
  storage: KeyValueStorage | null = safeLocalStorage(),
): Promise<void> {
  writeStorage(storage, storageKey, language);
  await loadLanguage(language);
  await i18n.changeLanguage(language);
}

/** Restores the language saved in an earlier visit. */
export async function restoreLanguage(
  storage: KeyValueStorage | null = safeLocalStorage(),
): Promise<void> {
  const language = readSavedLanguage(storage);
  await loadLanguage(language);
  await i18n.changeLanguage(language);
}

/** Whether the studio speaks plain language now. */
export function isPlainLanguage(): boolean {
  return plainLanguage;
}

/**
 * Turns plain language on or off; every text on screen changes at once. The plain texts are laid
 * over the usual ones in the same namespace (and the usual ones put back to switch off), so every
 * `t()` and every translation cache simply sees new texts.
 */
export function setPlainLanguage(on: boolean): void {
  if (plainLanguage === on) return;
  plainLanguage = on;
  for (const language of languages) {
    const texts = loaded[language];
    if (texts) fillStore(language, texts);
  }
  // Components take new texts when the language changes; the same signal updates them now.
  void i18n.changeLanguage(i18n.language);
}
