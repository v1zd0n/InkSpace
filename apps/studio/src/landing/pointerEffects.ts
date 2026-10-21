import { type RefObject, useEffect } from 'react';

/** How far a magnetic button follows the pointer, at most, in px. */
export const magneticReach = 6;

/**
 * Where a magnetic element moves for a pointer at (x, y): towards it, by at most `magneticReach`
 * px, more the nearer the pointer is to the element's centre.
 */
export function magneticOffset(
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  x: number,
  y: number,
): { x: number; y: number } {
  const dx = x - (rect.left + rect.width / 2);
  const dy = y - (rect.top + rect.height / 2);
  const scale = (half: number, distance: number) =>
    Math.max(-1, Math.min(1, distance / Math.max(half, 1))) * magneticReach;
  return { x: scale(rect.width / 2, dx), y: scale(rect.height / 2, dy) };
}

/**
 * Effects that follow a mouse on the start page: a soft light under the pointer on cards
 * (`data-spotlight`) and buttons that lean towards it (`data-magnetic`). Decoration only, for
 * mice only, and off when the page should stay still.
 */
export function usePointerEffects(root: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const element = root.current;
    if (!element || !enabled) return;
    let pulled: HTMLElement | null = null;

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
      const card = event.target.closest<HTMLElement>('[data-spotlight]');
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
        card.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
      }
      const magnet = event.target.closest<HTMLElement>('[data-magnetic]');
      if (pulled && pulled !== magnet) pulled.style.removeProperty('translate');
      pulled = magnet;
      if (magnet) {
        const offset = magneticOffset(magnet.getBoundingClientRect(), event.clientX, event.clientY);
        magnet.style.translate = `${offset.x}px ${offset.y}px`;
      }
    };
    const onLeave = () => {
      pulled?.style.removeProperty('translate');
      pulled = null;
    };

    element.addEventListener('pointermove', onMove, { passive: true });
    element.addEventListener('pointerleave', onLeave);
    return () => {
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerleave', onLeave);
      onLeave();
    };
  }, [root, enabled]);
}
