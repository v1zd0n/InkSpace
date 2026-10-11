import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

import { mainContentId } from './SkipLink';

/**
 * In a single-page app the browser does not announce a new page. After every navigation (not
 * the first load) this moves focus to the new page's h1, or to the main content if there is
 * none, so keyboard and screen reader users start at the top of the new page.
 */
export function useFocusHeadingOnNavigation(): void {
  const { pathname } = useLocation();
  const previousPathname = useRef(pathname);

  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    const target =
      document.querySelector<HTMLElement>('h1[tabindex="-1"]') ??
      document.getElementById(mainContentId);
    target?.focus();
  }, [pathname]);
}
