import { useEffect, useRef } from 'react';

import { art } from './art';
import { useLandingMotion } from './motion';

/** How far down the page the reader is, from 0 at the top to 1 at the bottom. */
export function flightProgress(scrollY: number, pageHeight: number, viewHeight: number): number {
  const room = pageHeight - viewHeight;
  if (room <= 0) return 0;
  return Math.min(1, Math.max(0, scrollY / room));
}

/** Whether the browser moves the plane by itself, tied to the scrolling (CSS scroll timelines). */
const flightByCss = () =>
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('animation-timeline: scroll()');

/**
 * A paper plane that flies over the whole page as it is scrolled: it starts on the desk beside the
 * sketchbook, zigzags from chapter to chapter and lands by the stamp at the end. Its route is in
 * landing.css (`fly`); the scroll drives it – by itself where the browser can, here otherwise.
 * Decoration, never in the way of the pointer; not there when the page should stay still.
 */
export function PaperPlane() {
  const planeRef = useRef<HTMLDivElement>(null);
  const { still } = useLandingMotion();

  useEffect(() => {
    const plane = planeRef.current;
    if (!plane || flightByCss()) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const progress = flightProgress(
        window.scrollY,
        document.documentElement.scrollHeight,
        window.innerHeight,
      );
      plane.style.setProperty('--flight', progress.toFixed(4));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    plane.dataset.flight = 'script';
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [still]);

  if (still) return null;
  return (
    <div className="flight" aria-hidden="true">
      <div ref={planeRef} className="flight__plane">
        <svg className="flight__trail" viewBox="0 0 160 90" focusable="false">
          <path d="M150 20 C120 40 96 18 70 40 S28 70 6 84" />
        </svg>
        <img className="flight__image" src={art.plane} alt="" width={185} height={193} />
      </div>
    </div>
  );
}
