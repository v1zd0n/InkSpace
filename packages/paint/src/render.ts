import type { Composite, PaintOp } from './types.js';

/**
 * The part of a canvas 2D context that painting uses. A real `CanvasRenderingContext2D` fits it;
 * the tests pass one that writes down every call.
 */
export interface PaintContext {
  save(): void;
  restore(): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
  arc(x: number, y: number, radius: number, start: number, end: number): void;
  stroke(): void;
  fill(): void;
  fillText(text: string, x: number, y: number): void;
  setLineDash(segments: number[]): void;
  lineWidth: number;
  lineCap: CanvasLineCapLike;
  lineJoin: CanvasLineJoinLike;
  strokeStyle: unknown;
  fillStyle: unknown;
  globalCompositeOperation: string;
  shadowColor: string;
  shadowBlur: number;
  font: string;
  textBaseline: string;
}

type CanvasLineCapLike = 'butt' | 'round' | 'square';
type CanvasLineJoinLike = 'bevel' | 'miter' | 'round';

function path(ctx: PaintContext, points: readonly { x: number; y: number }[], closed: boolean) {
  ctx.beginPath();
  const [first, ...rest] = points;
  if (!first) return;
  ctx.moveTo(first.x, first.y);
  // A click can give us a single point or several identical points.
  if (!closed && rest.every((point) => point.x === first.x && point.y === first.y)) {
    ctx.lineTo(first.x + 0.01, first.y);
  }
  for (const point of rest) ctx.lineTo(point.x, point.y);
  if (closed) ctx.closePath();
}

function blend(ctx: PaintContext, composite: Composite | undefined) {
  ctx.globalCompositeOperation = composite ?? 'source-over';
}

/** Draws paint instructions on a canvas, each in its own saved state. */
export function applyOps(ctx: PaintContext, ops: readonly PaintOp[]): void {
  for (const op of ops) {
    ctx.save();
    blend(ctx, op.composite);
    switch (op.kind) {
      case 'stroke':
        ctx.lineWidth = op.width;
        ctx.lineCap = op.cap;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = op.color;
        ctx.setLineDash(op.dash ?? []);
        if (op.glow) {
          ctx.shadowColor = op.glow.color;
          ctx.shadowBlur = op.glow.blur;
        }
        path(ctx, op.points, op.closed ?? false);
        ctx.stroke();
        break;
      case 'fill':
        ctx.fillStyle = op.color;
        path(ctx, op.points, true);
        ctx.fill();
        break;
      case 'dot':
        ctx.fillStyle = op.color;
        ctx.beginPath();
        ctx.arc(op.x, op.y, op.radius, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'text':
        ctx.fillStyle = op.color;
        ctx.font = `${op.size}px ${op.font}`;
        ctx.textBaseline = 'top';
        ctx.fillText(op.text, op.x, op.y);
        break;
    }
    ctx.restore();
  }
}

/** The same paint mirrored across the vertical middle of a painting `width` wide. */
export function mirrorOps(ops: readonly PaintOp[], width: number): PaintOp[] {
  const flip = (x: number) => width - x;
  return ops.map((op) => {
    switch (op.kind) {
      case 'stroke':
      case 'fill':
        return { ...op, points: op.points.map((point) => ({ x: flip(point.x), y: point.y })) };
      case 'dot':
        return { ...op, x: flip(op.x) };
      case 'text':
        // Text stays readable: the same words, placed at the mirrored spot.
        return { ...op, x: flip(op.x) - op.text.length * op.size * 0.55 };
    }
  });
}
