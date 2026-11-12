import { describe, expect, it, vi } from 'vitest';

import {
  createListener,
  pickVoice,
  type RecognitionLike,
  type RecognitionResultEvent,
  speak,
  speechChunks,
  speechRecognitionSupported,
  stopSpeaking,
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
  it('uses the saved voice URI and falls back when that voice disappears', () => {
    const preferred = { lang: 'bg-BG', name: 'Втори глас', voiceURI: 'second' };
    const synthesis = { getVoices: () => [...voices, preferred], speak: vi.fn(), cancel: vi.fn() };
    const createUtterance = (text: string) => ({ text }) as SpeechSynthesisUtterance;
    speak('Здравей', { language: 'bg', voiceURI: 'second', synthesis, createUtterance });
    expect(synthesis.speak.mock.calls[0]![0].voice).toBe(preferred);
    speak('Здравей', { language: 'bg', voiceURI: 'gone', synthesis, createUtterance });
    expect(synthesis.speak.mock.calls[1]![0].voice?.name).toBe('Български');
  });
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

  it('says a long text in parts and tells when the last part ends or is stopped', () => {
    const synthesis = { getVoices: () => voices, speak: vi.fn(), cancel: vi.fn() };
    const createUtterance = (text: string) => ({ text }) as unknown as SpeechSynthesisUtterance;
    const onEnd = vi.fn();
    const long = `${'Първо изречение с няколко думи. '.repeat(8)}Последно.`;
    expect(speak(long, { language: 'bg', synthesis, createUtterance, onEnd })).toBe(true);
    const said = synthesis.speak.mock.calls.map(
      ([utterance]) => utterance as SpeechSynthesisUtterance,
    );
    expect(said.length).toBeGreaterThan(1);
    expect(said.map((utterance) => utterance.text).join(' ')).toBe(long.trim());
    expect(said[0]!.onend).toBeUndefined();
    said.at(-1)!.onerror!({} as SpeechSynthesisErrorEvent);
    expect(onEnd).toHaveBeenCalledTimes(1);

    stopSpeaking(synthesis);
    expect(synthesis.cancel).toHaveBeenCalledTimes(2);
    expect(() => stopSpeaking(undefined)).not.toThrow();
  });
});

describe('speechChunks', () => {
  it('keeps whole sentences together while they fit', () => {
    expect(speechChunks('Едно. Две!  Три?', 12)).toEqual(['Едно. Две!', 'Три?']);
    expect(speechChunks('Кратко.')).toEqual(['Кратко.']);
    expect(speechChunks('   ')).toEqual([]);
  });

  it('splits a long sentence at commas, then between words', () => {
    expect(speechChunks('първо това, после онова, накрая всичко', 16)).toEqual([
      'първо това,',
      'после онова,',
      'накрая всичко',
    ]);
    expect(speechChunks('много дълга дума без никакви запетаи', 12)).toEqual([
      'много дълга',
      'дума без',
      'никакви',
      'запетаи',
    ]);
  });
});
