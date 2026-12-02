import { create } from 'zustand';

import type { SnailFeeling, SnailMoveName } from '../../art/snail/snailMoves';

/** What the assistant is doing, as the snail shows it. */
export type SnailPhase =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'talking'
  | 'drawing'
  | 'generating'
  | 'building'
  | 'error'
  | 'offline';

/** What the snail shows: moves to play, or a feeling held still. */
export type SnailShow =
  | { play: readonly SnailMoveName[]; feeling?: undefined }
  | { feeling: SnailFeeling; play?: undefined };

interface SnailMoodState {
  phase: SnailPhase;
  /** How the snail answers what just happened (an accepted change, a stop), while idle. */
  reaction: SnailShow;
  /** Counts the reactions, so the same one plays again. */
  count: number;
  /** When the last reaction came (ms since the page opened), 0 before any. */
  at: number;
  setPhase(phase: SnailPhase): void;
  react(reaction: SnailShow): void;
}

export const useSnailMood = create<SnailMoodState>()((set) => ({
  phase: 'idle',
  reaction: { play: ['idle'] },
  count: 0,
  at: 0,
  setPhase: (phase) => set((state) => (state.phase === phase ? state : { phase })),
  react: (reaction) =>
    set((state) => ({ reaction, count: state.count + 1, at: globalThis.performance?.now() ?? 0 })),
}));

/** The phase of the assistant from the chat's state. */
export function snailPhase(state: {
  connected: boolean;
  error: boolean;
  status: string;
  drawing: boolean;
  generating: boolean;
  /** A site or a change is being built in front of people. */
  building?: boolean;
  /** The microphone is on: it is being spoken to. */
  listening?: boolean;
  speaking?: boolean;
}): SnailPhase {
  if (!state.connected) return 'offline';
  if (state.error) return 'error';
  if (state.generating) return 'generating';
  if (state.drawing) return 'drawing';
  if (state.building) return 'building';
  if (state.status === 'submitted') return 'thinking';
  if (state.status === 'streaming' || state.speaking) return 'talking';
  if (state.listening) return 'listening';
  return 'idle';
}

/** What the snail shows in a phase: the work going on, else its last reaction. */
export function snailShow(phase: SnailPhase, reaction: SnailShow): SnailShow {
  switch (phase) {
    case 'offline':
      return { feeling: 'sleepy' };
    case 'error':
      return { feeling: 'sad' };
    case 'generating':
      return { play: ['paint'] };
    case 'drawing':
      return { play: ['paint'] };
    case 'building':
      return { play: ['crawl'] };
    case 'thinking':
      return { play: ['think'] };
    case 'listening':
      return { play: ['listen'] };
    case 'talking':
      return { play: ['talk'] };
    default:
      return reaction;
  }
}

/** How the snail takes the end of some work: joy after a drawing, a calm breath after words. */
export function afterWork(previous: SnailPhase, next: SnailPhase): SnailShow | null {
  if (next !== 'idle') return null;
  if (previous === 'drawing' || previous === 'generating' || previous === 'building')
    return { play: ['happy'] };
  if (previous === 'talking' || previous === 'thinking') return { play: ['idle'] };
  return null;
}
