import { overlapArea } from '../geometry.js';
import type { Box } from '../types.js';

/**
 * Relations between shapes on the sheet (A13). They are kept simple so they read like words:
 * "the X is inside the box", "the title is above the picture", "the two cards are the same size".
 */

const area = (box: Box) => Math.max(box.width, 0) * Math.max(box.height, 0);

/** `inner` lies inside `outer`: at least 90 % of its area, and it is the smaller one. */
export function isInside(inner: Box, outer: Box): boolean {
  const own = area(inner);
  if (own === 0) {
    // A flat shape (a straight line) is inside when its ends are.
    return (
      inner.x >= outer.x &&
      inner.y >= outer.y &&
      inner.x + inner.width <= outer.x + outer.width &&
      inner.y + inner.height <= outer.y + outer.height &&
      area(outer) > 0
    );
  }
  return own < area(outer) && overlapArea(inner, outer) / own >= 0.9;
}

/** They share some area, but neither is inside the other. */
export function overlaps(a: Box, b: Box): boolean {
  return overlapArea(a, b) > 0 && !isInside(a, b) && !isInside(b, a);
}

/** `a` ends above where `b` starts (with a little slack for hand drawing). */
export function isAbove(a: Box, b: Box, slack = 10): boolean {
  return a.y + a.height <= b.y + slack;
}

/** `a` ends left of where `b` starts. */
export function isLeftOf(a: Box, b: Box, slack = 10): boolean {
  return a.x + a.width <= b.x + slack;
}

/** Their spans along one axis overlap (they are in the same row or the same column). */
export function sharesSpan(a: Box, b: Box, axis: 'x' | 'y'): boolean {
  if (axis === 'x') return Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x);
  return Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y);
}

/** Lined up: their left edges, centres or right edges (or tops, middles, bottoms) match. */
export function isAligned(a: Box, b: Box, axis: 'x' | 'y', tolerance = 20): boolean {
  const edges = (box: Box) =>
    axis === 'x'
      ? [box.x, box.x + box.width / 2, box.x + box.width]
      : [box.y, box.y + box.height / 2, box.y + box.height];
  const [a1, a2, a3] = edges(a);
  const [b1, b2, b3] = edges(b);
  return (
    Math.abs(a1! - b1!) <= tolerance ||
    Math.abs(a2! - b2!) <= tolerance ||
    Math.abs(a3! - b3!) <= tolerance
  );
}

/** About the same size: width and height within 15 % of each other. */
export function isSameSize(a: Box, b: Box, tolerance = 0.15): boolean {
  const close = (p: number, q: number) => Math.abs(p - q) <= tolerance * Math.max(p, q, 1);
  return close(a.width, b.width) && close(a.height, b.height);
}

/** Straight distance between the nearest edges (0 when they touch or overlap). */
export function gapBetween(a: Box, b: Box): number {
  const dx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
  const dy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
  return Math.hypot(dx, dy);
}
