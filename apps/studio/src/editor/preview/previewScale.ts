import { type RefObject, useEffect, useState } from 'react';

/**
 * How much the preview is shrunk so a device fits: never enlarged, and 1 while the space is not
 * known yet. The page itself is always laid out at the device's real width, so the site's media
 * queries see the same width as on the device.
 */
export function previewScale(available: number, deviceWidth: number): number {
  if (available <= 0 || deviceWidth <= 0) return 1;
  return Math.min(1, available / deviceWidth);
}

/** The width an element has for its content, kept up to date with a ResizeObserver. */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    // The observer also reports the first size, right after observe().
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
