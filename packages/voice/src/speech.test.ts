import { describe, expect, it, vi } from 'vitest';

import {
  createListener,
  pickVoice,
  type RecognitionLike,
  type RecognitionResultEvent,
  speak,
  speechRecognitionSupported,
} from './speech.js';

/** A stand-in for the browser's SpeechRecognition that tests can drive. */
class FakeRecognition implements RecognitionLike {
  static last: FakeRecognition | null = null;
  lang = '';
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  onresult: ((event: RecognitionResultEvent) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    FakeRecognition.last = this;
  }
}

const result = (isFinal: boolean, ...texts: string[]) =>
  Object.assign(
    texts.map((transcript) => ({ transcript })),
    { isFinal },
  );

describe('createListener', () => {
  it('is null where the browser cannot recognize speech', () => {
    expect(speechRecognitionSupported({})).toBe(false);
    expect(
      createListener({ language: 'bg', continuous: false, onPhrase: () => undefined, win: {} }),
    ).toBeNull();
  });

  it('listens in Bulgarian and reports words so far and finished phrases', () => {
    const onInterim = vi.fn();
    const onPhrase = vi.fn();
    const onEnd = vi.fn();
    const onError = vi.fn();
    const win = { webkitSpeechRecognition: FakeRecognition };
    expect(speechRecognitionSupported(win)).toBe(true);
    const listener = createListener({
      language: 'bg',
      continuous: true,
      onInterim,
      onPhrase,
      onEnd,
      onError,
      win,
    })!;
    const recognition = FakeRecognition.last!;
    expect(recognition).toMatchObject({
      lang: 'bg-BG',
      continuous: true,
      interimResults: true,
      maxAlternatives: 3,
    });

    listener.start();
    expect(recognition.start).toHaveBeenCalled();
    recognition.onresult?.({ resultIndex: 0, results: [result(false, 'добави')] });
    expect(onInterim).toHaveBeenCalledWith('добави');
    recognition.onresult?.({
      resultIndex: 0,
      results: [result(true, ' добави заглавие ', 'да бави заглавие')],
    });
    expect(onPhrase).toHaveBeenCalledWith(['добави заглавие', 'да бави заглавие']);
    recognition.onerror?.({ error: 'not-allowed' });
    expect(onError).toHaveBeenCalledWith('not-allowed');
    recognition.onend?.();
    expect(onEnd).toHaveBeenCalled();
    listener.stop();
    listener.abort();
    expect(recognition.stop).toHaveBeenCalled();
    expect(recognition.abort).toHaveBeenCalled();
  });
});

describe('speak', () => {
  const voices = [
    { lang: 'en-US', name: 'English' },
    { lang: 'bg_BG', name: 'Български' },
  ];

  it('picks a voice for the language, also with an underscore tag', () => {
    expect(pickVoice(voices, 'bg')?.name).toBe('Български');
    expect(pickVoice([{ lang: 'bg', name: 'Кратък' }], 'bg')?.name).toBe('Кратък');
    expect(pickVoice([{ lang: 'de-DE', name: 'Deutsch' }], 'bg')).toBeUndefined();
  });

  it('says the text with that voice, stopping what was being said', () => {
    const synthesis = { getVoices: () => voices, speak: vi.fn(), cancel: vi.fn() };
    const createUtterance = (text: string) => ({ text }) as unknown as SpeechSynthesisUtterance;
    expect(speak('Добавено заглавие.', { language: 'bg', synthesis, createUtterance })).toBe(true);
    expect(synthesis.cancel).toHaveBeenCalled();
    expect(synthesis.speak).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Добавено заглавие.', lang: 'bg-BG' }),
    );
  });

  it('says it could not speak without synthesis or a voice for the language', () => {
    expect(speak('Здравей', { language: 'bg', synthesis: undefined })).toBe(false);
    const synthesis = {
      getVoices: () => [{ lang: 'en-US', name: 'English' }],
      speak: vi.fn(),
      cancel: vi.fn(),
    };
    expect(speak('Здравей', { language: 'bg', synthesis })).toBe(false);
    expect(synthesis.speak).not.toHaveBeenCalled();
  });
});
