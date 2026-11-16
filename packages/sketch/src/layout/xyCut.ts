import { unionBox } from '../geometry.js';
import type { Box } from '../types.js';

/**
 * The recursive XY-cut (Nagy and Seth, 1984), the classic way to read the layout of a printed
 * page, used here for a drawn one (A14):
 *
 * 1. Project all boxes onto the vertical axis. Where no box covers the axis there is an empty
 *    band: cut there. Each piece is a row.
 * 2. Inside each row, project onto the horizontal axis and cut at the empty bands: columns.
 * 3. Repeat inside every piece, switching direction, until a piece holds one box.
 *
 * Hand-drawn boxes touch and overlap a little, so overlaps up to `tolerance` units still count
 * as a gap. When a group cannot be cut either way (boxes really overlap), it stays a list in
 * reading order.
 */

export type CutNode<T> =
  | { kind: 'item'; item: T; box: Box }
  | { kind: 'rows' | 'columns'; children: CutNode<T>[]; box: Box };

type Axis = 'x' | 'y';

/** Groups along one axis: items whose spans overlap by more than `tolerance` stay together. */
export function splitAlong<T extends { box: Box }>(
  items: readonly T[],
  axis: Axis,
  tolerance: number,
): T[][] {
  const start = (item: T) => (axis === 'x' ? item.box.x : item.box.y);
  const end = (item: T) =>
    axis === 'x' ? item.box.x + item.box.width : item.box.y + item.box.height;
  const size = (item: T) => end(item) - start(item);
  const middle = (item: T) => start(item) + size(item) / 2;
  // A drawn title is a line a few units thick: it can never overlap another by `tolerance`.
  // Thin marks side by side (titles over three cards) share a row when their middles are close.
  const thin = (item: T) => size(item) < tolerance;
  const sorted = [...items].sort((a, b) => start(a) - start(b));
  const groups: T[][] = [];
  let groupStart = Infinity;
  let groupEnd = -Infinity;
  for (const item of sorted) {
    const current = groups[groups.length - 1];
    const besideThin =
      current !== undefined &&
      thin(item) &&
      current.every(thin) &&
      Math.abs(middle(item) - (groupStart + groupEnd) / 2) <= tolerance;
    if (current && (start(item) < groupEnd - tolerance || besideThin)) {
      current.push(item);
      groupStart = Math.min(groupStart, start(item));
      groupEnd = Math.max(groupEnd, end(item));
    } else {
      groups.push([item]);
      groupStart = start(item);
      groupEnd = end(item);
    }
  }
  return groups;
}

const boxOf = <T extends { box: Box }>(items: readonly T[]) =>
  items.map((item) => item.box).reduce(unionBox);

/** The XY-cut tree of the items, starting with rows (a page is read from top to bottom). */
export function xyCut<T extends { box: Box }>(
  items: readonly T[],
  direction: 'rows' | 'columns' = 'rows',
  tolerance = 12,
): CutNode<T> {
  if (items.length === 1) return { kind: 'item', item: items[0]!, box: items[0]!.box };
  const other = direction === 'rows' ? 'columns' : 'rows';
  const first = splitAlong(items, direction === 'rows' ? 'y' : 'x', tolerance);
  if (first.length > 1) {
    return {
      kind: direction,
      box: boxOf(items),
      children: first.map((group) => xyCut(group, other, tolerance)),
    };
  }
  const second = splitAlong(items, other === 'rows' ? 'y' : 'x', tolerance);
  if (second.length > 1) {
    return {
      kind: other,
      box: boxOf(items),
      children: second.map((group) => xyCut(group, direction, tolerance)),
    };
  }
  // Overlapping boxes: no cut is possible, so keep them in reading order.
  const ordered = [...items].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
  return {
    kind: 'rows',
    box: boxOf(items),
    children: ordered.map((item) => ({ kind: 'item' as const, item, box: item.box })),
  };
}
