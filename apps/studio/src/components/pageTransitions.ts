import type { createBrowserRouter, To } from 'react-router';

type AppRouter = ReturnType<typeof createBrowserRouter>;

/**
 * Whether going to `to` from the page at `here` leads to another page: another path, not only
 * another query or part of the same page (`?mode=paint`, `#chapter-faq`), and not a step back
 * or forward in the history (a number), which follows the way it was taken.
 */
export function changesPage(to: To | number | null, here: string): boolean {
  if (to === null || typeof to === 'number') return false;
  if (typeof to === 'string') {
    if (to === '' || to.startsWith('?') || to.startsWith('#')) return false;
    return new URL(to, `https://studio.invalid${here}`).pathname !== here;
  }
  return to.pathname !== undefined && to.pathname !== '' && to.pathname !== here;
}

/** Whether less motion is asked for: in "Достъпност" or by the system. */
function lessMotion(document: Document): boolean {
  const view = document.defaultView;
  return (
    document.documentElement.dataset.motion === 'reduced' ||
    view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}

/**
 * Every move to another page plays the page transition (the browser's view transitions, styled
 * in transitions.css): the old page steps back and the new one is painted over it with a brush.
 * Where the browser cannot, or less motion is asked for, pages change at once as before.
 *
 * The root marks with `data-page-change` whether the path changed, so a form sent to its own
 * page (and shown again with its errors) changes without the brush.
 */
export function withPageTransitions(router: AppRouter, document: Document): AppRouter {
  if (typeof document.startViewTransition !== 'function') return router;
  const navigate = router.navigate.bind(router) as (
    to: To | number | null,
    options?: Record<string, unknown>,
  ) => Promise<void>;
  router.navigate = ((to: To | number | null, options?: Record<string, unknown>) => {
    if (typeof to === 'number') return navigate(to);
    const sent = options?.formMethod !== undefined;
    const transition =
      (sent || changesPage(to, router.state.location.pathname)) && !lessMotion(document);
    // Links pass `viewTransition: undefined` when they say nothing: only false turns it off.
    return navigate(
      to,
      transition ? { ...options, viewTransition: options?.viewTransition ?? true } : options,
    );
  }) as AppRouter['navigate'];
  router.subscribe((_state, { viewTransitionOpts }) => {
    if (!viewTransitionOpts) return;
    const { currentLocation, nextLocation } = viewTransitionOpts;
    document.documentElement.dataset.pageChange =
      currentLocation.pathname === nextLocation.pathname ? 'no' : 'yes';
  });
  return router;
}
