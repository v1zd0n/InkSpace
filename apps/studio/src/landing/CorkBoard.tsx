import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';

import { useLandingMotion } from './motion';

export interface Point {
  x: number;
  y: number;
}

/** How far a thread between two pins of a row hangs down: a little more the longer it is. */
export function sagFor(a: Point, b: Point): number {
  return Math.min(22, 6 + Math.hypot(b.x - a.x, b.y - a.y) * 0.05);
}

/** A thread from pin to pin, hanging down between them (a quadratic curve). */
export function threadPath(a: Point, b: Point, sag: number): string {
  const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + sag };
  const n = (value: number) => value.toFixed(1);
  return `M${n(a.x)} ${n(a.y)} Q${n(middle.x)} ${n(middle.y)} ${n(b.x)} ${n(b.y)}`;
}

/** How close in height two pins must be to stand in one row. */
const rowSlack = 24;

/**
 * The pins in the order the thread takes them: row by row, the rows alternately left to right
 * and right to left (a snake), so it never has to cross the board.
 */
export function snakeOrder(points: readonly Point[]): Point[] {
  const rows: Point[][] = [];
  for (const point of [...points].sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1);
    if (row && Math.abs(point.y - row[0]!.y) <= rowSlack) row.push(point);
    else rows.push([point]);
  }
  return rows.flatMap((row, index) =>
    [...row].sort((a, b) => (index % 2 === 0 ? a.x - b.x : b.x - a.x)),
  );
}

/**
 * From the end of one row to the start of the next: out along the pins' height to the side of
 * the board (x), down the side and back in – clear of everything pinned, with rounded corners.
 */
export function dropPath(a: Point, b: Point, x: number, corner = 14): string {
  const n = (value: number) => value.toFixed(1);
  const out = x >= a.x ? 1 : -1;
  const back = x >= b.x ? 1 : -1;
  const down = b.y >= a.y ? 1 : -1;
  return [
    `M${n(a.x)} ${n(a.y)}`,
    `L${n(x - out * corner)} ${n(a.y)}`,
    `Q${n(x)} ${n(a.y)} ${n(x)} ${n(a.y + down * corner)}`,
    `L${n(x)} ${n(b.y - down * corner)}`,
    `Q${n(x)} ${n(b.y)} ${n(x - back * corner)} ${n(b.y)}`,
    `L${n(b.x)} ${n(b.y)}`,
  ].join(' ');
}

export interface ThreadSegment {
  /** The thread at rest. */
  rest: string;
  /** Where it swings to (threads along a row sway; those down a side hang still). */
  swing?: string;
}

/**
 * The red thread, piece by piece: along a row it hangs a little between two pins and sways;
 * from one row to the next it runs down the nearer side of the board (`sides`: the x of each).
 */
export function threadSegments(
  order: readonly Point[],
  sides: { left: number; right: number },
): ThreadSegment[] {
  const middle = (sides.left + sides.right) / 2;
  return order.slice(1).map((b, index) => {
    const a = order[index]!;
    if (Math.abs(b.y - a.y) <= rowSlack) {
      const sag = sagFor(a, b);
      return { rest: threadPath(a, b, sag), swing: threadPath(a, b, sag + 7) };
    }
    return { rest: dropPath(a, b, a.x >= middle ? sides.right : sides.left) };
  });
}

/**
 * Where each pin is on the board: the middle of every `[data-pin]`, measured from inside the
 * board's frame (its border), where the threads are drawn.
 */
export function pinPoints(board: Element): Point[] {
  const box = board.getBoundingClientRect();
  const left = box.left + board.clientLeft;
  const top = box.top + board.clientTop;
  return [...board.querySelectorAll('[data-pin]')].map((pin) => {
    const rect = pin.getBoundingClientRect();
    return { x: rect.left - left + rect.width / 2, y: rect.top - top + rect.height / 2 };
  });
}

/**
 * The red thread of the cork board, piece by piece; the pieces along a row sway a little, each
 * at its own pace (SVG animate, paused when the board is off the screen). Still when the page
 * should be still.
 */
function Threads({
  segments,
  size,
}: {
  segments: readonly ThreadSegment[];
  size: { width: number; height: number };
}) {
  const { still } = useLandingMotion();
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || still || typeof IntersectionObserver === 'undefined') return;
    if (typeof svg.pauseAnimations !== 'function') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) svg.unpauseAnimations();
      else svg.pauseAnimations();
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [still]);

  return (
    <svg
      ref={svgRef}
      className="threads"
      viewBox={`0 0 ${size.width} ${size.height}`}
      aria-hidden="true"
      focusable="false"
    >
      {segments.map(({ rest, swing }, index) => {
        return (
          <path key={rest} className="threads__line" d={rest}>
            {!still && swing && (
              <animate
                attributeName="d"
                values={`${rest};${swing};${rest}`}
                keyTimes="0;0.5;1"
                calcMode="spline"
                keySplines="0.45 0 0.55 1;0.45 0 0.55 1"
                dur={`${3.6 + (index % 4) * 0.55}s`}
                repeatCount="indefinite"
              />
            )}
          </path>
        );
      })}
    </svg>
  );
}

/**
 * A cork board leaning on the desk. What is pinned to it (anything with a `[data-pin]` inside)
 * is joined by one red thread, row by row like a snake; it is laid again whenever the board
 * changes size.
 */
export function CorkBoard({ children, className }: { children: ReactNode; className?: string }) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{
    segments: ThreadSegment[];
    width: number;
    height: number;
  }>({ segments: [], width: 0, height: 0 });

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const style = getComputedStyle(board);
      // The sides run down the middle of the board's padding, beside everything pinned.
      const sides = {
        left: parseFloat(style.paddingLeft) * 0.45,
        right: board.clientWidth - parseFloat(style.paddingRight) * 0.45,
      };
      setLayout({
        segments: threadSegments(snakeOrder(pinPoints(board)), sides),
        width: board.clientWidth,
        height: board.clientHeight,
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    schedule();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', schedule);
      return () => {
        cancelAnimationFrame(frame);
        window.removeEventListener('resize', schedule);
      };
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(board);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={boardRef}
      className={className ? `cork ${className}` : 'cork'}
      style={{ '--threads': layout.segments.length } as CSSProperties}
    >
      {layout.width > 0 && layout.segments.length > 0 && (
        <Threads segments={layout.segments} size={{ width: layout.width, height: layout.height }} />
      )}
      {children}
    </div>
  );
}
