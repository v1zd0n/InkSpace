import { type LineKind, lineOps, type ShapeKind, shapePoints } from '@ssb/paint';

const toPath = (points: readonly { x: number; y: number }[], closed: boolean) =>
  points
    .map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(' ') + (closed ? ' Z' : '');

/**
 * A small picture of a shape or a line, drawn with the same geometry the painting uses, so the
 * button shows exactly what the tool draws. Decoration: the button says it in words.
 */
export function PaintGlyph({ shape, line }: { shape?: ShapeKind; line?: LineKind }) {
  let d = '';
  let dash: string | undefined;
  if (shape) {
    d = toPath(shapePoints(shape, { x: 3, y: 4 }, { x: 21, y: 20 }), true);
  } else if (line) {
    const ops = lineOps(
      line,
      { x: 2, y: 12 },
      { x: 22, y: 12 },
      { color: '#000000', size: 2, opacity: 1 },
    );
    d = ops.map((op) => (op.kind === 'stroke' ? toPath(op.points, false) : '')).join(' ');
    if (line === 'dashed') dash = '4 3';
  }
  return (
    <svg className="paint-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dash}
      />
    </svg>
  );
}
