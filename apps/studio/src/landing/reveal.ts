import { type RefObject, useEffect } from 'react';

/**
 * Marks each part with `data-revealed` the first time it comes into view, so it can snap into
 * place (landing.css), and then stops watching it. The root gets `data-reveal-ready` only when
 * this works: without IntersectionObserver nothing waits and everything is simply in place.
 * Returns a function that stops watching.
 */
export function revealOnScroll(
  root: Element,
  parts: Iterable<Element>,
  Observer: typeof IntersectionObserver | undefined = globalThis.IntersectionObserver,
): () => void {
  if (!Observer) return () => undefined;
  const observer = new Observer(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute('data-revealed', '');
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -12% 0px' },
  );
  for (const part of parts) observer.observe(part);
  root.setAttribute('data-reveal-ready', '');
  return () => {
    observer.disconnect();
    root.removeAttribute('data-reveal-ready');
  };
}

/** Lets the parts marked `data-reveal` inside `root` snap into place as they scroll into view. */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    return revealOnScroll(element, element.querySelectorAll('[data-reveal]'));
  }, [root]);
}
