import { afterEach, describe, expect, it, vi } from 'vitest';

import { readChoices, useDescribeStore } from './describeStore';
import { readAloud, stopReading, useReadAloud } from './readAloud';

class FakeUtterance {
  lang = '';
  voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly text: string) {}
}

function installVoice(voices: { lang: string; name: string }[]) {
  const synthesis = {
    getVoices: () => voices,
    speak: vi.fn<(utterance: FakeUtterance) => void>(),
    cancel: vi.fn(),
  };
  Object.assign(window, { speechSynthesis: synthesis, SpeechSynthesisUtterance: FakeUtterance });
  return synthesis;
}

afterEach(() => {
  const win = window as unknown as Record<string, unknown>;
  delete win.speechSynthesis;
  delete win.SpeechSynthesisUtterance;
});

describe('readAloud', () => {
  it('reads with the voice of the language and says when it is done', () => {
    const synthesis = installVoice([{ lang: 'bg-BG', name: 'Български' }]);
    expect(readAloud('Страницата е празна.', 'bg')).toBe(true);
    expect(useReadAloud.getState()).toEqual({ speaking: true, noVoice: false });
    synthesis.speak.mock.calls.at(-1)![0].onend?.();
    expect(useReadAloud.getState().speaking).toBe(false);
  });

  it('lets only the newest reading say that reading ended', () => {
    const synthesis = installVoice([{ lang: 'bg-BG', name: 'Български' }]);
    readAloud('Първо.', 'bg');
    const first = synthesis.speak.mock.calls.at(-1)![0];
    readAloud('Второ.', 'bg');
    // Starting the second reading stopped the first; its end must not stop the button.
    first.onerror?.();
    expect(useReadAloud.getState().speaking).toBe(true);

    stopReading();
    expect(synthesis.cancel).toHaveBeenCalled();
    expect(useReadAloud.getState().speaking).toBe(false);
  });

  it('says there is no voice, and stopping without reading does nothing', () => {
    const synthesis = installVoice([{ lang: 'en-US', name: 'English' }]);
    expect(readAloud('Здравейте.', 'bg')).toBe(false);
    expect(useReadAloud.getState()).toEqual({ speaking: false, noVoice: true });
    synthesis.cancel.mockClear();
    stopReading();
    expect(synthesis.cancel).not.toHaveBeenCalled();
  });
});

describe('the choices of the description', () => {
  it('are kept in this browser and fall back to the defaults when broken', () => {
    expect(readChoices()).toEqual({ level: 'summary', natural: false, readOnOpen: false });
    useDescribeStore.getState().choose({ level: 'detailed', readOnOpen: true });
    expect(readChoices()).toEqual({ level: 'detailed', natural: false, readOnOpen: true });
    window.localStorage.setItem('ssb.describe', '{"level":"everything","natural":"yes"}');
    expect(readChoices()).toEqual({ level: 'summary', natural: false, readOnOpen: false });
    window.localStorage.setItem('ssb.describe', 'not json');
    expect(readChoices()).toEqual({ level: 'summary', natural: false, readOnOpen: false });
  });
});
