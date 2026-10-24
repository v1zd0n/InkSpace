import { announce } from '@ssb/a11y';
import { useCallback, useEffect, useRef } from 'react';

/** How long a choice must stay before it is said, in milliseconds. */
export const settleDelay = 500;

/**
 * Says a message once changes stop for a moment: moving through a list or a radio group with the
 * arrow keys applies every step, but only the choice people stop on is said. Leaving the panel
 * cancels a message that is still waiting.
 */
export function useSettledAnnouncer(delay = settleDelay): (message: string) => void {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useCallback(
    (message: string) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => announce(message), delay);
    },
    [delay],
  );
}
