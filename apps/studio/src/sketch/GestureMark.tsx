import { useEffect } from 'react';

/**
 * The stroke of a gesture, left on the sheet a moment with what it did (or that it was not a
 * gesture), then gone. Only for the eyes: the same words are announced.
 */
export function GestureMark({
  points,
  label,
  done,
  scale,
  width,
  height,
  onDone,
}: {
  points: readonly (readonly [number, number])[];
  label: string;
  /** Whether the stroke did something. */
  done: boolean;
  scale: number;
  width: number;
  height: number;
  onDone(): void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 1400);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  const last = points.at(-1) ?? [0, 0];

  return (
    <div className="sketch-gesture" data-done={done} aria-hidden="true">
      <svg
        className="sketch-gesture__stroke"
        width={width * scale}
        height={height * scale}
        viewBox={`0 0 ${width} ${height}`}
      >
        <polyline
          points={points.map(([x, y]) => `${x},${y}`).join(' ')}
          fill="none"
          strokeWidth={4 / scale}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="sketch-gesture__label"
        style={{ left: `${last[0] * scale}px`, top: `${last[1] * scale}px` }}
      >
        {label}
      </span>
    </div>
  );
}
