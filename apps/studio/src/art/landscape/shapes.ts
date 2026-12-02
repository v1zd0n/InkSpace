import type { Hex } from './colour';

/** A landscape is layers of flat shapes: data, so it is the same on a canvas and as SVG. */
export interface Stop {
  at: number;
  color: Hex;
  opacity?: number;
}
export type Fill =
  | Hex
  | { type: 'linear'; y1: number; y2: number; stops: readonly Stop[] }
  | { type: 'radial'; x: number; y: number; r: number; stops: readonly Stop[] };
export interface Shape {
  d: string;
  fill: Fill;
  opacity?: number;
  /** A ring: what is inside the inner line is left open. */
  ring?: boolean;
}
export interface Layer {
  width: number;
  height: number;
  shapes: Shape[];
}

export interface Point {
  x: number;
  y: number;
}

const n = (value: number) => value.toFixed(1);

export const rect = (x: number, y: number, w: number, h: number) =>
  `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;

export const circle = (x: number, y: number, r: number) =>
  `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;

export const ellipse = (x: number, y: number, rx: number, ry: number) =>
  `M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0Z`;

export const polygon = (points: readonly Point[]) =>
  points.map(({ x, y }, index) => `${index ? 'L' : 'M'}${n(x)} ${n(y)}`).join('') + 'Z';

/** A soft line through the points, left to right (each corner rounded to its neighbours). */
export function softLine(points: readonly Point[]): string {
  const [first] = points;
  if (!first) return '';
  let d = `M${n(first.x)} ${n(first.y)}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const [at, next] = [points[index]!, points[index + 1]!];
    d += `Q${n(at.x)} ${n(at.y)} ${n((at.x + next.x) / 2)} ${n((at.y + next.y) / 2)}`;
  }
  const last = points.at(-1)!;
  return `${d}L${n(last.x)} ${n(last.y)}`;
}

/** The land under a line, down to the bottom of the layer. */
export const under = (line: string, width: number, height: number) =>
  `${line}L${n(width)} ${n(height)}L0 ${n(height)}Z`;

/** A thin ribbon along the points (light on the edge of a hill, a wire, a path). */
export function ribbon(points: readonly Point[], thickness: number): string {
  const below = [...points].reverse().map(({ x, y }) => ({ x, y: y + thickness }));
  const back = softLine(below);
  return `${softLine(points)}L${back.slice(1)}Z`;
}
