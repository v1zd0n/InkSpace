import type { RecognitionLike, RecognitionResultEvent } from '@ssb/voice';
import { vi } from 'vitest';

/** The browser's speech recognition, driven by the test. */
export class FakeRecognition implements RecognitionLike {
  static all: FakeRecognition[] = [];
  lang = '';
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  onresult: ((event: RecognitionResultEvent) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn(() => this.onend?.());
  abort = vi.fn();
  constructor() {
    FakeRecognition.all.push(this);
  }

  /** The recognition started last. */
  static latest(): FakeRecognition {
    const latest = FakeRecognition.all.at(-1);
    if (!latest) throw new Error('No speech recognition was started');
    return latest;
  }

  /** Someone said `texts` (the recognizer's guesses) and the phrase ended. */
  hear(...texts: string[]) {
    this.onresult?.({
      resultIndex: 0,
      results: [
        Object.assign(
          texts.map((transcript) => ({ transcript })),
          { isFinal: true },
        ),
      ],
    });
    if (!this.continuous) this.onend?.();
  }
}

type SpeechWindow = { webkitSpeechRecognition?: unknown };

/** Speech recognition "works" in the test's window until `removeFakeRecognition`. */
export function installFakeRecognition(): void {
  FakeRecognition.all = [];
  (window as unknown as SpeechWindow).webkitSpeechRecognition = FakeRecognition;
}

export function removeFakeRecognition(): void {
  delete (window as unknown as SpeechWindow).webkitSpeechRecognition;
}
