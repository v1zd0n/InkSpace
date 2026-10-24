import { speak, stopSpeaking, type VoiceLanguage } from '@ssb/voice';
import { create } from 'zustand';

interface ReadAloudState {
  speaking: boolean;
  /** The last try found no voice for the language on this device. */
  noVoice: boolean;
}

/** Whether the description is being read aloud, for the dialog's button. */
export const useReadAloud = create<ReadAloudState>()(() => ({ speaking: false, noVoice: false }));

let latest = 0;

/** Reads a text aloud with the system's voice; false when the device has no voice for it. */
export function readAloud(text: string, language: VoiceLanguage): boolean {
  const reading = (latest += 1);
  let ended = false;
  const started = speak(text, {
    language,
    onEnd: () => {
      ended = true;
      // A newer reading stopped this one; only the newest may say that reading ended.
      if (reading === latest) useReadAloud.setState({ speaking: false });
    },
  });
  useReadAloud.setState({ speaking: started && !ended, noVoice: !started });
  return started;
}

/** Stops reading aloud, if the description is being read. */
export function stopReading(): void {
  if (!useReadAloud.getState().speaking) return;
  latest += 1;
  stopSpeaking();
  useReadAloud.setState({ speaking: false });
}
