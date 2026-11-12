import { describe, expect, it } from 'vitest';

import {
  closedWheel,
  holdToOpen,
  openingProgress,
  slotAt,
  slotPoint,
  stepWheel,
  type WheelInput,
  wheelChoices,
  wheelRadius,
} from './colourWheel';

const centre = { x: 100, y: 100 };
const input = (patch: Partial<WheelInput> = {}): WheelInput => ({
  gesture: 'peace',
  point: centre,
  pinched: false,
  time: 0,
  count: 10,
  radius: 50,
  ...patch,
});

describe('the wheel of colours', () => {
  it('offers up to eight colours, then a thicker and a thinner brush', () => {
    const choices = wheelChoices(['#FF0000', '#ff0000', '#00ff00']);
    expect(choices).toEqual([
      { kind: 'colour', colour: '#ff0000' },
      { kind: 'colour', colour: '#00ff00' },
      { kind: 'size', step: 1 },
      { kind: 'size', step: -1 },
    ]);
    expect(wheelChoices(Array.from({ length: 12 }, (_, i) => `#0000${i}0`))).toHaveLength(10);
    expect(wheelRadius({ width: 1000, height: 500 })).toBe(70);
    expect(wheelRadius({ width: 100, height: 100 })).toBe(40);
  });

  it('places the choices around the middle, the first on top, and finds the one pointed at', () => {
    const top = slotPoint(centre, 0, 4, 50);
    expect(top.x).toBeCloseTo(100);
    expect(top.y).toBeCloseTo(50);
    expect(slotAt(centre, { x: 100, y: 40 }, 4, 50)).toBe(0);
    expect(slotAt(centre, { x: 160, y: 100 }, 4, 50)).toBe(1);
    expect(slotAt(centre, { x: 100, y: 160 }, 4, 50)).toBe(2);
    expect(slotAt(centre, { x: 40, y: 100 }, 4, 50)).toBe(3);
    // Near the middle: none.
    expect(slotAt(centre, { x: 105, y: 100 }, 4, 50)).toBeNull();
  });

  it('opens after two fingers are held up long enough', () => {
    let step = stepWheel(closedWheel, input());
    expect(step.state.phase).toBe('opening');
    expect(openingProgress(step.state, holdToOpen / 2)).toBeCloseTo(0.5);
    step = stepWheel(step.state, input({ time: holdToOpen / 2 }));
    expect(step.state.phase).toBe('opening');
    step = stepWheel(step.state, input({ time: holdToOpen }));
    expect(step.opened).toBe(true);
    expect(step.state.phase).toBe('open');
    expect(openingProgress(step.state, 0)).toBe(1);
  });

  it('stops opening when the fingers change or the hand goes', () => {
    const opening = stepWheel(closedWheel, input()).state;
    expect(stepWheel(opening, input({ gesture: 'point', time: 100 })).state).toBe(closedWheel);
    expect(stepWheel(opening, input({ point: null, time: 100 })).state).toBe(closedWheel);
  });

  it('chooses with a pinch on a choice, and closes with an open hand', () => {
    const open = { phase: 'open' as const, since: 0, centre, hovered: null };
    const hover = stepWheel(open, input({ gesture: 'point', point: { x: 100, y: 40 } }));
    expect(hover.state.hovered).toBe(0);
    const chosen = stepWheel(
      hover.state,
      input({ gesture: 'point', point: { x: 100, y: 40 }, pinched: true }),
    );
    expect(chosen.chosen).toBe(0);
    expect(chosen.state).toBe(closedWheel);
    // A pinch in the middle chooses nothing.
    expect(stepWheel(open, input({ gesture: 'point', pinched: true })).chosen).toBeUndefined();
    const closed = stepWheel(open, input({ gesture: 'open' }));
    expect(closed.closed).toBe(true);
    // An open wheel waits while the hand is out of the camera.
    expect(stepWheel(open, input({ point: null })).state).toBe(open);
  });
});
