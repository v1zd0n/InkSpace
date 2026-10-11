import { type RefObject, useEffect, useState } from 'react';

/**
 * How much the preview is shrunk so a device fits the space, in width and (when known) in
 * height: never enlarged, and 1 while the space is not known yet. The page itself is always laid
 * out at the device's real size, so the site's media queries see the same width as on the
 * device. Rounded down, so the frame never overflows by a fraction of a pixel.
 */
export function previewScale(
  availableWidth: number,
  deviceWidth: number,
  availableHeight = 0,
  deviceHeight = 0,
): number {
  if (availableWidth <= 0 || deviceWidth <= 0) return 1;
  const byWidth = availableWidth / deviceWidth;
  const byHeight = availableHeight > 0 && deviceHeight > 0 ? availableHeight / deviceHeight : 1;
  return Math.floor(Math.min(1, byWidth, byHeight) * 1000) / 1000;
}

export interface ElementSize {
  width: number;
  height: number;
}

/** The space an element has for its content, kept up to date with a ResizeObserver. */
export function useElementSize(ref: RefObject<HTMLElement | null>): ElementSize {
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    // The observer also reports the first size, right after observe(). The content box leaves
    // out the padding that holds the device frame.
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.contentRect;
      const width = box ? box.width : element.clientWidth;
      const height = box ? box.height : element.clientHeight;
      setSize((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
