import { useEffect } from 'react';
import { Outlet } from 'react-router';

import { startFocusRescue } from '../components/focusRescue';
import { SkipLink } from '../components/SkipLink';
import { useFocusHeadingOnNavigation } from '../components/useFocusHeadingOnNavigation';
import { useInboxLive } from '../friends/inbox';
import { usePreferenceSync } from '../profile/preferenceSync';

/**
 * Wraps every page: the skip link comes first, then the page's own layout. Focus that would be
 * lost when its element disappears is moved somewhere sensible (components/focusRescue.ts). The
 * signed-in person's display modes and language follow them from their profile, and their
 * notifications arrive while the studio is open.
 */
export function RootLayout() {
  useFocusHeadingOnNavigation();
  usePreferenceSync();
  useInboxLive();
  useEffect(() => startFocusRescue(), []);

  return (
    <>
      <SkipLink />
      <Outlet />
    </>
  );
}
