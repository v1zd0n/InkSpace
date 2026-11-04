import { describe, expect, it } from 'vitest';

import {
  altitudeAt,
  approachAngle,
  barrelRolls,
  catmullRom,
  createRoute,
  flightProgress,
  flightRoute,
  landing,
  maxBank,
  nearestAngle,
  poseAt,
  rollAt,
} from './flightPath';
import { trailPath } from './PaperPlane';

/** How far apart two angles are, the short way round (degrees). */
const apart = (a: number, b: number) => Math.abs(nearestAngle(a, b) - b);

describe('the flight of the paper plane', () => {
  it('draws a curve through its points', () => {
    const [a, b, c, d] = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 200, y: 100 },
      { x: 300, y: 100 },
    ];
    expect(catmullRom(a, b, c, d, 0)).toEqual(b);
    expect(catmullRom(a, b, c, d, 1)).toEqual(c);
  });

  it('starts where it lies and ends where it lands', () => {
    const route = flightRoute({ x: 700, y: 140 }, { x: 900, y: 760 }, 1440, 900);
    const first = poseAt(route, 0);
    const last = poseAt(route, 1);
    expect(first.x).toBeCloseTo(700);
    expect(first.y).toBeCloseTo(140);
    expect(last.x).toBeCloseTo(900);
    expect(last.y).toBeCloseTo(760);
    // Lying on the ruler and landed it is on the desk, flat.
    expect(first.altitude).toBe(0);
    expect(last.altitude).toBe(0);
    expect(last.roll).toBeCloseTo(0);
    expect(poseAt(route, 2)).toEqual(last);
    // Lying on the ruler it points forward, to the right and a little up, the way it takes off.
    expect(apart(first.heading, -45)).toBeLessThan(45);
  });

  it('points where it flies: right, down, left and up', () => {
    const square = createRoute([
      { x: 0, y: 0 },
      { x: 400, y: 0 },
      { x: 400, y: 400 },
      { x: 0, y: 400 },
      { x: 0, y: 0 },
    ]);
    const at = (x: number, y: number) => {
      let best = 0;
      let distance = Infinity;
      for (let step = 0; step <= 200; step += 1) {
        const pose = poseAt(square, step / 200);
        const away = Math.hypot(pose.x - x, pose.y - y);
        if (away < distance) {
          distance = away;
          best = step / 200;
        }
      }
      return poseAt(square, best).heading;
    };
    expect(apart(at(200, 0), 0)).toBeLessThan(12);
    // Turned down at the right: its nose points down, not on up.
    expect(apart(at(400, 200), 90)).toBeLessThan(12);
    expect(apart(at(200, 400), 180)).toBeLessThan(12);
    expect(apart(at(0, 200), 270)).toBeLessThan(12);
  });

  it('turns its heading smoothly, never jumping round', () => {
    const route = flightRoute({ x: 700, y: 140 }, { x: 900, y: 760 }, 1440, 900);
    for (let index = 1; index < route.samples.length; index += 1) {
      expect(
        Math.abs(route.samples[index]!.heading - route.samples[index - 1]!.heading),
      ).toBeLessThan(45);
    }
  });

  it('banks into a turn, the more the tighter, and not at all flying straight', () => {
    const straight = createRoute([
      { x: 0, y: 0 },
      { x: 500, y: 0 },
      { x: 1000, y: 0 },
    ]);
    // Away from the barrel rolls.
    expect(poseAt(straight, 0.5).roll).toBeCloseTo(0);
    const wide = createRoute([
      { x: 0, y: 0 },
      { x: 600, y: 0 },
      { x: 1000, y: 400 },
    ]);
    const tight = createRoute([
      { x: 0, y: 0 },
      { x: 300, y: 0 },
      { x: 320, y: 120 },
    ]);
    // Turning right (clockwise on the screen) banks one way, and further in the tighter turn.
    const wideBank = poseAt(wide, 0.62).roll;
    const tightBank = poseAt(tight, 0.62).roll;
    expect(wideBank).toBeGreaterThan(0);
    expect(tightBank).toBeGreaterThan(wideBank);
    expect(tightBank).toBeLessThanOrEqual(maxBank);
  });

  it('rolls all the way round in each barrel roll', () => {
    const [first, second] = barrelRolls;
    expect(rollAt(first.from)).toBe(0);
    expect(Math.abs(rollAt((first.from + first.to) / 2))).toBeCloseTo(180);
    expect(rollAt(first.to)).toBe(0);
    expect(Math.abs(rollAt((second.from + second.to) / 2))).toBeCloseTo(180);
    expect(rollAt(0.5)).toBe(0);
  });

  it('climbs from the ruler and comes down to land', () => {
    expect(altitudeAt(0)).toBe(0);
    expect(altitudeAt(1)).toBe(0);
    expect(altitudeAt(0.5)).toBeGreaterThan(0.6);
    expect(altitudeAt(0.95)).toBeLessThan(altitudeAt(0.85));
  });

  it('lands on the footer once it is well into the screen, and flies there with the scroll', () => {
    const page = { pageHeight: 10000, viewWidth: 1440, viewHeight: 900, size: 100 };
    const land = landing({ ...page, footerTop: 9900 });
    // The page cannot scroll past its end: it lands when the end is reached.
    expect(land.scroll).toBe(9100);
    expect(land.y).toBeGreaterThanOrEqual(9900);
    expect(land.x).toBeCloseTo(1440 * 0.68 - 50);
    // A tall footer: it lands before the end, with the footer in the lower part of the screen.
    const early = landing({ ...page, footerTop: 9000 });
    expect(early.scroll).toBeCloseTo(9000 - 900 * 0.78);

    expect(flightProgress(0, 9100)).toBe(0);
    expect(flightProgress(4550, 9100)).toBe(0.5);
    expect(flightProgress(9800, 9100)).toBe(1);
    expect(flightProgress(-40, 9100)).toBe(0);
    expect(flightProgress(10, 0)).toBe(1);
  });

  it('draws the pencil line over the stretch just flown, from the middle of the plane', () => {
    const route = createRoute([
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
    ]);
    const path = trailPath(route, 0.5, 0.1, 40);
    const points = path.slice(1).split(' L');
    expect(points).toHaveLength(19);
    expect(points[0]).toBe('440.0 40.0');
    expect(points.at(-1)).toBe('540.0 40.0');
    // At the very start there is nothing behind it yet.
    expect(new Set(trailPath(route, 0, 0.1, 0).slice(1).split(' L'))).toEqual(new Set(['0.0 0.0']));
  });

  it('turns the short way round', () => {
    expect(nearestAngle(350, 0)).toBe(-10);
    expect(nearestAngle(10, 720)).toBe(730);
    expect(approachAngle(350, 10, 0.5)).toBe(360);
    expect(approachAngle(0, 90, 1)).toBe(90);
  });
});
