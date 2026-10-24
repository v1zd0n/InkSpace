/**
 * Focus that would be lost goes somewhere sensible instead (A19). When the focused element
 * disappears – a block removed by undo, a row deleted from a list, a dialog that closes after its
 * opener was removed – browsers drop focus on <body>, and a keyboard or screen reader user has to
 * start again from the top of the page.
 *
 * Parts of the page mark themselves with `data-focus-fallback`. Focus then goes to the part the
 * lost element was in: to its element marked `data-focus-fallback-target`, else to its item in
 * the Tab order (e.g. the layers tree's current item), else to the part itself. Outside any part,
 * focus goes to <main>.
 */

const scopeSelector = '[data-focus-fallback]';

/** Whether an element can no longer have focus: removed, hidden, or in a closed dialog. */
function isGone(element: Element): boolean {
  return !element.isConnected || element.closest('dialog:not([open]), [hidden], [inert]') !== null;
}

/** Where focus goes when it was lost from inside `scope` (or from nowhere in particular). */
export function fallbackTarget(doc: Document, scope: Element | null): HTMLElement | null {
  if (scope && !isGone(scope)) {
    const target =
      scope.querySelector<HTMLElement>('[data-focus-fallback-target]') ??
      scope.querySelector<HTMLElement>('[tabindex="0"]') ??
      (scope instanceof HTMLElement && scope.tabIndex >= -1 && scope.hasAttribute('tabindex')
        ? scope
        : null);
    if (target && !isGone(target)) return target;
  }
  return doc.querySelector<HTMLElement>('main');
}

/** Starts watching; returns the function that stops it. */
export function startFocusRescue(doc: Document = document): () => void {
  let last: Element | null = null;
  let scope: Element | null = null;

  const onFocusIn = (event: FocusEvent) => {
    if (!(event.target instanceof Element)) return;
    last = event.target;
    scope = last.closest(scopeSelector);
  };

  const rescue = () => {
    if (!last || !isGone(last)) return;
    const active = doc.activeElement;
    // Focus already found a place (a dialog returned it, or the code moved it on purpose).
    if (active && active !== doc.body && !isGone(active)) return;
    const target = fallbackTarget(doc, scope);
    last = null;
    target?.focus();
  };

  doc.addEventListener('focusin', onFocusIn);
  // Mutation callbacks run right after the DOM changed, before the next paint.
  const observer = new MutationObserver(rescue);
  observer.observe(doc.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['open', 'hidden', 'inert'],
  });
  return () => {
    doc.removeEventListener('focusin', onFocusIn);
    observer.disconnect();
  };
}
