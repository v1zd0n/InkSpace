import type { Stroke } from '@ssb/sketch';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createPacer,
  fitsInEvent,
  ignoresOffer,
  inOrder,
  isPolite,
  layerOrder,
  readEvent,
  type RoomEvent,
  SharedSketch,
  StepLog,
} from './index.js';

const stroke = (id: string, time: number): Stroke => ({
  id,
  pointer: 'mouse',
  points: [
    [10, 10, time, 0.5],
    [20, 20, time + 10, 0.5],
  ],
});

afterEach(() => {
  vi.useRealTimers();
});

describe('room events', () => {
  it('takes the events of the room and leaves out what is not one', () => {
    const step: RoomEvent = {
      t: 'step',
      surface: 'paint',
      seq: 0,
      change: {
        kind: 'paint-ops',
        ops: [
          {
            kind: 'stroke',
            points: [
              { x: 1, y: 2 },
              { x: 3, y: 4 },
            ],
            width: 4,
            color: 'rgba(0,0,0,1)',
            cap: 'round',
          },
        ],
      },
    };
    expect(readEvent(step)).toEqual(step);
    expect(readEvent({ t: 'live', surface: 'sketch', cursor: { x: 1, y: 1 } })).not.toBeNull();
    expect(
      readEvent({ t: 'step', surface: 'paint', seq: -1, change: { kind: 'paint-clear' } }),
    ).toBeNull();
    expect(readEvent({ t: 'nonsense' })).toBeNull();
    // A stroke with a point far off is not drawn.
    expect(
      readEvent({
        t: 'live',
        surface: 'paint',
        cursor: null,
        ops: [{ kind: 'dot', x: 1e9, y: 0, radius: 2, color: 'red' }],
      }),
    ).toBeNull();
  });

  it('knows when an event is too big to send as it is', () => {
    const small: RoomEvent = { t: 'caption', text: 'Здравей', final: true };
    expect(fitsInEvent(small)).toBe(true);
    const points = Array.from({ length: 4000 }, (_, index) => ({ x: index, y: index }));
    const big: RoomEvent = {
      t: 'step',
      surface: 'paint',
      seq: 1,
      change: {
        kind: 'paint-ops',
        ops: Array.from({ length: 5 }, () => ({
          kind: 'stroke' as const,
          points,
          width: 2,
          color: '#000000',
          cap: 'round' as const,
        })),
      },
    };
    expect(fitsInEvent(big)).toBe(false);
  });
});

describe('createPacer', () => {
  it('sends the newest cursor and all the drawing at a steady pace, and nothing when idle', () => {
    vi.useFakeTimers();
    const send = vi.fn();
    const pacer = createPacer<string, number>({ interval: 66, send });

    pacer.push({ cursor: 1, ops: ['a'] });
    pacer.push({ cursor: 2, ops: ['b'] });
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(66);
    expect(send).toHaveBeenCalledWith({ cursor: 2, ops: ['a', 'b'] });

    vi.advanceTimersByTime(500);
    expect(send).toHaveBeenCalledOnce();

    pacer.push({ ops: ['c'] });
    pacer.flush();
    expect(send).toHaveBeenLastCalledWith({ cursor: 2, ops: ['c'] });
    pacer.push({ cursor: null });
    pacer.stop();
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('StepLog', () => {
  it('takes each person’s steps in order, once, and notices a gap', () => {
    const log = new StepLog();
    expect(log.take('ana', 'paint', 0)).toBe('next');
    expect(log.take('ana', 'paint', 0)).toBe('seen');
    expect(log.take('ana', 'paint', 2)).toBe('gap');
    expect(log.take('ana', 'paint', 1)).toBe('next');
    expect(log.take('ana', 'sketch', 0)).toBe('next');
    expect(log.next('boris', 'paint')).toBe(0);
    log.startAfter('boris', 'paint', 7);
    expect(log.take('boris', 'paint', 7)).toBe('seen');
    expect(log.take('boris', 'paint', 8)).toBe('next');
  });

  it('orders steps by author and count', () => {
    const steps = [
      { author: 'b', surface: 'paint' as const, seq: 1 },
      { author: 'a', surface: 'paint' as const, seq: 1 },
      { author: 'b', surface: 'paint' as const, seq: 0 },
      { author: 'a', surface: 'paint' as const, seq: 0 },
    ];
    expect(inOrder(steps).map((step) => `${step.author}${step.seq}`)).toEqual([
      'a0',
      'a1',
      'b0',
      'b1',
    ]);
  });
});

describe('SharedSketch', () => {
  it('ends the same whatever order different people’s steps come in', () => {
    const ana = [
      { kind: 'sketch-add' as const, strokes: [stroke('s1', 100)] },
      { kind: 'sketch-remove' as const, ids: ['s1'] },
      { kind: 'sketch-add' as const, strokes: [stroke('s3', 200)] },
      {
        kind: 'sketch-shapes' as const,
        shapes: [{ id: 'p1', kind: 'text' as const, x: 0, y: 50, width: 100, height: 20 }],
      },
    ];
    const boris = [
      { kind: 'sketch-add' as const, strokes: [stroke('s2', 50)] },
      {
        kind: 'sketch-shapes' as const,
        shapes: [{ id: 'h1', kind: 'heading' as const, x: 0, y: 0, width: 100, height: 40 }],
      },
    ];
    const one = new SharedSketch();
    for (const change of ana) one.apply('ana', change);
    for (const change of boris) one.apply('boris', change);
    const other = new SharedSketch();
    for (const change of boris) other.apply('boris', change);
    for (const change of ana) other.apply('ana', change);

    expect(one.strokeList().map((item) => item.id)).toEqual(['s2', 's3']);
    expect(other.strokeList()).toEqual(one.strokeList());
    expect(one.shapeList().map((item) => item.id)).toEqual(['p1', 'h1']);
    expect(other.shapeList()).toEqual(one.shapeList());
    expect(one.authorOf('s3')).toBe('ana');
    expect(one.authorOf('h1')).toBe('boris');
    expect(one.authorOf('s1')).toBeNull();
    expect(one.countsByAuthor()).toEqual(
      new Map([
        ['ana', 2],
        ['boris', 2],
      ]),
    );
  });

  it('brings a stroke back when its author redoes it, and never changes someone else’s', () => {
    const sketch = new SharedSketch();
    sketch.apply('ana', { kind: 'sketch-add', strokes: [stroke('s1', 1)] });
    sketch.apply('ana', { kind: 'sketch-remove', ids: ['s1'] });
    expect(sketch.apply('ana', { kind: 'sketch-add', strokes: [stroke('s1', 1)] })).toBe(true);
    expect(sketch.apply('boris', { kind: 'sketch-remove', ids: ['s1'] })).toBe(false);
    expect(sketch.apply('boris', { kind: 'sketch-add', strokes: [stroke('s1', 9)] })).toBe(false);
    expect(sketch.strokeList()).toEqual([stroke('s1', 1)]);
    // A moved shape keeps its place among the shapes.
    const box = { id: 'b1', kind: 'box' as const, x: 0, y: 0, width: 10, height: 10 };
    sketch.apply('ana', { kind: 'sketch-shapes', shapes: [box] });
    sketch.apply('ana', { kind: 'sketch-shapes', shapes: [{ ...box, id: 'b2' }] });
    sketch.apply('ana', { kind: 'sketch-shapes', shapes: [{ ...box, x: 50 }] });
    expect(sketch.shapeList().map((item) => [item.id, item.x])).toEqual([
      ['b1', 50],
      ['b2', 0],
    ]);
    expect(sketch.apply('ana', { kind: 'paint-clear' })).toBe(false);
  });

  it('lets the owner take away anyone’s, and gives each person’s part', () => {
    const sketch = new SharedSketch('owner');
    sketch.apply('ana', { kind: 'sketch-add', strokes: [stroke('a1', 1)] });
    sketch.apply('owner', { kind: 'sketch-add', strokes: [stroke('o1', 2)] });
    expect(sketch.partOf('ana', true).strokes.map((item) => item.id)).toEqual(['a1']);
    expect(sketch.partOf('ana', false).strokes.map((item) => item.id)).toEqual(['o1']);
    expect(sketch.apply('ana', { kind: 'sketch-remove', ids: ['o1'] })).toBe(false);
    expect(sketch.apply('owner', { kind: 'sketch-remove', ids: ['a1', 'o1'] })).toBe(true);
    expect(sketch.strokeList()).toEqual([]);
  });
});

describe('people of a room', () => {
  it('stacks the layers: the owner first, then the guests in the order they came', () => {
    expect(
      layerOrder([
        { id: 'c', role: 'guest', joinedAt: '2026-11-01T10:05:00Z' },
        { id: 'b', role: 'guest', joinedAt: '2026-11-01T10:01:00Z' },
        { id: 'z', role: 'owner', joinedAt: '2026-11-01T10:00:00Z' },
        { id: 'd', role: 'guest', joinedAt: null },
      ]),
    ).toEqual(['z', 'b', 'c']);
  });

  it('settles who keeps an offer when both make one at once', () => {
    expect(isPolite('a', 'b')).toBe(true);
    expect(isPolite('b', 'a')).toBe(false);
    const collision = {
      type: 'offer' as const,
      makingOffer: true,
      signalingState: 'have-local-offer',
      settingRemoteAnswer: false,
    };
    expect(ignoresOffer({ ...collision, polite: false })).toBe(true);
    expect(ignoresOffer({ ...collision, polite: true })).toBe(false);
    expect(
      ignoresOffer({
        type: 'offer',
        polite: false,
        makingOffer: false,
        signalingState: 'stable',
        settingRemoteAnswer: false,
      }),
    ).toBe(false);
  });
});
