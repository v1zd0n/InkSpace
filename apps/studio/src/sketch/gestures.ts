import type { BlockRegistry } from '@ssb/blocks';
import { type Block, findBlock, type Operation, type Page, walk } from '@ssb/schema';
import type { Recognizer } from '@ssb/sketch';

import { isUncertain } from '../editor/review/uncertain';

/** Where a block is on the site, in pixels of the page as wide as the sketch. */
export interface GestureBox {
  top: number;
  height: number;
  left: number;
  width: number;
}

type Point = readonly [x: number, y: number];

/** What a stroke drawn with the gesture tool asks for. */
export type Gesture =
  | { kind: 'remove'; id: string }
  | { kind: 'select'; id: string }
  | { kind: 'bigger'; id: string }
  | { kind: 'confirm'; id: string }
  | { kind: 'move'; id: string; to: Point };

const area = (box: GestureBox) => box.width * box.height;
const contains = (box: GestureBox, [x, y]: Point) =>
  x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;

function pathLength(points: readonly Point[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    length += Math.hypot(
      points[index]![0] - points[index - 1]![0],
      points[index]![1] - points[index - 1]![1],
    );
  }
  return length;
}

function bounds(points: readonly Point[]): GestureBox {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

/** How often the stroke turns back on itself, left–right or up–down (steps of at least 6 px). */
export function reversals(points: readonly Point[]): number {
  let count = 0;
  for (const axis of [0, 1] as const) {
    let direction = 0;
    let from = points[0]?.[axis] ?? 0;
    let turns = 0;
    for (const point of points) {
      const step = point[axis] - from;
      if (Math.abs(step) < 6) continue;
      const now = Math.sign(step);
      if (direction !== 0 && now !== direction) turns += 1;
      direction = now;
      from = point[axis];
    }
    count = Math.max(count, turns);
  }
  return count;
}

/** The smallest measured block a point is in. */
function blockAt(boxes: ReadonlyMap<string, GestureBox>, point: Point): string | null {
  let best: { id: string; size: number } | null = null;
  for (const [id, box] of boxes) {
    if (contains(box, point) && (!best || area(box) < best.size)) best = { id, size: area(box) };
  }
  return best?.id ?? null;
}

/**
 * What a stroke of the gesture tool means, from its shape and the blocks it is drawn over:
 *
 * - a scribble over a block removes it (four or more turns back);
 * - a loop around a block selects it (the biggest block it mostly encloses);
 * - a straight line under a heading makes the heading bigger;
 * - a check mark over a block the sketch was unsure about confirms it;
 * - a line from a block to somewhere else moves the block there.
 *
 * Null when the stroke is none of these.
 */
export function readGesture(
  points: readonly Point[],
  boxes: ReadonlyMap<string, GestureBox>,
  page: Page,
  recognizer: Pick<Recognizer, 'recognizeStrokes'>,
): Gesture | null {
  if (points.length < 2) return null;
  const length = pathLength(points);
  if (length < 30) return null;
  const first = points[0]!;
  const last = points.at(-1)!;
  const gap = Math.hypot(last[0] - first[0], last[1] - first[1]);
  const box = bounds(points);
  const kindOf = (id: string) => findBlock(page, id)?.block;

  // A scribble: back and forth over one block.
  if (reversals(points) >= 4) {
    const id = blockAt(boxes, [box.left + box.width / 2, box.top + box.height / 2]);
    if (id) return { kind: 'remove', id };
  }

  // A loop: it ends where it started and goes around something.
  if (length > 160 && gap < Math.max(40, Math.hypot(box.width, box.height) * 0.2)) {
    let best: { id: string; size: number } | null = null;
    for (const [id, target] of boxes) {
      const overlapWidth =
        Math.min(box.left + box.width, target.left + target.width) -
        Math.max(box.left, target.left);
      const overlapHeight =
        Math.min(box.top + box.height, target.top + target.height) - Math.max(box.top, target.top);
      const covered =
        overlapWidth > 0 && overlapHeight > 0 ? (overlapWidth * overlapHeight) / area(target) : 0;
      if (covered >= 0.7 && (!best || area(target) > best.size)) {
        best = { id, size: area(target) };
      }
    }
    if (best) return { kind: 'select', id: best.id };
  }

  // An underline: one straight, flat line just under a heading.
  const straight = length <= gap * 1.15;
  if (straight && box.height < box.width * 0.2 && box.width > 60) {
    const lineY = (first[1] + last[1]) / 2;
    for (const [id, target] of boxes) {
      const bottom = target.top + target.height;
      const overlap =
        Math.min(box.left + box.width, target.left + target.width) -
        Math.max(box.left, target.left);
      if (
        kindOf(id)?.type === 'heading' &&
        lineY >= bottom - 8 &&
        lineY <= bottom + 40 &&
        overlap >= Math.min(box.width, target.width) * 0.5
      ) {
        return { kind: 'bigger', id };
      }
    }
  }

  // A check mark over a block the sketch was not sure about.
  if (
    !straight &&
    recognizer.recognizeStrokes([points.map(([x, y]) => ({ x, y }))]).kind === 'check'
  ) {
    const id = blockAt(boxes, [box.left + box.width / 2, box.top + box.height / 2]);
    const block = id ? kindOf(id) : undefined;
    if (id && block && isUncertain(block)) {
      return { kind: 'confirm', id };
    }
  }

  // A line from a block to somewhere else.
  const from = blockAt(boxes, first);
  if (from && gap > 80 && !contains(boxes.get(from)!, last)) {
    return { kind: 'move', id: from, to: last };
  }
  return null;
}

const middle = (box: GestureBox) => box.top + box.height / 2;

/** Whether `inner` is `outer` or inside it. */
function within(page: Page, inner: string, outer: string): boolean {
  if (inner === outer) return true;
  let found = false;
  const start = findBlock(page, outer)?.block;
  if (start) walk(start, (block) => void (block.id === inner && (found = true)));
  return found;
}

/**
 * Where a block goes when a line takes it to `to`: into the section that point is in, among its
 * blocks by height (when the section may hold it); else between the page's own blocks, under the
 * menu and above the footer. Null when it fits nowhere there.
 */
export function moveOperation(
  page: Page,
  registry: Pick<BlockRegistry, 'canContain'>,
  id: string,
  to: Point,
  boxes: ReadonlyMap<string, GestureBox>,
): Operation | null {
  const moved = findBlock(page, id)?.block;
  if (!moved) return null;
  const indexIn = (parent: Block) => {
    const others = parent.children.filter((child) => child.id !== id);
    const below = others.findIndex((child) => {
      const box = boxes.get(child.id);
      return box !== undefined && middle(box) >= to[1];
    });
    return { others, index: below === -1 ? others.length : below };
  };

  const host = page.root.children.find((child) => {
    const box = boxes.get(child.id);
    return (
      child.type === 'section' &&
      box !== undefined &&
      to[1] >= box.top &&
      to[1] <= box.top + box.height &&
      !within(page, child.id, id)
    );
  });
  if (host && registry.canContain(host.type, moved.type)) {
    return { type: 'move', id, newParentId: host.id, index: indexIn(host).index };
  }
  if (!registry.canContain(page.root.type, moved.type)) return null;
  const { others, index } = indexIn(page.root);
  const leadingMenus = others.findIndex((child) => child.type !== 'navigation');
  const firstFooter = others.findIndex((child) => child.type === 'footer');
  let at = Math.max(index, leadingMenus === -1 ? others.length : leadingMenus);
  if (firstFooter !== -1 && moved.type !== 'footer') at = Math.min(at, firstFooter);
  return { type: 'move', id, newParentId: page.root.id, index: at };
}

/** The heading one level bigger, or null when it may not grow (h1 is taken, or it is h1). */
export function biggerHeading(page: Page, id: string): Operation | null {
  const heading = findBlock(page, id)?.block;
  const level = heading?.props.level;
  if (heading?.type !== 'heading' || typeof level !== 'number' || level <= 1) return null;
  if (level === 2) {
    let otherH1 = false;
    walk(page.root, (block) => {
      if (block.type === 'heading' && block.id !== id && block.props.level === 1) otherH1 = true;
    });
    if (otherH1) return null;
  }
  return { type: 'updateProps', id, patch: { level: level - 1 } };
}
