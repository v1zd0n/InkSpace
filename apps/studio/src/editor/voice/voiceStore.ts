import { create } from 'zustand';

import { readStorage, safeLocalStorage, writeStorage } from '../../utils/storage';

export type VoiceProblem = 'not-allowed' | 'no-speech' | 'network' | 'other';

/** A press shorter than this is a tap (listen for one phrase); longer is "hold to talk". */
export const holdDelay = 350;

/** What the voice buttons and the Voice tab can do; the controller in the editor provides it. */
export interface VoiceControls {
  /** Listens for one phrase. */
  listen(): void;
  /** Stops listening (the phrase being said still counts). */
  stop(): void;
  setHandsFree(on: boolean): void;
  /** Runs a typed command as if it was said. */
  runText(text: string): Promise<void>;
}

interface VoiceState {
  supported: boolean;
  listening: boolean;
  handsFree: boolean;
  cloudConversation: boolean;
  /** Say the answers aloud too (kept in this browser). */
  speakBack: boolean;
  voiceURI: string;
  speaking: boolean;
  speechProblem: boolean;
  /** Words so far while a phrase is being said. */
  interim: string;
  heard: string | null;
  reply: string | null;
  problem: VoiceProblem | null;
  controls: VoiceControls | null;
  setSpeakBack(on: boolean): void;
  setVoiceURI(uri: string): void;
}

const storageKey = 'ssb.voice.speakBack';

/** State of voice control, shared by the top bar button, the Voice tab and the controller. */
export const useVoiceStore = create<VoiceState>()((set) => ({
  supported: false,
  listening: false,
  handsFree: false,
  cloudConversation: false,
  speakBack: readStorage(safeLocalStorage(), storageKey) !== 'false',
  voiceURI: readStorage(safeLocalStorage(), 'ssb.voice.voiceURI') ?? '',
  speaking: false,
  speechProblem: false,
  interim: '',
  heard: null,
  reply: null,
  problem: null,
  controls: null,
  setVoiceURI: (voiceURI) => {
    writeStorage(safeLocalStorage(), 'ssb.voice.voiceURI', voiceURI);
    set({ voiceURI });
  },
  setSpeakBack: (speakBack) => {
    writeStorage(safeLocalStorage(), storageKey, String(speakBack));
    set({ speakBack });
  },
}));

/** Which tab of the settings panel is open; a voice command can open the assistant. */
export const useSettingsTab = create<{ tab: string; setTab(tab: string): void }>()((set) => ({
  tab: 'block',
  setTab: (tab) => set({ tab }),
}));
