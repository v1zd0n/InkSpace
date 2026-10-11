import { create } from 'zustand';

import type { User } from '../api/client';

/** `unknown` until the studio has asked the API who is logged in. */
export type SessionStatus = 'unknown' | 'anonymous' | 'authenticated';

interface SessionState {
  status: SessionStatus;
  user: User | null;
  setUser(user: User | null): void;
  /** Forgets the session, so the next check asks the API again. */
  reset(): void;
}

export const useSessionStore = create<SessionState>()((set) => ({
  status: 'unknown',
  user: null,
  setUser: (user) => set({ user, status: user ? 'authenticated' : 'anonymous' }),
  reset: () => set({ user: null, status: 'unknown' }),
}));
