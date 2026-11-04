import { createContext, type ReactNode, useContext, useMemo } from 'react';

import { readSystemPreferences, useDisplayStore } from '../display/displayStore';

/**
 * How the start page moves: not at all for people who asked for less motion, by the system or in
 * "Достъпност". Nothing on it moves for more than five seconds by itself (the notes, the polaroids,
 * the thread and the plane in the air sway once and rest), so it needs no pause button
 * (WCAG 2.2.2).
 */
export interface LandingMotion {
  /** Nothing should move. */
  still: boolean;
}

const MotionContext = createContext<LandingMotion>({ still: false });

export function LandingMotionProvider({ children }: { children: ReactNode }) {
  const chosen = useDisplayStore((state) => state.preferences.reducedMotion);
  const still = chosen || readSystemPreferences().reducedMotion;
  const value = useMemo(() => ({ still }), [still]);
  return <MotionContext value={value}>{children}</MotionContext>;
}

export function useLandingMotion(): LandingMotion {
  return useContext(MotionContext);
}
