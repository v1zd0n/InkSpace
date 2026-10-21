import { useEffect, useRef, useState } from 'react';

import type { HeroScene as Scene } from './heroScene3d';
import { useLandingMotion } from './motion';

/** Whether the browser can draw in 3D at all (not in tests, not without WebGL). */
export function canDraw3d(win: Window = window): boolean {
  try {
    return (
      'WebGL2RenderingContext' in win &&
      win.document.createElement('canvas').getContext('webgl2') !== null
    );
  } catch {
    return false;
  }
}

/**
 * The 3D scene behind the title (heroScene3d.ts), loaded only on the start page and only where
 * the browser can draw it. It moves only while it is on the screen, the tab is open and nobody
 * asked for less motion; otherwise it shows the finished site, still. Hidden from screen
 * readers: it is decoration, and the title says the same in words.
 */
export function HeroScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<Scene | null>(null);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(true);
  const { still } = useLandingMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canDraw3d()) return;
    let cancelled = false;
    void import('./heroScene3d').then(({ createHeroScene }) => {
      if (cancelled) return;
      sceneRef.current = createHeroScene(canvas);
      setReady(sceneRef.current !== null);
    });
    const onResize = () => sceneRef.current?.resize();
    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Off the screen or in a hidden tab, it rests.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry?.isIntersecting ?? true),
    );
    observer.observe(canvas);
    const onVisibility = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setStill(still || !visible);
  }, [still, visible, ready]);

  // The scene turns a little towards the pointer (never needed to use the page).
  useEffect(() => {
    if (!ready || still) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const x = (event.clientX / window.innerWidth) * 2 - 1;
      const y = (event.clientY / window.innerHeight) * 2 - 1;
      sceneRef.current?.point(x, y);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [ready, still]);

  return (
    <canvas
      ref={canvasRef}
      className={`hero-scene${ready ? ' hero-scene--ready' : ''}`}
      aria-hidden="true"
    />
  );
}
