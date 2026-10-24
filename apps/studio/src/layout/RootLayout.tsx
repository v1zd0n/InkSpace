import { useEffect } from 'react';
import { Outlet } from 'react-router';

import { startFocusRescue } from '../components/focusRescue';
import { SkipLink } from '../components/SkipLink';
import { useFocusHeadingOnNavigation } from '../components/useFocusHeadingOnNavigation';

/**
 * Wraps every page: the skip link comes first, then the page's own layout. Focus that would be
 * lost when its element disappears is moved somewhere sensible (components/focusRescue.ts).
 */
export function RootLayout() {
  useFocusHeadingOnNavigation();
  useEffect(() => startFocusRescue(), []);

  return (
    <>
      <SkipLink />
      <Outlet />
    </>
  );
}
