import { describe, expect, it } from 'vitest';

import { pickHands } from './liveSource';

/** A hand of 21 points with its wrist at (x, y). */
const handAt = (x: number, y: number) => Array.from({ length: 21 }, () => ({ x, y, z: 0 }));

describe('pickHands', () => {
  it('keeps painting with the hand nearest to where it was, whatever order the camera gives', () => {
    const left = handAt(0.2, 0.5);
    const right = handAt(0.8, 0.5);
    expect(pickHands([left, right], { x: 0.75, y: 0.5 })).toEqual({ main: right, other: left });
    expect(pickHands([right, left], { x: 0.25, y: 0.5 })).toEqual({ main: left, other: right });
  });

  it('takes the first hand when there is nothing to follow, and none without hands', () => {
    const one = handAt(0.4, 0.4);
    const two = handAt(0.6, 0.4);
    expect(pickHands([one, two], null)).toEqual({ main: one, other: two });
    expect(pickHands([one], { x: 0.9, y: 0.9 })).toEqual({ main: one, other: null });
    expect(pickHands([], null)).toEqual({ main: null, other: null });
  });
});
