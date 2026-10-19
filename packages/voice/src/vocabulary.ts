import type { VoiceLanguage } from './text.js';

/** One value a slot can take and the words for it in each language (several words = a phrase). */
export interface VocabularyEntry<Value extends string = string> {
  value: Value;
  words: Readonly<Record<VoiceLanguage, readonly string[]>>;
}

/** The words for block types. The studio may add the names from the block definitions. */
export const blockWords: readonly VocabularyEntry[] = [
  { value: 'heading', words: { bg: ['заглавие', 'надпис'], en: ['heading', 'title', 'headline'] } },
  { value: 'text', words: { bg: ['текст', 'абзац', 'параграф'], en: ['text', 'paragraph'] } },
  {
    value: 'image',
    words: {
      bg: ['снимка', 'картина', 'картинка', 'изображение'],
      en: ['image', 'picture', 'photo'],
    },
  },
  { value: 'button', words: { bg: ['бутон'], en: ['button'] } },
  { value: 'section', words: { bg: ['секция', 'раздел'], en: ['section'] } },
  { value: 'columns', words: { bg: ['колони'], en: ['columns'] } },
  {
    value: 'spacer',
    words: { bg: ['празно място', 'разстояние'], en: ['spacer', 'space', 'gap'] },
  },
  {
    value: 'footer',
    words: { bg: ['долна част', 'колонтитул', 'футър'], en: ['footer'] },
  },
  { value: 'navigation', words: { bg: ['меню', 'навигация'], en: ['menu', 'navigation'] } },
  { value: 'video', words: { bg: ['видео', 'клип'], en: ['video', 'clip'] } },
  {
    value: 'contact-form',
    words: {
      bg: ['форма за контакт', 'контактна форма', 'форма'],
      en: ['contact form', 'form'],
    },
  },
];

/**
 * Colours people say. Named colours are dark or rich shades, so text in them stays readable on a
 * light background; the theme's colours are token references.
 */
export const colourWords: readonly VocabularyEntry[] = [
  { value: '#c62828', words: { bg: ['червен'], en: ['red'] } },
  { value: '#1565c0', words: { bg: ['син'], en: ['blue'] } },
  { value: '#2e7d32', words: { bg: ['зелен'], en: ['green'] } },
  { value: '#8a6100', words: { bg: ['жълт'], en: ['yellow'] } },
  { value: '#c2410c', words: { bg: ['оранжев'], en: ['orange'] } },
  { value: '#6a1b9a', words: { bg: ['лилав', 'виолетов'], en: ['purple', 'violet'] } },
  { value: '#ad1457', words: { bg: ['розов'], en: ['pink'] } },
  { value: '#000000', words: { bg: ['черен', 'черно', 'черна', 'черни'], en: ['black'] } },
  { value: '#ffffff', words: { bg: ['бял', 'бяло', 'бяла', 'бели'], en: ['white'] } },
  { value: '#5f6368', words: { bg: ['сив'], en: ['grey', 'gray'] } },
  { value: '#5d4037', words: { bg: ['кафяв'], en: ['brown'] } },
  {
    value: 'token:primary',
    words: {
      bg: ['основния цвят', 'основен цвят', 'основния'],
      en: ['primary', 'main colour', 'main color'],
    },
  },
  {
    value: 'token:secondary',
    words: {
      bg: ['втория цвят', 'втори цвят'],
      en: ['secondary', 'second colour', 'second color'],
    },
  },
  { value: 'token:accent', words: { bg: ['акцент', 'акцентния цвят'], en: ['accent'] } },
];

export const deviceWords: readonly VocabularyEntry<'desktop' | 'tablet' | 'phone'>[] = [
  { value: 'desktop', words: { bg: ['компютър', 'голям екран'], en: ['desktop', 'computer'] } },
  { value: 'tablet', words: { bg: ['таблет'], en: ['tablet'] } },
  { value: 'phone', words: { bg: ['телефон', 'мобилен'], en: ['phone', 'mobile'] } },
];

export const alignWords: readonly VocabularyEntry<'left' | 'center' | 'right'>[] = [
  { value: 'left', words: { bg: ['вляво', 'наляво', 'ляво'], en: ['left'] } },
  {
    value: 'center',
    words: {
      bg: ['в средата', 'центъра', 'център', 'средата'],
      en: ['center', 'centre', 'middle'],
    },
  },
  { value: 'right', words: { bg: ['вдясно', 'надясно', 'дясно'], en: ['right'] } },
];

/** Every slot a command can have and the vocabulary that fills it. */
export interface Vocabulary {
  block: readonly VocabularyEntry[];
  colour: readonly VocabularyEntry[];
  device: readonly VocabularyEntry<'desktop' | 'tablet' | 'phone'>[];
  align: readonly VocabularyEntry<'left' | 'center' | 'right'>[];
}

export const defaultVocabulary: Vocabulary = {
  block: blockWords,
  colour: colourWords,
  device: deviceWords,
  align: alignWords,
};

export type SlotName = keyof Vocabulary;
