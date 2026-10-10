import type { ReactNode } from 'react';

/**
 * The h1 of a page. It can receive focus from script, so after every navigation focus moves
 * here and screen readers announce the new page (see useFocusHeadingOnNavigation).
 */
export function PageHeading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h1 tabIndex={-1} className={className ? `page-heading ${className}` : 'page-heading'}>
      {children}
    </h1>
  );
}
