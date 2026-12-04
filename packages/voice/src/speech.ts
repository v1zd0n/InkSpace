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
  getVoices(): ArrayLike<{ lang: string; name: string; voiceURI?: string; default?: boolean }>;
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

/** Splits `text` after the parts `pattern` finds, keeping each piece trimmed and non-empty. */
const splitAfter = (text: string, pattern: RegExp) =>
  text
    .split(pattern)
    .map((piece) => piece.trim())
    .filter(Boolean);

/** Joins pieces into as few chunks as fit in `maxLength`, in order. */
function pack(pieces: readonly string[], maxLength: number): string[] {
  const chunks: string[] = [];
  for (const piece of pieces) {
    const last = chunks.at(-1);
    if (last !== undefined && last.length + 1 + piece.length <= maxLength) {
      chunks[chunks.length - 1] = `${last} ${piece}`;
    } else {
      chunks.push(piece);
    }
  }
  return chunks;
}

/**
 * A long text in parts to say one after another: whole sentences where they fit, else clauses,
 * else words. Some browsers (Chrome) stop a single utterance after about 15 seconds.
 */
export function speechChunks(text: string, maxLength = 200): string[] {
  const pieces = splitAfter(text.replace(/\s+/g, ' '), /(?<=[.!?…])\s+/u).flatMap((sentence) => {
    if (sentence.length <= maxLength) return [sentence];
    return splitAfter(sentence, /(?<=[,;:–])\s+/u).flatMap((clause) =>
      clause.length <= maxLength ? [clause] : pack(clause.split(' '), maxLength),
    );
  });
  return pack(pieces, maxLength);
}

export interface SpeakOptions {
  language: VoiceLanguage;
  voiceURI?: string;
  synthesis?: SynthesisLike;
  createUtterance?: (text: string) => SpeechSynthesisUtterance;
  /** Called once when the whole text has been said, or saying it stopped or failed. */
  onEnd?: () => void;
  onError?: () => void;
}

const systemSynthesis = () => (globalThis as { speechSynthesis?: SynthesisLike }).speechSynthesis;

/**
 * Says a text aloud with the system's voice for the language, stopping what was being said; a
 * long text goes in parts (`speechChunks`). Returns false when there is no speech synthesis or
 * no voice for the language (Bulgarian voices depend on the system), so the caller can rely on
 * the screen reader announcement alone.
 */
export function speak(
  text: string,
  {
    language,
    voiceURI,
    synthesis = systemSynthesis(),
    createUtterance = (value) => new SpeechSynthesisUtterance(value),
    onEnd,
    onError = onEnd,
  }: SpeakOptions,
): boolean {
  if (!synthesis) return false;
  const voices = synthesis.getVoices();
  const voice =
    (voiceURI && Array.from(voices).find((item) => item.voiceURI === voiceURI)) ||
    pickVoice(voices, language);
  if (!voice) return false;
  synthesis.cancel();
  const chunks = speechChunks(text);
  let ended = false;
  const done = () => {
    if (!ended) {
      ended = true;
      onEnd?.();
    }
  };
  chunks.forEach((chunk, index) => {
    const utterance = createUtterance(chunk);
    utterance.lang = speechTags[language];
    utterance.voice = voice as SpeechSynthesisVoice;
    if (onEnd && index === chunks.length - 1) {
      utterance.onend = done;
    }
    if (onError) {
      utterance.onerror = () => {
        if (ended) return;
        ended = true;
        onError();
      };
    }
    synthesis.speak(utterance);
  });
  if (chunks.length === 0) onEnd?.();
  return true;
}

/** Stops whatever the system's voice is saying. */
export function stopSpeaking(synthesis: SynthesisLike | undefined = systemSynthesis()): void {
  synthesis?.cancel();
}
