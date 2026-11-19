import sharp from 'sharp';

/**
 * The sketch under a finished picture: its main lines, found in the picture itself, so the snail
 * can draw them first and colour the picture in after (only in the editor). The picture is made
 * and checked before; the lines are a performance of it, so the drawing always ends with the
 * picture that passed the checks.
 *
 * Edges are found on a small grey copy (Sobel, thinned to one pixel and kept where strong or
 * joined to strong ones, as Canny does), traced into lines, simplified (Ramer–Douglas–Peucker)
 * and put in the order a hand would draw them: long outlines first, each next line the nearest.
 * A cut-out's outline comes from its transparency, so its silhouette is always drawn.
 */

export interface SketchStroke {
  /** Points on a 0–100 grid of the picture's box, as text: "12.5,40 15,38.2". */
  points: string;
  brush: 'pencil';
  color: string;
  width: number;
}

export interface LineArtOptions {
  maxStrokes?: number;
  maxPoints?: number;
  /** The longest side of the copy the edges are found on, in px. */
  size?: number;
  color?: string;
}

interface Point {
  x: number;
  y: number;
}

const neighbours = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const;

/** Edge strength and direction of a grey image (Sobel). */
function sobel(grey: Float32Array, width: number, height: number) {
  const magnitude = new Float32Array(width * height);
  const angle = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const at = (dx: number, dy: number) => grey[(y + dy) * width + x + dx]!;
      const gx = -at(-1, -1) - 2 * at(-1, 0) - at(-1, 1) + at(1, -1) + 2 * at(1, 0) + at(1, 1);
      const gy = -at(-1, -1) - 2 * at(0, -1) - at(1, -1) + at(-1, 1) + 2 * at(0, 1) + at(1, 1);
      magnitude[y * width + x] = Math.hypot(gx, gy);
      angle[y * width + x] = Math.atan2(gy, gx);
    }
  }
  return { magnitude, angle };
}

/** Only the ridge of each edge: a pixel stays when it is stronger than its two neighbours across. */
function thin(magnitude: Float32Array, angle: Float32Array, width: number, height: number) {
  const out = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x;
      const value = magnitude[index]!;
      if (!value) continue;
      // The direction across the edge, rounded to one of four.
      const a = ((angle[index]! * 180) / Math.PI + 180) % 180;
      const [dx, dy] =
        a < 22.5 || a >= 157.5 ? [1, 0] : a < 67.5 ? [1, 1] : a < 112.5 ? [0, 1] : [-1, 1];
      const before = magnitude[(y - dy) * width + x - dx]!;
      const after = magnitude[(y + dy) * width + x + dx]!;
      if (value >= before && value >= after) out[index] = value;
    }
  }
  return out;
}

/**
 * Strong edges, and weaker ones joined to them (hysteresis). "Strong" is measured against the
 * strongest edge of the picture, so a clear shape counts however light it is; the faint texture
 * of a painting falls under it, and what is left of it is cut later by length.
 */
function keep(ridges: Float32Array, width: number, height: number): Uint8Array {
  const edges = new Uint8Array(width * height);
  let strongest = 0;
  for (const value of ridges) if (value > strongest) strongest = value;
  if (!strongest) return edges;
  const high = Math.max(strongest * 0.3, 40);
  const low = high * 0.5;
  const stack: number[] = [];
  for (let index = 0; index < ridges.length; index += 1) {
    if (ridges[index]! >= high) {
      edges[index] = 1;
      stack.push(index);
    }
  }
  while (stack.length) {
    const index = stack.pop()!;
    const x = index % width;
    const y = Math.floor(index / width);
    for (const [dx, dy] of neighbours) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const next = ny * width + nx;
      if (!edges[next] && ridges[next]! >= low) {
        edges[next] = 1;
        stack.push(next);
      }
    }
  }
  return edges;
}

/** Joins edge pixels into lines: each starts at an end where it can, and follows its neighbours. */
function trace(edges: Uint8Array, width: number, height: number, shortest: number): Point[][] {
  const seen = new Uint8Array(edges.length);
  const count = (index: number) => {
    const x = index % width;
    const y = Math.floor(index / width);
    let total = 0;
    for (const [dx, dy] of neighbours) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < width && ny < height && edges[ny * width + nx]) total += 1;
    }
    return total;
  };
  const starts: number[] = [];
  for (let index = 0; index < edges.length; index += 1) if (edges[index]) starts.push(index);
  // Ends first, so a line is followed from one end to the other, not from its middle.
  starts.sort((a, b) => Number(count(a) !== 1) - Number(count(b) !== 1));
  const lines: Point[][] = [];
  for (const start of starts) {
    if (seen[start]) continue;
    const line: Point[] = [];
    let current: number | null = start;
    while (current !== null) {
      seen[current] = 1;
      const x: number = current % width;
      const y: number = Math.floor(current / width);
      line.push({ x, y });
      let next: number | null = null;
      for (const [dx, dy] of neighbours) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const candidate = ny * width + nx;
        if (edges[candidate] && !seen[candidate]) {
          next = candidate;
          break;
        }
      }
      current = next;
    }
    if (line.length >= shortest) lines.push(line);
  }
  return lines;
}

/** Distance of a point from the segment a–b. */
function offset(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  if (!length) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

/** Fewer points along the same line (Ramer–Douglas–Peucker). */
export function simplify(points: readonly Point[], tolerance: number): Point[] {
  if (points.length < 3) return [...points];
  const first = points[0]!;
  const last = points[points.length - 1]!;
  let farthest = 0;
  let at = 0;
  for (let index = 1; index < points.length - 1; index += 1) {
    const distance = offset(points[index]!, first, last);
    if (distance > farthest) {
      farthest = distance;
      at = index;
    }
  }
  if (farthest <= tolerance) return [first, last];
  return [
    ...simplify(points.slice(0, at + 1), tolerance).slice(0, -1),
    ...simplify(points.slice(at), tolerance),
  ];
}

const lengthOf = (line: readonly Point[]) =>
  line.reduce(
    (sum, point, index) =>
      index ? sum + Math.hypot(point.x - line[index - 1]!.x, point.y - line[index - 1]!.y) : 0,
    0,
  );

/** The order a hand draws in: from the top left, each next line the one that starts nearest. */
export function drawingOrder(lines: readonly Point[][]): Point[][] {
  const left = [...lines];
  const ordered: Point[][] = [];
  let pen: Point = { x: 0, y: 0 };
  while (left.length) {
    let best = 0;
    let reverse = false;
    let nearest = Infinity;
    left.forEach((line, index) => {
      const start = Math.hypot(line[0]!.x - pen.x, line[0]!.y - pen.y);
      const end = Math.hypot(line[line.length - 1]!.x - pen.x, line[line.length - 1]!.y - pen.y);
      if (start < nearest) [nearest, best, reverse] = [start, index, false];
      if (end < nearest) [nearest, best, reverse] = [end, index, true];
    });
    const [line] = left.splice(best, 1);
    const next = reverse ? [...line!].reverse() : line!;
    ordered.push(next);
    pen = next[next.length - 1]!;
  }
  return ordered;
}

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * The sketch lines of a picture: at most `maxStrokes` lines of at most `maxPoints` points, on a
 * 0–100 grid of the picture's box, in drawing order. A plain picture with no edges has none.
 */
export async function lineArt(
  picture: Buffer,
  { maxStrokes = 90, maxPoints = 70, size = 256, color = '#3b342f' }: LineArtOptions = {},
): Promise<SketchStroke[]> {
  const meta = await sharp(picture).metadata();
  const scale = size / Math.max(meta.width ?? size, meta.height ?? size);
  const width = Math.max(8, Math.round((meta.width ?? size) * scale));
  const height = Math.max(8, Math.round((meta.height ?? size) * scale));
  const { data } = await sharp(picture)
    .resize(width, height, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  // Grey on white, with what is transparent counted as white: a cut-out's outline is an edge.
  const grey = new Float32Array(width * height);
  for (let index = 0; index < width * height; index += 1) {
    const alpha = data[index * 4 + 3]! / 255;
    const luma =
      0.299 * data[index * 4]! + 0.587 * data[index * 4 + 1]! + 0.114 * data[index * 4 + 2]!;
    grey[index] = luma * alpha + 255 * (1 - alpha);
  }
  const blurred = new Float32Array(grey.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      let weight = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
          sum += grey[ny * width + nx]! * w;
          weight += w;
        }
      }
      blurred[y * width + x] = sum / weight;
    }
  }
  const { magnitude, angle } = sobel(blurred, width, height);
  const edges = keep(thin(magnitude, angle, width, height), width, height);
  const lines = trace(edges, width, height, Math.max(6, Math.round(size / 40)));
  const longest = lines.sort((a, b) => lengthOf(b) - lengthOf(a)).slice(0, maxStrokes);
  return drawingOrder(longest).map((line) => {
    let points = simplify(line, 0.9);
    for (let tolerance = 1.5; points.length > maxPoints; tolerance *= 1.5)
      points = simplify(line, tolerance);
    return {
      points: points
        .map(
          (point) =>
            `${round((point.x / (width - 1)) * 100)},${round((point.y / (height - 1)) * 100)}`,
        )
        .join(' '),
      brush: 'pencil' as const,
      color,
      width: 0.6,
    };
  });
}
