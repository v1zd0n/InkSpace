import { announce } from '@ssb/a11y';
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { picture } from './art';
import {
  approachAngle,
  flightProgress,
  flightRoute,
  landing,
  type Point,
  poseAt,
  type Route,
} from './flightPath';
import { useLandingMotion } from './motion';
import { advance, atRest, type Ball, type Room, throwSpeed } from './paperPhysics';

/**
 * Where the plane lies before the page is scrolled, in px from the top left of the page: on the
 * right end of the ruler (its box on the screen, `scrollY` down the page), for a plane `size` px
 * wide. Nowhere when the ruler is not shown (small screens): the plane then flies in from below.
 */
export function planeStart(
  ruler: { right: number; top: number; width: number; height: number },
  scrollY: number,
  size: number,
): { x: number; y: number } | null {
  if (ruler.width === 0) return null;
  return {
    x: Math.round(ruler.right - size * 1.3),
    y: Math.round(ruler.top + scrollY + ruler.height / 2 - size * 0.1),
  };
}

/** The size of the paper ball, in px. */
export const ballSize = 56;

/** A crumpled ball of paper, drawn – until its picture (paper-ball.webp) is added. */
function DrawnBall() {
  return (
    <svg className="ball__drawn" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d="M32 3 L52 10 L61 28 L57 48 L40 61 L20 59 L5 45 L4 24 L15 8 Z" fill="#f6efe2" />
      <path d="M15 8 L30 20 L52 10 L32 3 Z" fill="#fffaf0" />
      <path d="M30 20 L52 10 L61 28 L44 32 Z" fill="#ede3d1" />
      <path d="M4 24 L15 8 L30 20 L18 34 Z" fill="#f9f3e8" />
      <path d="M18 34 L30 20 L44 32 L34 46 Z" fill="#fffdf7" />
      <path d="M44 32 L61 28 L57 48 L40 44 Z" fill="#e2d5bf" />
      <path d="M5 45 L4 24 L18 34 L20 50 Z" fill="#ebe0cc" />
      <path d="M20 50 L18 34 L34 46 L40 61 L20 59 Z" fill="#e6dac5" />
      <path d="M34 46 L44 32 L40 44 L57 48 L40 61 Z" fill="#d9cbb2" />
      <path
        d="M15 8 L30 20 L18 34 L34 46 L44 32 L30 20 M44 32 L61 28 M18 34 L4 24 M34 46 L40 61 M40 44 L57 48"
        fill="none"
        stroke="#bfae92"
        strokeWidth="1"
      />
    </svg>
  );
}

/**
 * The plane crumpled into a ball: it falls to the bottom of the page and lies on the footer. Drag
 * it and throw it (it falls again), or press it – by keyboard too – to toss it up.
 */
function PaperBall({
  start,
  rootRef,
  focus,
}: {
  start: { x: number; y: number };
  rootRef: RefObject<HTMLElement | null>;
  focus: boolean;
}) {
  const { t } = useTranslation();
  const ballRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<Ball>({ x: start.x, y: start.y, vx: 0, vy: -180, angle: 0 });
  const runRef = useRef<() => void>(() => undefined);
  const stopRef = useRef<() => void>(() => undefined);
  const tossesRef = useRef(0);
  const dragRef = useRef<{
    dx: number;
    dy: number;
    moved: number;
    last: { x: number; y: number; time: number };
    speed: { vx: number; vy: number };
  } | null>(null);
  const ballPicture = picture('paper-ball');

  useEffect(() => {
    const root = rootRef.current;
    const ball = ballRef.current;
    if (!root || !ball) return;
    let frame = 0;
    const room = (): Room => {
      const footer = root.querySelector<HTMLElement>('.desk-footer');
      return {
        left: 0,
        right: root.clientWidth,
        floor: footer ? footer.offsetTop : root.scrollHeight,
      };
    };
    const place = () => {
      const { x, y, angle } = bodyRef.current;
      ball.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${angle.toFixed(1)}deg)`;
    };
    const run = () => {
      cancelAnimationFrame(frame);
      let last = performance.now();
      const tick = (now: number) => {
        const seconds = (now - last) / 1000;
        last = now;
        const walls = room();
        bodyRef.current = advance(bodyRef.current, seconds, walls, ballSize);
        place();
        frame = atRest(bodyRef.current, walls, ballSize) ? 0 : requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    runRef.current = run;
    stopRef.current = () => cancelAnimationFrame(frame);
    place();
    run();
    if (focus) ball.focus({ preventScroll: true });
    window.addEventListener('resize', run);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', run);
    };
  }, [rootRef, focus]);

  /** Up into the air, a little to one side and then the other. */
  const toss = () => {
    tossesRef.current += 1;
    bodyRef.current = {
      ...bodyRef.current,
      vx: tossesRef.current % 2 ? 420 : -420,
      vy: -1500,
    };
    runRef.current();
  };

  const pointIn = (event: PointerEvent) => {
    const rect = rootRef.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  return (
    <button
      ref={ballRef}
      type="button"
      className="ball"
      aria-label={t('landing.ball.toss')}
      onPointerDown={(event) => {
        if (!event.isPrimary || !rootRef.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        stopRef.current();
        const point = pointIn(event);
        dragRef.current = {
          dx: point.x - bodyRef.current.x,
          dy: point.y - bodyRef.current.y,
          moved: 0,
          last: { ...point, time: event.timeStamp },
          speed: { vx: 0, vy: 0 },
        };
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (!drag) return;
        const point = pointIn(event);
        const seconds = (event.timeStamp - drag.last.time) / 1000;
        if (seconds > 0)
          drag.speed = throwSpeed(point.x - drag.last.x, point.y - drag.last.y, seconds);
        drag.moved += Math.hypot(point.x - drag.last.x, point.y - drag.last.y);
        drag.last = { ...point, time: event.timeStamp };
        bodyRef.current = {
          ...bodyRef.current,
          x: point.x - drag.dx,
          y: point.y - drag.dy,
          vx: 0,
          vy: 0,
        };
        event.currentTarget.style.transform = `translate(${bodyRef.current.x.toFixed(1)}px, ${bodyRef.current.y.toFixed(1)}px) rotate(${bodyRef.current.angle.toFixed(1)}deg)`;
      }}
      onPointerUp={() => {
        const drag = dragRef.current;
        dragRef.current = null;
        if (!drag) return;
        if (drag.moved < 6) {
          toss();
          return;
        }
        bodyRef.current = { ...bodyRef.current, ...drag.speed };
        runRef.current();
      }}
      onPointerCancel={() => {
        dragRef.current = null;
        runRef.current();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toss();
        }
      }}
    >
      {ballPicture ? <img className="ball__picture" src={ballPicture} alt="" /> : <DrawnBall />}
    </button>
  );
}

/** How quickly the plane catches up with the scrolling (per second): it glides, never jumps. */
const catchUp = 6;

/** How far back along the route each stroke of its pencil trail reaches (shares of the flight). */
const trailLengths = [0.045, 0.03, 0.015] as const;

/** The stretch of the route the plane has just flown over, as a path (screen px). */
export function trailPath(route: Route, progress: number, back: number, offset: number): string {
  const steps = 18;
  const points: string[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const { x, y } = poseAt(route, Math.max(0, progress - (back * (steps - step)) / steps));
    points.push(`${(x + offset).toFixed(1)} ${(y + offset).toFixed(1)}`);
  }
  return `M${points.join(' L')}`;
}

/**
 * A paper plane in three dimensions (two wings and a keel) that flies over the whole page as it is
 * scrolled (flightPath.ts): it takes off from the ruler beside the paint (`planeStart`), always
 * points where it flies – down when it turns down – and banks into every turn; it climbs and
 * dives, loops, does barrel rolls, and leaves a pencil line behind it. Scrolled back, it turns
 * round and flies back. It lands on the footer and stays there. It glides after the scrolling
 * rather than jumping with it, and hovers a little while the page rests. Press it (keyboard too)
 * and it crumples into a ball of paper that falls to the bottom of the page. Not there when the
 * page should be still.
 */
export function PaperFlight({ rootRef }: { rootRef: RefObject<HTMLElement | null> }) {
  const { t } = useTranslation();
  const { still } = useLandingMotion();
  const planeRef = useRef<HTMLDivElement>(null);
  const trailRef = useRef<SVGGElement>(null);
  const frozenRef = useRef(false);
  const [stage, setStage] = useState<'flying' | 'crumpling' | 'ball'>('flying');
  const [start, setStart] = useState<{ x: number; y: number; focus: boolean } | null>(null);
  const flying = stage !== 'ball' && !still;

  useEffect(() => {
    const plane = planeRef.current;
    const root = rootRef.current;
    if (!flying || !plane || !root) return;
    let route: Route | null = null;
    let landed = { scroll: 1, x: 0, y: 0 };
    let shown = 0;
    let heading = 0;
    let facing = 1;
    let frame = 0;
    let last = 0;

    /** The route at this size of the screen, from the ruler to the footer. */
    const measure = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const size = plane.offsetWidth || 80;
      const ruler = root.querySelector('.prop--ruler');
      const footer = root.querySelector('.desk-footer');
      const page = document.documentElement.scrollHeight;
      // Where it lies on the page before it is scrolled: on the screen at the very top.
      const onRuler = ruler
        ? planeStart(ruler.getBoundingClientRect(), window.scrollY, size)
        : null;
      const from: Point = onRuler ?? { x: width * 0.58, y: height * 1.04 };
      landed = landing({
        footerTop: footer ? footer.getBoundingClientRect().top + window.scrollY : page,
        pageHeight: page,
        viewWidth: width,
        viewHeight: height,
        size,
      });
      route = flightRoute(from, { x: landed.x, y: landed.y - landed.scroll }, width, height);
    };

    const draw = () => {
      if (!route) return;
      const pose = poseAt(route, shown);
      // Past the landing the page goes on: the plane lies on the footer and goes up with it.
      const lift = Math.max(0, window.scrollY - landed.scroll);
      plane.style.translate = `${pose.x.toFixed(1)}px ${(pose.y - lift).toFixed(1)}px`;
      plane.style.setProperty('--heading', `${heading.toFixed(1)}deg`);
      plane.style.setProperty('--roll', `${(pose.roll * facing).toFixed(1)}deg`);
      plane.style.setProperty('--altitude', pose.altitude.toFixed(3));
      plane.toggleAttribute('data-landed', shown >= 1);
      const trail = trailRef.current;
      if (!trail) return;
      const half = plane.offsetWidth / 2;
      trail.querySelectorAll('path').forEach((path, index) => {
        path.setAttribute('d', trailPath(route!, shown, trailLengths[index] ?? 0, half));
      });
      trail.style.translate = `0 ${(-lift).toFixed(1)}px`;
    };

    const tick = (now: number) => {
      frame = 0;
      if (frozenRef.current || !route) return;
      const seconds = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      const target = flightProgress(window.scrollY, landed.scroll);
      const gap = target - shown;
      if (Math.abs(gap) > 0.0004) facing = gap > 0 ? 1 : -1;
      shown = Math.abs(gap) < 0.00005 ? target : shown + gap * (1 - Math.exp(-seconds * catchUp));
      // Flown back, it turns round: its nose goes where it now flies.
      const want = poseAt(route, shown).heading + (facing < 0 ? 180 : 0);
      heading = approachAngle(heading, want, 1 - Math.exp(-seconds * 9));
      draw();
      const moving = shown !== target || Math.abs(heading - want) > 0.5;
      plane.toggleAttribute('data-moving', moving);
      if (moving) frame = requestAnimationFrame(tick);
      else last = 0;
    };

    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const resize = () => {
      measure();
      wake();
    };

    measure();
    shown = flightProgress(window.scrollY, landed.scroll);
    heading = route ? poseAt(route, shown).heading : 0;
    draw();
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', resize);
    // The page grows as its pictures and fonts come in: the footer moves, and so does the landing.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    observer?.observe(root);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', wake);
      window.removeEventListener('resize', resize);
      observer?.disconnect();
    };
  }, [flying, rootRef]);

  const crumple = (button: HTMLButtonElement) => {
    const root = rootRef.current;
    if (!root || stage !== 'flying') return;
    frozenRef.current = true;
    const plane = button.getBoundingClientRect();
    const box = root.getBoundingClientRect();
    setStart({
      x: plane.left - box.left + plane.width / 2 - ballSize / 2,
      y: plane.top - box.top + plane.height / 2 - ballSize / 2,
      focus: document.activeElement === button,
    });
    setStage('crumpling');
  };

  return (
    <>
      {flying && (
        <div className="flight">
          {/* The pencil line it leaves behind: three strokes, the shortest darkest. */}
          <svg className="flight__trail" aria-hidden="true" focusable="false">
            <g ref={trailRef}>
              <path className="flight__line" />
              <path className="flight__line" />
              <path className="flight__line" />
            </g>
          </svg>
          <div ref={planeRef} className="flight__plane">
            <button
              type="button"
              className={stage === 'crumpling' ? 'plane plane--crumpling' : 'plane'}
              aria-label={t('landing.plane.crumple')}
              onClick={(event) => crumple(event.currentTarget)}
              onAnimationEnd={(event) => {
                if (event.animationName === 'crumple') {
                  setStage('ball');
                  announce(t('landing.plane.crumpled'));
                }
              }}
            >
              <span className="plane__shadow" aria-hidden="true" />
              <span className="plane__hover" aria-hidden="true">
                <span className="plane__camera">
                  <span className="plane__pose">
                    <span className="plane__roll">
                      <span className="plane__wing plane__wing--left" />
                      <span className="plane__wing plane__wing--right" />
                      <span className="plane__keel" />
                    </span>
                  </span>
                </span>
              </span>
            </button>
          </div>
        </div>
      )}
      {stage === 'ball' && start && (
        <PaperBall start={start} rootRef={rootRef} focus={start.focus} />
      )}
    </>
  );
}
