import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

import { readSystemPreferences } from '../display/displayStore';
import { useDisplayStore } from '../display/displayStore';

/** How the start page moves: not at all for people who asked for less motion, or who paused it. */
export interface LandingMotion {
  /** Less motion is asked for, by the system or in "Достъпност". */
  reduced: boolean;
  /** "Спри анимациите" was pressed on the page. */
  paused: boolean;
  /** Nothing should move: reduced or paused. */
  still: boolean;
  setPaused(paused: boolean): void;
}

const MotionContext = createContext<LandingMotion>({
  reduced: false,
  paused: false,
  still: false,
  setPaused: () => undefined,
});

/** Whether the motion of the page should stop, from the two settings. */
export function isStill(reduced: boolean, paused: boolean): boolean {
  return reduced || paused;
}

export function LandingMotionProvider({ children }: { children: ReactNode }) {
  const chosen = useDisplayStore((state) => state.preferences.reducedMotion);
  const reduced = chosen || readSystemPreferences().reducedMotion;
  const [paused, setPaused] = useState(false);
  const value = useMemo(
    () => ({ reduced, paused, still: isStill(reduced, paused), setPaused }),
    [reduced, paused],
  );
  return <MotionContext value={value}>{children}</MotionContext>;
}

export function useLandingMotion(): LandingMotion {
  return useContext(MotionContext);
}
