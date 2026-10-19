import type { VoiceLanguage } from './text.js';

/**
 * The parts of the Web Speech API's SpeechRecognition the studio uses. Browsers expose it as
 * `SpeechRecognition` or `webkitSpeechRecognition` (Chrome, Edge); TypeScript's DOM types do not
 * have it yet.
 */
export interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

type RecognitionConstructor = new () => RecognitionLike;

/** The BCP 47 tag recognition and synthesis use for each language. */
export const speechTags: Readonly<Record<VoiceLanguage, string>> = { bg: 'bg-BG', en: 'en-US' };

function recognitionClass(win: object): RecognitionConstructor | undefined {
  const source = win as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return source.SpeechRecognition ?? source.webkitSpeechRecognition;
}

/** Whether this browser can turn speech into text (Chrome and Edge can; Firefox cannot). */
export function speechRecognitionSupported(win: object = globalThis): boolean {
  return recognitionClass(win) !== undefined;
}

export interface ListenerOptions {
  language: VoiceLanguage;
  /** Keep listening after a phrase (hands-free); otherwise stop after one phrase. */
  continuous: boolean;
  /** Words so far while a phrase is being said, for the transcript. */
  onInterim?(text: string): void;
  /** A finished phrase, with the recognizer's alternatives (most likely first). */
  onPhrase(alternatives: string[]): void;
  /** A problem, e.g. "not-allowed" (no microphone permission) or "network". */
  onError?(code: string): void;
  /** Listening stopped (also after an error). */
  onEnd?(): void;
  win?: object;
}

export interface Listener {
  start(): void;
  /** Stops after the phrase being said; its result still comes. */
  stop(): void;
  /** Stops at once and drops the phrase being said. */
  abort(): void;
}

/** Speech input through the Web Speech API; null when the browser has none. */
export function createListener({
  language,
  continuous,
  onInterim,
  onPhrase,
  onError,
  onEnd,
  win = globalThis,
}: ListenerOptions): Listener | null {
  const Recognition = recognitionClass(win);
  if (!Recognition) return null;
  const recognition = new Recognition();
  recognition.lang = speechTags[language];
  recognition.continuous = continuous;
  recognition.interimResults = true;
  // Up to three guesses: the command parser picks the one that makes a command.
  recognition.maxAlternatives = 3;
  recognition.onresult = (event) => {
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      if (!result) continue;
      const texts = Array.from({ length: result.length }, (_, alternative) =>
        (result[alternative]?.transcript ?? '').trim(),
      ).filter(Boolean);
      if (result.isFinal) {
        if (texts.length) onPhrase(texts);
      } else if (texts[0]) {
        onInterim?.(texts[0]);
      }
    }
  };
  recognition.onerror = (event) => onError?.(event.error);
  recognition.onend = () => onEnd?.();
  return {
    start: () => recognition.start(),
    stop: () => recognition.stop(),
    abort: () => recognition.abort(),
  };
}

/** The parts of speechSynthesis the studio uses. */
export interface SynthesisLike {
  getVoices(): ArrayLike<{ lang: string; name: string; default?: boolean }>;
  speak(utterance: SpeechSynthesisUtterance): void;
  cancel(): void;
}

/** A voice for the language: one for the exact tag (bg-BG), else any of the language (bg). */
export function pickVoice<Voice extends { lang: string; default?: boolean }>(
  voices: ArrayLike<Voice>,
  language: VoiceLanguage,
): Voice | undefined {
  const all = Array.from(voices);
  const tag = speechTags[language].toLowerCase();
  const prefix = `${language}-`;
  return (
    all.find((voice) => voice.lang.toLowerCase().replace('_', '-') === tag) ??
    all.find(
      (voice) =>
        voice.lang.toLowerCase().startsWith(prefix) || voice.lang.toLowerCase() === language,
    )
  );
}

export interface SpeakOptions {
  language: VoiceLanguage;
  synthesis?: SynthesisLike;
  createUtterance?: (text: string) => SpeechSynthesisUtterance;
}

/**
 * Says a text aloud with the system's voice for the language, stopping what was being said.
 * Returns false when there is no speech synthesis or no voice for the language (Bulgarian voices
 * depend on the system), so the caller can rely on the screen reader announcement alone.
 */
export function speak(
  text: string,
  {
    language,
    synthesis = (globalThis as { speechSynthesis?: SynthesisLike }).speechSynthesis,
    createUtterance = (value) => new SpeechSynthesisUtterance(value),
  }: SpeakOptions,
): boolean {
  if (!synthesis) return false;
  const voice = pickVoice(synthesis.getVoices(), language);
  if (!voice) return false;
  synthesis.cancel();
  const utterance = createUtterance(text);
  utterance.lang = speechTags[language];
  utterance.voice = voice as SpeechSynthesisVoice;
  synthesis.speak(utterance);
  return true;
}
