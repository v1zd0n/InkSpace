import { describe, expect, it } from 'vitest';

import { seededRandom } from './color.js';
import {
  curvePoints,
  fingerPoint,
  gestureOf,
  handHint,
  type HandPoint,
  moodFromFace,
  OneEuroFilter,
  palmSize,
  pinchDown,
  pinchPoint,
  pinchRatio,
  pinchThresholdsFrom,
  vSign,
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

describe('a hand turned any way', () => {
  /** A hand with the given fingers stretched, turned by `angle` around the wrist. */
  function turned(up: [boolean, boolean, boolean, boolean], angle: number): HandPoint[] {
    const wrist = { x: 0.5, y: 0.6 };
    const turn = (x: number, y: number) => ({
      x: wrist.x + x * Math.cos(angle) - y * Math.sin(angle),
      y: wrist.y + x * Math.sin(angle) + y * Math.cos(angle),
    });
    const points: HandPoint[] = Array.from({ length: 21 }, () => turn(0, -0.05));
    points[0] = wrist;
    points[5] = turn(-0.06, -0.15);
    points[9] = turn(0, -0.16);
    points[17] = turn(0.08, -0.13);
    const fingers: [number, number, number][] = [
      [8, 6, -0.04],
      [12, 10, 0],
      [16, 14, 0.04],
      [20, 18, 0.08],
    ];
    fingers.forEach(([tip, joint, x], index) => {
      points[joint] = turn(x, -0.22);
      points[tip] = up[index] ? turn(x, -0.32) : turn(x, -0.14);
    });
    return points;
  }

  it('reads the same gesture upright, sideways and upside down', () => {
    for (const angle of [0, Math.PI / 2, -Math.PI / 2, Math.PI, 0.4]) {
      expect(gestureOf(turned([true, true, true, true], angle)), `${angle}`).toBe('open');
      expect(gestureOf(turned([false, false, false, false], angle)), `${angle}`).toBe('fist');
      expect(gestureOf(turned([true, true, false, false], angle)), `${angle}`).toBe('peace');
      expect(gestureOf(turned([true, false, false, false], angle)), `${angle}`).toBe('point');
    }
  });

  it('measures the hand by its palm, also tilted so that its length looks short', () => {
    const upright = turned([true, true, true, true], 0);
    expect(palmSize(upright)).toBeCloseTo(0.175, 2);
    // Tilted towards the camera: the length shrinks, the width does not.
    const tilted = upright.map((point) => ({ x: point.x, y: 0.6 + (point.y - 0.6) * 0.3 }));
    expect(palmSize(tilted)).toBeGreaterThan(0.15);
    expect(palmSize([])).toBeNull();
  });

  it('measures the pinch in depth too, when the camera gives it', () => {
    const points: HandPoint[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
    points[0] = { x: 0.5, y: 0.7 };
    points[4] = { x: 0.4, y: 0.4, z: 0 };
    points[8] = { x: 0.4, y: 0.4, z: 0.1 };
    expect(pinchRatio(points)).toBeCloseTo(0.5);
  });
});

describe('two fingers in a V', () => {
  /** Index and middle finger up, `spread` apart at the tips, the thumb `thumb` from the index. */
  const fingers = (spread: number, thumb: number): HandPoint[] => {
    const points: HandPoint[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.65 }));
    Object.assign(points, {
      0: { x: 0.5, y: 0.8 },
      5: { x: 0.45, y: 0.62 },
      6: { x: 0.46, y: 0.5 },
      8: { x: 0.48 - spread / 2, y: 0.35 },
      9: { x: 0.5, y: 0.6 },
      10: { x: 0.52, y: 0.5 },
      12: { x: 0.48 + spread / 2, y: 0.35 },
      14: { x: 0.56, y: 0.55 },
      16: { x: 0.55, y: 0.62 },
      17: { x: 0.58, y: 0.63 },
      18: { x: 0.6, y: 0.6 },
      20: { x: 0.58, y: 0.66 },
    });
    points[4] = { x: 0.48 - spread / 2 + thumb, y: 0.35 };
    return points;
  };

  it('is a clear V with the thumb away, not a pinch with the middle finger up', () => {
    expect(vSign(fingers(0.12, 0.2))).toBe(true);
    // The two fingers side by side: no V.
    expect(vSign(fingers(0.02, 0.2))).toBe(false);
    // The thumb at the index finger (a pinch): no V.
    expect(vSign(fingers(0.12, 0.01))).toBe(false);
    expect(vSign([])).toBe(false);
  });
});

describe('a pinch for one hand', () => {
  it('sets its edges between the fingers apart and pinched', () => {
    const edges = pinchThresholdsFrom(1, 0.1)!;
    expect(edges.close).toBeCloseTo(0.397);
    expect(edges.open).toBeCloseTo(0.55);
    expect(pinchDown(false, 0.38, edges)).toBe(true);
    expect(pinchDown(true, 0.5, edges)).toBe(true);
    expect(pinchDown(true, 0.6, edges)).toBe(false);
  });

  it('gives none when apart and pinched were not told apart', () => {
    expect(pinchThresholdsFrom(0.3, 0.25)).toBeNull();
    expect(pinchThresholdsFrom(0, 0)).toBeNull();
  });
});

describe('where the hand should be', () => {
  /** A hand of palm size `size` with its middle at (x, y). */
  const at = (x: number, y: number, size: number): HandPoint[] => {
    const points: HandPoint[] = Array.from({ length: 21 }, () => ({ x, y }));
    points[0] = { x, y: y + size / 2 };
    points[9] = { x, y: y - size / 2 };
    return points;
  };

  it('asks to come nearer, to go back, or to stay inside the picture', () => {
    expect(handHint(at(0.5, 0.5, 0.15))).toBeNull();
    expect(handHint(at(0.5, 0.5, 0.04))).toBe('far');
    expect(handHint(at(0.5, 0.5, 0.5))).toBe('near');
    expect(handHint(at(0.99, 0.5, 0.15))).toBe('edge');
    expect(handHint([])).toBeNull();
  });
});

describe('following a fast hand', () => {
  it('looks a little ahead while the hand moves fast, and not at all while it rests', () => {
    const filter = new OneEuroFilter(4, 0.5);
    expect(filter.predict(20)).toBeNull();
    for (let time = 0; time <= 200; time += 16) filter.filter({ x: time * 2, y: 100 }, time);
    const now = filter.filter({ x: 432, y: 100 }, 216);
    const ahead = filter.predict(20)!;
    expect(ahead.x).toBeGreaterThan(now.x);
    expect(ahead.x - now.x).toBeLessThanOrEqual(24);
    expect(ahead.y).toBeCloseTo(100);
    const still = new OneEuroFilter();
    still.filter({ x: 10, y: 10 }, 0);
    still.filter({ x: 10, y: 10 }, 16);
    expect(still.predict(20)).toEqual({ x: 10, y: 10 });
  });
});
