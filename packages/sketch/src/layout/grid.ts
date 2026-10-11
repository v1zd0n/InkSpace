import { spaceScale, type SpaceStep } from '@ssb/schema';

import type { Box } from '../types.js';

/**
 * Spans on the 12-column grid for columns drawn side by side: each column's share of their
 * drawn widths, rounded so they add up to exactly 12 (largest remainders first), at least 1.
 * Three cards of the same width become 4 + 4 + 4, a picture twice as wide as its text 8 + 4.
 */
export function columnSpans(widths: readonly number[]): number[] {
  if (widths.length === 0) return [];
  const total = widths.reduce((sum, width) => sum + Math.max(width, 0), 0);
  const exact = widths.map((width) =>
    total > 0 ? (Math.max(width, 0) / total) * 12 : 12 / widths.length,
  );
  const spans = exact.map((value) => Math.max(1, Math.floor(value)));
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder);
  let missing = 12 - spans.reduce((sum, span) => sum + span, 0);
  for (const { index } of byRemainder) {
    if (missing <= 0) break;
    spans[index]! += 1;
    missing -= 1;
  }
  // More than 12 columns, or the minimum of 1 pushed the total over: the widest give way.
  while (spans.reduce((sum, span) => sum + span, 0) > 12) {
    const widest = spans.indexOf(Math.max(...spans));
    if (spans[widest]! <= 1) break;
    spans[widest]! -= 1;
  }
  return spans;
}

/**
 * How a box sits in its container: centred when both margins are about equal (and the box does
 * not fill the container), right when the right margin is clearly the smaller, else left.
 */
export function alignmentIn(box: Box, container: Box): 'left' | 'center' | 'right' {
  const left = box.x - container.x;
  const right = container.x + container.width - (box.x + box.width);
  if (box.width >= container.width * 0.8) return 'left';
  if (Math.abs(left - right) <= container.width * 0.1) return 'center';
  if (right < left * 0.5) return 'right';
  return 'left';
}

/** Pixels of each spacing token at the default unit (0.25 rem of 16 px). */
const tokenPixels = spaceScale.map((multiple) => multiple * 4);

/**
 * The spacing token nearest to a gap in sketch units. The sheet is as wide as a desktop page,
 * so one sketch unit is about one CSS pixel there.
 */
export function nearestSpaceToken(gap: number): `token:space-${SpaceStep}` {
  let best = 0;
  tokenPixels.forEach((pixels, index) => {
    if (Math.abs(pixels - gap) < Math.abs(tokenPixels[best]! - gap)) best = index;
  });
  return `token:space-${(best + 1) as SpaceStep}`;
}

/** A spacer for a large empty band between rows, or nothing for an ordinary one. */
export function spacerSize(gap: number): 'md' | 'lg' | 'xl' | null {
  if (gap < 120) return null;
  if (gap < 200) return 'md';
  if (gap < 300) return 'lg';
  return 'xl';
}
