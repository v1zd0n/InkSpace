import { describe, expect, it } from 'vitest';

import { seededRandom } from './color.js';
import {
  curvePoints,
  fingerPoint,
  gestureOf,
  moodFromFace,
  OneEuroFilter,
  pinchDown,
  pinchPoint,
  pinchRatio,
  silence,
  smoothPoint,
  soundLevels,
  steadyMood,
  voiceBurst,
  voiceStroke,
} from './live.js';
import { Swarm, type SwarmInput } from './swarm.js';
import type { Point } from './types.js';

/** A hand of 21 points with the given fingers up (index, middle, ring, little). */
function hand(up: [boolean, boolean, boolean, boolean]): Point[] {
  const points: Point[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6 }));
  const fingers: [number, number][] = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];
  fingers.forEach(([tip, joint], index) => {
    points[joint] = { x: 0.5, y: 0.5 };
    points[tip] = { x: 0.5, y: up[index] ? 0.3 : 0.7 };
  });
  return points;
}

describe('the mood of a face', () => {
  it('reads a smile, a frown, surprise, anger and focus, and is neutral otherwise', () => {
    expect(moodFromFace({})).toBe('neutral');
    expect(
      moodFromFace({
        mouthSmileLeft: 0.8,
        mouthSmileRight: 0.8,
        cheekSquintLeft: 0.4,
        cheekSquintRight: 0.4,
      }),
    ).toBe('happy');
    expect(moodFromFace({ mouthFrownLeft: 0.3, mouthFrownRight: 0.3, browInnerUp: 0.4 })).toBe(
      'sad',
    );
    expect(
      moodFromFace({ jawOpen: 0.6, eyeWideLeft: 0.6, eyeWideRight: 0.6, browInnerUp: 0.5 }),
    ).toBe('surprised');
    expect(
      moodFromFace({
        browDownLeft: 0.6,
        browDownRight: 0.6,
        noseSneerLeft: 0.3,
        noseSneerRight: 0.3,
      }),
    ).toBe('angry');
    expect(moodFromFace({ eyeSquintLeft: 0.6, eyeSquintRight: 0.6 })).toBe('focused');
  });

  it('keeps the mood seen most often lately', () => {
    expect(steadyMood([])).toBe('neutral');
    expect(steadyMood(['happy', 'happy', 'sad', 'happy', 'sad'])).toBe('happy');
  });
});

describe('the hand', () => {
  it('knows an open hand, a fist, a peace sign and a pointing finger', () => {
    expect(gestureOf(hand([true, true, true, true]))).toBe('open');
    expect(gestureOf(hand([false, false, false, false]))).toBe('fist');
    expect(gestureOf(hand([true, true, false, false]))).toBe('peace');
    expect(gestureOf(hand([true, false, false, false]))).toBe('point');
    expect(gestureOf(hand([false, true, true, false]))).toBe('other');
    expect(gestureOf([])).toBe('none');
  });

  it('turns the mirrored camera picture around and reaches the edges of the painting', () => {
    const points = hand([true, false, false, false]);
    points[8] = { x: 0.1, y: 0.9 };
    expect(fingerPoint(points, { width: 1600, height: 900 })).toEqual({ x: 1600, y: 900 });
    points[8] = { x: 0.5, y: 0.5 };
    expect(fingerPoint(points, { width: 1600, height: 900 })).toEqual({ x: 800, y: 450 });
    expect(fingerPoint([], { width: 10, height: 10 })).toBeNull();
  });

  it('smooths a shaky hand', () => {
    expect(smoothPoint(null, { x: 10, y: 10 }, 0.6)).toEqual({ x: 10, y: 10 });
    expect(smoothPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, 0.6)).toEqual({ x: 4, y: 8 });
    expect(smoothPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, 0)).toEqual({ x: 10, y: 20 });
  });
});

describe('the voice', () => {
  it('measures low, middle and high sounds', () => {
    const bins = new Uint8Array(256);
    bins.fill(255, 0, 15);
    const levels = soundLevels(bins);
    expect(levels.bass).toBe(1);
    expect(levels.mid).toBe(0);
    expect(levels.total).toBeCloseTo(1 / 3);
    expect(soundLevels(new Uint8Array(0))).toEqual(silence);
  });

  it('paints thicker the louder it is, and nothing when quiet', () => {
    expect(voiceStroke(0.02, 10)).toBeNull();
    const soft = voiceStroke(0.1, 10)!;
    const loud = voiceStroke(0.5, 10)!;
    expect(loud.width).toBeGreaterThan(soft.width);
    expect(loud.alpha).toBeGreaterThan(soft.alpha);
    expect(loud.alpha).toBeLessThanOrEqual(1);
  });

  it('bursts once on a loud sound, and again only after a pause', () => {
    expect(voiceBurst(0.3, true)).toEqual({ burst: true, armed: false });
    expect(voiceBurst(0.3, false)).toEqual({ burst: false, armed: false });
    expect(voiceBurst(0.12, false)).toEqual({ burst: false, armed: false });
    expect(voiceBurst(0.02, false)).toEqual({ burst: false, armed: true });
  });
});

describe('the particle brush', () => {
  const input = (patch: Partial<SwarmInput> = {}): SwarmInput => ({
    anchor: { x: 500, y: 300 },
    mood: 'neutral',
    gesture: 'none',
    sound: silence,
    color: '#ff5a5a',
    size: 12,
    ...patch,
  });
  const bounds = { width: 1000, height: 600 };

  it('gathers around its anchor and takes its colour', () => {
    const swarm = new Swarm(40, { x: 100, y: 100 }, seededRandom(4));
    for (let frame = 0; frame < 120; frame += 1) swarm.step(input(), bounds);
    const centre = swarm.centre();
    expect(Math.hypot(centre.x - 500, centre.y - 300)).toBeLessThan(40);
    expect(swarm.particles[0]!.color.r).toBeGreaterThan(250);
    const dots = swarm.dots(input(), 1);
    expect(dots).toHaveLength(40);
    expect(dots[0]).toMatchObject({ kind: 'dot', radius: 3 });
  });

  it('draws tight with a fist and wide with an open hand', () => {
    const spread = (gesture: SwarmInput['gesture']) => {
      const swarm = new Swarm(40, { x: 500, y: 300 }, seededRandom(5));
      for (let frame = 0; frame < 120; frame += 1) swarm.step(input({ gesture }), bounds);
      const centre = swarm.centre();
      return (
        swarm.particles.reduce((sum, p) => sum + Math.hypot(p.x - centre.x, p.y - centre.y), 0) / 40
      );
    };
    expect(spread('fist')).toBeLessThan(spread('open') / 3);
  });

  it('falls when sad and stays on the painting', () => {
    const swarm = new Swarm(20, { x: 500, y: 300 }, seededRandom(6));
    for (let frame = 0; frame < 60; frame += 1) swarm.step(input({ mood: 'sad' }), bounds);
    expect(swarm.centre().y).toBeGreaterThan(300);
    for (let frame = 0; frame < 200; frame += 1)
      swarm.step(input({ mood: 'angry', anchor: { x: 0, y: 0 } }), bounds);
    expect(swarm.particles.every((p) => p.x >= 0 && p.y >= 0 && p.x <= 1000 && p.y <= 600)).toBe(
      true,
    );
  });
});

describe('drawing with a pinch', () => {
  /** A hand of 21 points, its size 0.2 (wrist to middle knuckle), thumb and index `gap` apart. */
  const hand = (gap: number) => {
    const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
    points[0] = { x: 0.5, y: 0.7 };
    points[9] = { x: 0.5, y: 0.5 };
    points[4] = { x: 0.4, y: 0.4 };
    points[8] = { x: 0.4 + gap, y: 0.4 };
    return points;
  };

  it('measures the pinch in sizes of the hand, near the camera or far from it', () => {
    expect(pinchRatio(hand(0.04))).toBeCloseTo(0.2);
    expect(pinchRatio(hand(0.2))).toBeCloseTo(1);
    expect(pinchRatio([])).toBeNull();
  });

  it('puts the pen down on a close pinch and lifts it only when the fingers are well apart', () => {
    expect(pinchDown(false, 0.4)).toBe(false);
    expect(pinchDown(false, 0.3)).toBe(true);
    // Between the two: it stays as it was, so a line does not break at the edge.
    expect(pinchDown(true, 0.4)).toBe(true);
    expect(pinchDown(true, 0.55)).toBe(false);
    expect(pinchDown(true, null)).toBe(false);
  });

  it('points between the thumb and the index finger, turned back from the mirror', () => {
    const point = pinchPoint(hand(0.2), { width: 1000, height: 1000 }, 0)!;
    expect(point.x).toBeCloseTo(500);
    expect(point.y).toBeCloseTo(400);
    // The middle of the camera's picture reaches the edges of the painting.
    expect(pinchPoint(hand(0.2), { width: 1000, height: 1000 }, 0.25)!.y).toBeCloseTo(300);
  });

  it('smooths a shaking point at rest and follows a fast one', () => {
    const steady = new OneEuroFilter(1, 0.02);
    steady.filter({ x: 100, y: 100 }, 0);
    const shaken = steady.filter({ x: 104, y: 100 }, 16);
    expect(shaken.x).toBeLessThan(101);
    const quick = new OneEuroFilter(1, 0.5);
    quick.filter({ x: 0, y: 0 }, 0);
    let point = { x: 0, y: 0 };
    for (let step = 1; step <= 10; step += 1)
      point = quick.filter({ x: step * 40, y: 0 }, step * 16);
    expect(point.x).toBeGreaterThan(300);
    quick.reset();
    expect(quick.filter({ x: 7, y: 7 }, 999)).toEqual({ x: 7, y: 7 });
  });

  it('bends the line through the middle point instead of making a corner', () => {
    const points = curvePoints({ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 0 }, 10);
    expect(points.at(-1)).toEqual({ x: 100, y: 0 });
    const top = Math.max(...points.map((point) => point.y));
    expect(top).toBeGreaterThan(20);
    expect(top).toBeLessThan(50);
  });
});
