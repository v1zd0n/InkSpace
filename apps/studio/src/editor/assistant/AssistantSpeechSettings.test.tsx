import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useVoiceStore } from '../voice/voiceStore';
import { AssistantSpeechSettings } from './AssistantSpeechSettings';
import { readAssistantReply, stopAssistantSpeech, useAssistantSpeech } from './assistantSpeech';
import type { AssistantMessage } from './proposal';

const installSpeech = () => {
  const events = new EventTarget();
  const voices = [
    { voiceURI: 'bg-one', name: 'Български', lang: 'bg-BG' },
    { voiceURI: 'bg-two', name: 'Втори', lang: 'bg-BG' },
  ] as SpeechSynthesisVoice[];
  const synthesis = {
    getVoices: vi.fn(() => voices),
    speak: vi.fn<(utterance: SpeechSynthesisUtterance) => void>(),
    cancel: vi.fn(),
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  };
  vi.stubGlobal('speechSynthesis', synthesis);
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(public text: string) {}
    },
  );
  return { synthesis, voices, events };
};

afterEach(() => {
  stopAssistantSpeech();
  vi.unstubAllGlobals();
});

describe('the snail voice settings', () => {
  it('ignores a cancelled answer ending after a newer one has started', () => {
    const { synthesis } = installSpeech();
    act(() => readAssistantReply('Първи отговор', 'bg'));
    const old = synthesis.speak.mock.calls[0]![0];
    act(() => readAssistantReply('Втори отговор', 'bg'));
    act(() => old.onend?.(new Event('end') as SpeechSynthesisEvent));
    expect(useVoiceStore.getState().speaking).toBe(true);
    act(() => synthesis.speak.mock.calls[1]![0].onend?.(new Event('end') as SpeechSynthesisEvent));
    expect(useVoiceStore.getState().speaking).toBe(false);
  });
  it('remembers the voice choice, previews it and stops talking when disabled', async () => {
    const { synthesis, voices } = installSpeech();
    const user = userEvent.setup();
    render(<AssistantSpeechSettings />);
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Глас за отговорите' }),
      'bg-two',
    );
    expect(localStorage.getItem('ssb.voice.voiceURI')).toBe('bg-two');
    await user.click(screen.getByRole('button', { name: 'Пробвай гласа' }));
    expect(synthesis.speak.mock.calls[0]![0].voice).toBe(voices[1]);
    expect(useVoiceStore.getState().speaking).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: 'Гласови отговори на охлюва' }));
    expect(useVoiceStore.getState().speaking).toBe(false);
    expect(localStorage.getItem('ssb.voice.speakBack')).toBe('false');
  });

  it('updates when the browser loads its voice list and explains missing voices', () => {
    const { synthesis, voices, events } = installSpeech();
    synthesis.getVoices.mockReturnValue([]);
    render(<AssistantSpeechSettings />);
    expect(screen.getByText(/Браузърът още не предоставя гласове/)).toBeInTheDocument();
    act(() => {
      synthesis.getVoices.mockReturnValue(voices);
      events.dispatchEvent(new Event('voiceschanged'));
    });
    expect(screen.getByRole('option', { name: 'Втори (bg-BG)' })).toBeInTheDocument();
  });

  it('reads only a newly finished answer and reports missing language support without losing text', async () => {
    const { synthesis } = installSpeech();
    const message: AssistantMessage = {
      id: 'new',
      role: 'assistant',
      parts: [{ type: 'text', text: 'Предлагам син хедър.' }],
    };
    const hook = renderHook(
      ({ last, ready }: { last: AssistantMessage | undefined; ready: boolean }) =>
        useAssistantSpeech(last, ready, 'bg'),
      { initialProps: { last: undefined as AssistantMessage | undefined, ready: true } },
    );
    hook.rerender({ last: message, ready: false });
    expect(synthesis.speak).not.toHaveBeenCalled();
    hook.rerender({ last: message, ready: true });
    expect(synthesis.speak).toHaveBeenCalledOnce();
    hook.rerender({ last: { ...message }, ready: true });
    expect(synthesis.speak).toHaveBeenCalledOnce();
    act(() => synthesis.speak.mock.calls[0]![0].onend?.(new Event('end') as SpeechSynthesisEvent));
    expect(useVoiceStore.getState().speaking).toBe(false);
    synthesis.getVoices.mockReturnValue([]);
    act(() => readAssistantReply('Текстът остава.', 'bg'));
    await waitFor(() => expect(useVoiceStore.getState().speechProblem).toBe(true));
  });
});
