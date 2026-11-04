import { create } from 'zustand';

import type { User } from '../api/client';
import type { Account } from '../supabase/auth';
import type { Profile } from '../supabase/profile';

/** `unknown` until the studio has asked the API who is logged in. */
export type SessionStatus = 'unknown' | 'anonymous' | 'authenticated';

interface SessionState {
  status: SessionStatus;
  user: User | null;
  /** The signed-in person's profile (null signed out, or before the database has it). */
  profile: Profile | null;
  setUser(user: User | null): void;
  /** Who signed in, with their profile; null signs out. */
  setAccount(account: Account | null): void;
  /** The profile as it is now (after it was changed); the user's name follows it. */
  setProfile(profile: Profile): void;
  /** Forgets the session, so the next check asks the API again. */
  reset(): void;
}

export const useSessionStore = create<SessionState>()((set) => ({
  status: 'unknown',
  user: null,
  profile: null,
  setUser: (user) =>
    set((state) => ({
      user,
      status: user ? 'authenticated' : 'anonymous',
      profile: user ? state.profile : null,
    })),
  setAccount: (account) =>
    set({
      user: account?.user ?? null,
      profile: account?.profile ?? null,
      status: account ? 'authenticated' : 'anonymous',
    }),
  setProfile: (profile) =>
    set((state) => ({
      profile,
      user: state.user ? { ...state.user, name: profile.displayName } : state.user,
    })),
  reset: () => set({ user: null, profile: null, status: 'unknown' }),
}));
