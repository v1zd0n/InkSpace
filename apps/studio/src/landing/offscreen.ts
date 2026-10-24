import { type RefObject, useEffect } from 'react';

/**
 * Marks each part that is off the screen with `data-offscreen`, so the endless motion in it
 * rests (landing.css) and the browser draws only what can be seen. Without IntersectionObserver
 * nothing is marked and everything moves as before. Returns a function that stops watching and
 * takes the marks away.
 */
export function watchOffscreen(
  parts: Iterable<Element>,
  Observer: typeof IntersectionObserver | undefined = globalThis.IntersectionObserver,
): () => void {
  if (!Observer) return () => undefined;
  const watched = [...parts];
  const observer = new Observer((entries) => {
    for (const entry of entries) {
      entry.target.toggleAttribute('data-offscreen', !entry.isIntersecting);
    }
  });
  for (const part of watched) observer.observe(part);
  return () => {
    observer.disconnect();
    for (const part of watched) part.removeAttribute('data-offscreen');
  };
}

/** Lets the endless motion of the start page rest in the parts that are off the screen. */
export function useOffscreenRest(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    return watchOffscreen(element.querySelectorAll('[data-chapter]'));
  }, [root]);
}
