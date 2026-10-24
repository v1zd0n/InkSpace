import type { Sketch } from '@ssb/sketch';

type Strokes = readonly (readonly { x: number; y: number }[])[];

/** The bounding box of all points, with a margin, as an SVG viewBox. */
export function viewBoxOf(strokes: Strokes, margin = 10): string {
  const points = strokes.flat();
  if (points.length === 0) return '0 0 100 100';
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const left = Math.min(...xs) - margin;
  const top = Math.min(...ys) - margin;
  const width = Math.max(Math.max(...xs) - Math.min(...xs) + margin * 2, 1);
  const height = Math.max(Math.max(...ys) - Math.min(...ys) + margin * 2, 1);
  return `${left} ${top} ${width} ${height}`;
}

/**
 * A drawing as a picture: strokes as lines, palette shapes as boxes. `label` says in words what
 * it is, since a screen reader cannot look at it.
 */
export function SketchPreview({
  strokes,
  sketch,
  label,
}: {
  strokes?: Strokes;
  sketch?: Sketch;
  label: string;
}) {
  const lines: Strokes =
    strokes ?? sketch?.strokes.map((stroke) => stroke.points.map(([x, y]) => ({ x, y }))) ?? [];
  const viewBox = sketch ? `0 0 ${sketch.width} ${sketch.height}` : viewBoxOf(lines);
  return (
    <svg className="sketch-preview" viewBox={viewBox} role="img" aria-label={label}>
      {sketch?.shapes.map((shape) => (
        <rect
          key={shape.id}
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          fill="none"
          stroke="currentColor"
          strokeDasharray="8 6"
          strokeWidth={4}
        />
      ))}
      {lines.map((points, index) => (
        <polyline
          key={index}
          points={points.map((point) => `${point.x},${point.y}`).join(' ')}
          fill="none"
          stroke="currentColor"
          strokeWidth={sketch ? 5 : 3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
