import { Outlet } from 'react-router';

import { SkipLink } from '../components/SkipLink';
import { useFocusHeadingOnNavigation } from '../components/useFocusHeadingOnNavigation';

/** Wraps every page: the skip link comes first, then the page's own layout. */
export function RootLayout() {
  useFocusHeadingOnNavigation();

  return (
    <>
      <SkipLink />
      <Outlet />
    </>
  );
}
