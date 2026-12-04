import 'fake-indexeddb/auto';

import {
  type Drawing,
  hitDrawing,
  type PaintAction,
  type PaintOp,
  parsePoints,
  type Point,
  seededRandom,
  silence,
} from '@ssb/paint';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installFakeCanvas } from '../../test/fakeCanvas';
import { usePaintBridge } from '../drawings/paintBridge';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import type { LiveOverlay, PaintOptions } from '../PaintEngine';
import { paintingStorage } from '../paintingStorage';
import {
  type LiveCanvas,
  LiveDriver,
  type LiveSettings,
  pinchSizes,
  sizeFromPinch,
  stopHold,
} from './liveDriver';
import type { LiveReading, LiveSource } from './liveSource';
import { setLiveSourceFactory } from './useLiveTools';
import { useVoiceStore } from '../../editor/voice/voiceStore';

const options = (tool: PaintOptions['tool']): PaintOptions => ({
  tool,
  brush: 'pen',
  line: 'straight',
  shape: 'circle',
  filled: false,
  paint: { color: '#2a2522', size: 10, opacity: 1 },
  symmetry: false,
  font: 'serif',
});

/** A painting that writes down what the live tools do to it. */
function fakeCanvas(tool: PaintOptions['tool']) {
  const log = {
    painted: [] as PaintOp[][],
    strokes: [] as [Point, Point][],
    erased: [] as [Point, Point][],
    commits: [] as PaintAction[],
    overlay: {} as LiveOverlay,
  };
  const canvas: LiveCanvas = {
    width: 1000,
    height: 500,
    options: options(tool),
    pointer: { point: null, down: false },
    cursor: null,
    penDown: false,
    setOverlay: (overlay) => (log.overlay = overlay),
    paintLive: (ops) => log.painted.push(ops),
    brushLive: (from, to) => log.strokes.push([from, to]),
    eraseLive: (from, to) => log.erased.push([from, to]),
    commitLive: (action) => log.commits.push(action),
  };
  return { canvas, log };
}

/** A hand with the index finger at (x, y) of the camera picture, with the other fingers up or down. */
function hand(x: number, y: number, open: boolean): Point[] {
  const points: Point[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6 }));
  for (const [tip, joint] of [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ] as const) {
    points[joint] = { x: 0.5, y: 0.5 };
    points[tip] = { x: 0.5, y: tip === 8 || open ? 0.3 : 0.7 };
  }
  points[8] = { x, y: Math.min(y, 0.45) };
  return points;
}

/** A hand of size 0.2 with the index finger at (x, y), the thumb touching it or well apart. */
function pinchHand(x: number, y: number, pinched: boolean): Point[] {
  const points = hand(x, y, false);
  points[0] = { x: 0.5, y: 0.8 };
  points[9] = { x: 0.5, y: 0.6 };
  points[4] = pinched ? { x: x + 0.01, y: Math.min(y, 0.45) } : { x: x + 0.2, y: 0.5 };
  return points;
}

/** Two fingers held up in a clear V, the thumb folded away (palm size 0.2). */
function vHand(): Point[] {
  const points: Point[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.65 }));
  Object.assign(points, {
    0: { x: 0.5, y: 0.8 },
    4: { x: 0.6, y: 0.6 },
    5: { x: 0.45, y: 0.62 },
    6: { x: 0.42, y: 0.5 },
    8: { x: 0.38, y: 0.35 },
    9: { x: 0.5, y: 0.6 },
    10: { x: 0.53, y: 0.5 },
    12: { x: 0.58, y: 0.35 },
    14: { x: 0.56, y: 0.55 },
    16: { x: 0.55, y: 0.62 },
    17: { x: 0.58, y: 0.63 },
    18: { x: 0.6, y: 0.6 },
    20: { x: 0.58, y: 0.66 },
  });
  return points;
}

/** A pinch with the middle finger loosely up, as a relaxed hand holds it. */
function pinchWithMiddleUp(x: number, y: number): Point[] {
  const points = pinchHand(x, y, true);
  points[10] = { x: 0.52, y: 0.5 };
  points[12] = { x: 0.53, y: 0.3 };
  return points;
}

const reading = (patch: Partial<LiveReading> = {}): LiveReading => ({
  hand: null,
  gesture: 'none',
  mood: 'neutral',
  sound: silence,
  ...patch,
});
const settings: LiveSettings = {
  handPaused: false,
  handMode: 'point',
  reach: 0.1,
  smoothing: 0,
  voiceMode: 'paint',
};

describe('the live tools, frame by frame', () => {
  it('draws with the pointing finger and lifts the pen for an open hand, each seen twice', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const point = (x: number) => reading({ hand: hand(x, 0.4, false), gesture: 'point' });
    // One frame is not enough to put the pen down (a flicker of the gesture draws nothing).
    driver.frame(canvas, point(0.5), settings, false, 0);
    expect(log.strokes).toHaveLength(0);
    driver.frame(canvas, point(0.45), settings, false, 16);
    driver.frame(canvas, point(0.4), settings, false, 32);
    driver.frame(canvas, point(0.35), settings, false, 48);
    expect(log.strokes.length).toBeGreaterThan(2);
    // Mirrored: the hand going left in the camera's picture goes right on the painting.
    expect(log.strokes.at(-1)![1].x).toBeGreaterThan(log.strokes[0]![0].x);
    expect(log.overlay.ring?.active).toBe(true);

    const open = reading({ hand: hand(0.35, 0.4, true), gesture: 'open' });
    driver.frame(canvas, open, settings, false, 64);
    expect(log.commits).toHaveLength(0);
    const report = driver.frame(canvas, open, settings, false, 80);
    expect(report.painting).toBe(false);
    expect(log.commits).toEqual([{ tool: 'brush', style: 'pen', color: '#2a2522' }]);
    expect(log.overlay.ring?.active).toBe(false);

    // Lifted with the button too.
    const before = log.strokes.length;
    driver.frame(canvas, point(0.3), { ...settings, handPaused: true }, false, 96);
    driver.frame(canvas, point(0.3), { ...settings, handPaused: true }, false, 112);
    expect(log.strokes).toHaveLength(before);
  });

  it('draws while the thumb and the index finger pinch, in a round line', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const pinching = { ...settings, handMode: 'pinch' as const };
    const at = (x: number, y: number, pinched: boolean) =>
      reading({ hand: pinchHand(x, y, pinched), gesture: 'point' });

    const apart = driver.frame(canvas, at(0.5, 0.4, false), pinching, false, 0);
    expect(apart.pinch).toBeGreaterThan(0.5);
    expect(apart.painting).toBe(false);
    expect(log.strokes).toHaveLength(0);

    driver.frame(canvas, at(0.5, 0.4, true), pinching, false, 16);
    driver.frame(canvas, at(0.45, 0.35, true), pinching, false, 32);
    driver.frame(canvas, at(0.4, 0.4, true), pinching, false, 48);
    // A corner of three readings becomes many short pieces of one curve.
    expect(log.strokes.length).toBeGreaterThan(4);
    expect(log.overlay.ring?.active).toBe(true);

    driver.frame(canvas, at(0.4, 0.4, false), pinching, false, 64);
    expect(log.commits).toEqual([{ tool: 'brush', style: 'pen', color: '#2a2522' }]);
    // The pen up, the ring is wider while the fingers are apart.
    expect(log.overlay.ring?.active).toBe(false);
    expect(log.overlay.ring!.size).toBeGreaterThan(10);
  });

  it('keeps the line when the camera loses the hand for a moment, and ends it after longer', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const pinching = { ...settings, handMode: 'pinch' as const };
    const at = (x: number) => reading({ hand: pinchHand(x, 0.4, true), gesture: 'point' });
    driver.frame(canvas, at(0.5), pinching, false, 0);
    driver.frame(canvas, at(0.48), pinching, false, 16);
    const lost = driver.frame(canvas, reading(), pinching, false, 120);
    expect(lost.painting).toBe(true);
    expect(lost.handVisible).toBe(true);
    expect(log.commits).toHaveLength(0);
    const before = log.strokes.length;
    driver.frame(canvas, at(0.44), pinching, false, 150);
    expect(log.strokes.length).toBeGreaterThan(before);
    expect(log.commits).toHaveLength(0);
    // Gone for longer: the line ends as one step.
    driver.frame(canvas, reading(), pinching, false, 400);
    expect(log.commits).toHaveLength(1);
  });

  it('shows the ring in the colour of the brush, so the hand sees what it will paint', () => {
    const { canvas, log } = fakeCanvas('hand');
    canvas.options = { ...canvas.options, paint: { ...canvas.options.paint, color: '#2f5bc4' } };
    const driver = new LiveDriver(seededRandom(1));
    const open = reading({ hand: hand(0.5, 0.4, true), gesture: 'open' });
    driver.frame(canvas, open, settings, false, 0);
    expect(log.overlay.ring?.color).toBe('#2f5bc4');
  });

  it('opens the wheel of colours with two fingers held up, and chooses with a pinch', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const pinching = { ...settings, handMode: 'pinch' as const };
    const peace = reading({ hand: vHand(), gesture: 'peace' });
    expect(driver.frame(canvas, peace, pinching, false, 0).wheel).toBe('opening');
    expect(log.overlay.wheel?.progress).toBe(0);
    driver.frame(canvas, peace, pinching, false, 400);
    expect(log.overlay.wheel?.progress).toBeCloseTo(0.5);
    expect(driver.frame(canvas, peace, pinching, false, 850).wheel).toBe('open');
    expect(log.overlay.wheel?.choices).toHaveLength(10);

    // Pointing up, at the first colour, and pinching chooses it.
    const up = (pinched: boolean, time: number) =>
      driver.frame(
        canvas,
        reading({ hand: pinchHand(0.39, 0.2, pinched), gesture: 'point' }),
        pinching,
        false,
        time,
      );
    for (let time = 860; time < 1000; time += 16) up(false, time);
    expect(log.overlay.wheel?.hovered).toBe(0);
    const chosen = up(true, 1000);
    expect(chosen.chosen).toEqual({ kind: 'colour', colour: '#2a2522' });
    expect(chosen.wheel).toBe('closed');
    // The pinch that chose does not paint: the fingers part first.
    up(true, 1016);
    up(true, 1032);
    expect(log.strokes).toHaveLength(0);
    up(false, 1048);
    up(true, 1064);
    up(true, 1080);
    expect(log.strokes.length).toBeGreaterThan(0);
  });

  it('closes the wheel with an open hand, and two fingers do not paint when pointing', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const peace = reading({ hand: vHand(), gesture: 'peace' });
    driver.frame(canvas, peace, settings, false, 0);
    driver.frame(canvas, peace, settings, false, 900);
    expect(log.strokes).toHaveLength(0);
    const open = reading({ hand: hand(0.5, 0.4, true), gesture: 'open' });
    expect(driver.frame(canvas, open, settings, false, 716).wheel).toBe('closed');
    expect(log.overlay.wheel).toBeUndefined();
  });

  it('paints with a pinch with the middle finger loosely up, and never opens the wheel', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const pinching = { ...settings, handMode: 'pinch' as const };
    // MediaPipe reads this hand as "peace": it is still a pinch that paints.
    for (let time = 0; time <= 1200; time += 16) {
      const report = driver.frame(
        canvas,
        reading({ hand: pinchWithMiddleUp(0.5 - time / 10000, 0.4), gesture: 'peace' }),
        pinching,
        false,
        time,
      );
      expect(report.wheel, `${time}`).toBe('closed');
    }
    expect(log.strokes.length).toBeGreaterThan(20);
    expect(log.overlay.wheel).toBeUndefined();
  });

  it('paints with the finger when the middle finger is loosely up too', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const loose = (x: number) => {
      const points = hand(x, 0.4, false);
      points[12] = { x: 0.52, y: 0.3 };
      return reading({ hand: points, gesture: 'peace' });
    };
    for (let time = 0; time <= 1200; time += 16) {
      expect(driver.frame(canvas, loose(0.5 - time / 10000), settings, false, time).wheel).toBe(
        'closed',
      );
    }
    expect(log.strokes.length).toBeGreaterThan(20);
  });

  it('does not open the wheel while a line is being painted, and lets a pinch cancel it', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const pinching = { ...settings, handMode: 'pinch' as const };
    driver.frame(
      canvas,
      reading({ hand: pinchHand(0.5, 0.4, true), gesture: 'point' }),
      pinching,
      false,
      0,
    );
    driver.frame(
      canvas,
      reading({ hand: pinchHand(0.48, 0.4, true), gesture: 'point' }),
      pinching,
      false,
      16,
    );
    // Two fingers up while the pen is still down: no wheel.
    expect(
      driver.frame(canvas, reading({ hand: vHand(), gesture: 'peace' }), pinching, false, 32).wheel,
    ).toBe('closed');
    // Opening, then a pinch: painting wins at once.
    driver.frame(canvas, reading({ hand: vHand(), gesture: 'peace' }), pinching, false, 200);
    expect(
      driver.frame(canvas, reading({ hand: vHand(), gesture: 'peace' }), pinching, false, 300)
        .wheel,
    ).toBe('opening');
    const before = log.strokes.length;
    driver.frame(
      canvas,
      reading({ hand: pinchHand(0.5, 0.4, true), gesture: 'point' }),
      pinching,
      false,
      316,
    );
    const report = driver.frame(
      canvas,
      reading({ hand: pinchHand(0.45, 0.4, true), gesture: 'point' }),
      pinching,
      false,
      332,
    );
    expect(report.wheel).toBe('closed');
    expect(log.strokes.length).toBeGreaterThan(before);
  });

  it('takes a drawing with the pinch, carries it and lets it go as one step', () => {
    const { canvas, log } = fakeCanvas('hand');
    const rocket: Drawing = {
      id: 'r1',
      name: 'Ракета',
      style: { kind: 'outline' },
      box: { x: 300, y: 50, width: 400, height: 300 },
      rotation: 0,
      strokes: [{ points: parsePoints('10,10 90,90'), brush: 'pen', color: '#2a2522', width: 2 }],
    };
    const held: Drawing[] = [];
    const selected: (string | null)[] = [];
    let commits = 0;
    canvas.drawingAt = (point) => hitDrawing([rocket], point);
    canvas.selectDrawing = (id) => selected.push(id);
    canvas.previewDrawing = (drawing) => held.push(drawing);
    canvas.commitDrawing = () => (commits += 1);
    const driver = new LiveDriver(seededRandom(1));
    const pinching = { ...settings, handMode: 'pinch' as const };
    const at = (x: number, pinched: boolean) =>
      reading({ hand: pinchHand(x, 0.4, pinched), gesture: 'point' });

    // The pinch closes over the rocket: the hand takes it instead of painting.
    driver.frame(canvas, at(0.5, false), pinching, false, 0);
    const taken = driver.frame(canvas, at(0.5, true), pinching, false, 16);
    expect(taken.holding).toBe('Ракета');
    expect(selected).toEqual(['r1']);
    driver.frame(canvas, at(0.4, true), pinching, false, 32);
    driver.frame(canvas, at(0.3, true), pinching, false, 48);
    expect(log.strokes).toHaveLength(0);
    // Mirrored: the hand going left in the camera's picture carries it right.
    expect(held.at(-1)!.box.x).toBeGreaterThan(rocket.box.x);

    const dropped = driver.frame(canvas, at(0.3, false), pinching, false, 64);
    expect(dropped.holding).toBeNull();
    expect(commits).toBe(1);
    expect(log.commits).toEqual([]);
  });

  it('keeps a swarm of particles around the pressed pointer, in the colour of the mood', () => {
    const { canvas, log } = fakeCanvas('particles');
    const driver = new LiveDriver(seededRandom(2));
    driver.frame(canvas, reading(), settings, true);
    expect(log.painted).toHaveLength(0);

    canvas.pointer = { point: { x: 300, y: 200 }, down: true };
    for (let frame = 0; frame < 5; frame += 1)
      driver.frame(canvas, reading({ mood: 'happy' }), settings, true);
    expect(log.painted).toHaveLength(5);
    expect(log.overlay.particles?.length).toBe(48);
    const lastDots = log.painted.at(-1)!;
    expect(lastDots.every((op) => op.kind === 'dot')).toBe(true);

    canvas.pointer = { point: { x: 300, y: 200 }, down: false };
    driver.frame(canvas, reading({ mood: 'happy' }), settings, true);
    expect(log.commits).toEqual([{ tool: 'particles', color: '#2a2522' }]);
    expect(LiveDriver.colour(canvas.options, 'happy', true)).toBe('#ffd45a');
    expect(LiveDriver.colour(canvas.options, 'happy', false)).toBe('#2a2522');
    expect(LiveDriver.colour(canvas.options, 'neutral', true)).toBe('#2a2522');
  });

  it('paints with the voice where the cursor is, thicker when louder, one step per phrase', () => {
    const { canvas, log } = fakeCanvas('voice');
    const driver = new LiveDriver(seededRandom(3));
    canvas.cursor = { x: 100, y: 100 };
    const voice = (total: number) =>
      reading({ sound: { bass: total, mid: total, treble: total, total } });
    driver.frame(canvas, voice(0.2), settings, false);
    canvas.cursor = { x: 140, y: 100 };
    driver.frame(canvas, voice(0.5), settings, false);
    const [soft, loud] = log.painted.map((ops) => ops[0]);
    expect(soft?.kind === 'stroke' && loud?.kind === 'stroke' && loud.width > soft.width).toBe(
      true,
    );
    driver.frame(canvas, voice(0.01), settings, false);
    expect(log.commits).toHaveLength(1);

    // A loud sound bursts, once until it is quiet again.
    driver.frame(canvas, voice(0.4), { ...settings, voiceMode: 'burst' }, false);
    driver.frame(canvas, voice(0.4), { ...settings, voiceMode: 'burst' }, false);
    expect(log.commits.filter((action) => action.tool === 'burst')).toHaveLength(1);
  });

  it('keeps what was being painted when it stops', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(4));
    const point = reading({ hand: hand(0.5, 0.4, false), gesture: 'point' });
    driver.frame(canvas, point, settings, false, 0);
    driver.frame(canvas, point, settings, false, 16);
    driver.finish(canvas);
    expect(log.commits).toHaveLength(1);
    expect(log.overlay).toEqual({});
  });
});

/** A camera and microphone that read what the test says. */
function fakeSource(next: () => LiveReading, problem: 'denied' | null = null): LiveSource {
  return {
    startCamera: () => Promise.resolve(problem),
    stopCamera: () => undefined,
    startMicrophone: () => Promise.resolve(problem),
    stopMicrophone: () => undefined,
    read: () => next(),
    dispose: () => undefined,
  };
}

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('the hand erases and sets the size', () => {
  const pinching = { ...settings, handMode: 'pinch' as const };
  const at = (x: number, pinched: boolean) =>
    reading({ hand: pinchHand(x, 0.4, pinched), gesture: 'point' });

  it("erases with the hand's eraser, as one erasing step", () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const erasing = { ...pinching, handErase: true };
    driver.frame(canvas, at(0.5, true), erasing, false, 0);
    driver.frame(canvas, at(0.45, true), erasing, false, 16);
    driver.frame(canvas, at(0.4, true), erasing, false, 32);
    expect(log.erased.length).toBeGreaterThan(1);
    expect(log.strokes).toHaveLength(0);
    driver.frame(canvas, at(0.4, false), erasing, false, 48);
    expect(log.commits).toEqual([{ tool: 'erase' }]);
  });

  it('gives a bigger brush the further apart the thumb and the index finger are', () => {
    expect(sizeFromPinch(0)).toBe(pinchSizes.smallest);
    expect(sizeFromPinch(5)).toBe(pinchSizes.biggest);
    expect(sizeFromPinch(0.4)).toBeLessThan(sizeFromPinch(0.8));
  });

  it('sets the size with one hand without painting, until the other hand says stop', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const sizing = { ...pinching, sizing: true };
    const wide = driver.frame(canvas, at(0.5, false), sizing, false, 0);
    const narrow = driver.frame(canvas, at(0.5, true), sizing, false, 16);
    expect(wide.size).toBeGreaterThan(narrow.size!);
    expect(narrow.otherHand).toBe(false);
    expect(log.strokes).toHaveLength(0);
    expect(log.overlay.ring?.size).toBe(narrow.size! / 2);
    // The other hand shows an open palm: the size set before it stays, and after a moment it is
    // kept.
    const stop = reading({
      hand: pinchHand(0.5, 0.4, true),
      gesture: 'point',
      other: { hand: pinchHand(0.2, 0.4, false), gesture: 'open' },
    });
    const opening = driver.frame(canvas, stop, sizing, false, 32);
    expect(opening.otherHand).toBe(true);
    expect(opening.size).toBeUndefined();
    expect(opening.sizingDone).toBeUndefined();
    const done = driver.frame(canvas, stop, sizing, false, 32 + stopHold);
    expect(done.sizingDone).toBe(true);
    expect(log.commits).toHaveLength(0);
  });

  it('does not stop when the hand that sets the size opens, nor for a moment of the other', () => {
    const { canvas } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    const sizing = { ...pinching, sizing: true };
    // The same hand opening only makes the brush bigger.
    const open = reading({ hand: pinchHand(0.5, 0.4, false), gesture: 'open' });
    driver.frame(canvas, at(0.5, true), sizing, false, 0);
    expect(driver.frame(canvas, open, sizing, false, 16).size).toBeDefined();
    expect(driver.frame(canvas, open, sizing, false, 16 + stopHold * 2).sizingDone).toBeUndefined();
    // The other hand opens only for a moment: the size goes on.
    const stop = reading({
      hand: pinchHand(0.5, 0.4, true),
      gesture: 'point',
      other: { hand: pinchHand(0.2, 0.4, false), gesture: 'open' },
    });
    driver.frame(canvas, stop, sizing, false, 2000);
    expect(driver.frame(canvas, at(0.5, true), sizing, false, 2100).size).toBeDefined();
    expect(driver.frame(canvas, stop, sizing, false, 2200).sizingDone).toBeUndefined();
  });
});

describe('the camera and voice panel', () => {
  let undo: () => void = () => undefined;
  let uninstall: () => void = () => undefined;
  beforeEach(async () => {
    uninstall = installFakeCanvas();
    for (const item of await paintingStorage.list('demo-blog'))
      await paintingStorage.remove('demo-blog', item.id);
  });
  afterEach(() => {
    undo();
    uninstall();
  });

  it('turns the camera on, says what it sees, and paints with the hand', async () => {
    let current = reading({ hand: pinchHand(0.5, 0.4, true), gesture: 'point', mood: 'happy' });
    undo = setLiveSourceFactory(() => fakeSource(() => current));
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=paint');
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });

    await user.click(screen.getByRole('button', { name: 'Ръка и глас' }));
    await user.click(screen.getByRole('radio', { name: 'Ръка' }));
    const panel = screen.getByRole('complementary', { name: 'Ръка и глас' });
    expect(within(panel).getByText(/Щипнете палеца и показалеца/)).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Включи камерата' }));
    await waitFor(() => expect(liveText()).toMatch(/Камерата е включена|Виждам ръката ви/));
    const camera = screen.getByRole('region', { name: 'Камера и глас' });
    await waitFor(() => expect(within(camera).getByText('радост')).toBeInTheDocument());
    expect(within(panel).getByText('щипка – рисува')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Изключи камерата' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    current = reading({ hand: pinchHand(0.4, 0.4, false), gesture: 'open' });
    await waitFor(() =>
      expect(document.querySelector('.paint-desk .sketch-summary')?.textContent).toMatch(/1 щрих/),
    );

    await user.click(within(panel).getByRole('button', { name: 'Изключи камерата' }));
    await waitFor(() => expect(liveText()).toBe('Камерата е изключена.'));
  });

  it('ticks off the first steps, sets the pinch for the hand, and takes paint commands', async () => {
    let current = reading({ hand: pinchHand(0.5, 0.4, false), gesture: 'point' });
    undo = setLiveSourceFactory(() => fakeSource(() => current));
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=paint');
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
    await user.click(screen.getByRole('button', { name: 'Ръка и глас' }));
    await user.click(screen.getByRole('radio', { name: 'Ръка' }));
    const panel = screen.getByRole('complementary', { name: 'Ръка и глас' });
    await user.click(within(panel).getByText('Настройки на ръката'));
    expect(within(panel).getByRole('button', { name: 'Настрой щипването' })).toBeDisabled();
    expect(within(panel).getByText('Гласови команди при рисуване')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Включи камерата' }));

    // The first steps: each ticked off in words once it is seen.
    const steps = await within(panel).findByRole('region', { name: 'Първи стъпки с ръката' });
    const step = (name: RegExp) => within(steps).getByText(name).closest('li')!;
    await waitFor(() => expect(step(/Покажете ръка/)).toHaveTextContent('готово'));
    expect(step(/Щипнете/)).toHaveTextContent('предстои');
    current = reading({ hand: pinchHand(0.5, 0.4, true), gesture: 'point' });
    await waitFor(() => expect(step(/Щипнете/)).toHaveTextContent('готово'));
    current = reading({ hand: pinchHand(0.5, 0.4, false), gesture: 'point' });
    await waitFor(() => expect(step(/Разтворете/)).toHaveTextContent('готово'));
    await waitFor(() => expect(liveText()).toMatch(/знаете основното/));

    // The pinch for this hand: apart, then pinched, a moment each.
    current = reading({ hand: pinchHand(0.5, 0.4, false), gesture: 'point' });
    await user.click(within(panel).getByRole('button', { name: 'Настрой щипването' }));
    await waitFor(() => expect(liveText()).toMatch(/Разтворете палеца/));
    await waitFor(() => expect(liveText()).toMatch(/Сега щипнете/), { timeout: 4000 });
    current = reading({ hand: pinchHand(0.5, 0.4, true), gesture: 'point' });
    await waitFor(() => expect(liveText()).toMatch(/настроено за вашата ръка/), { timeout: 4000 });
    expect(within(panel).getByRole('button', { name: 'Настрой щипването отново' })).toBeEnabled();
    await user.click(within(panel).getByRole('button', { name: 'Обичайното щипване' }));
    await waitFor(() => expect(liveText()).toBe('Щипването е обичайното.'));

    // A paint command (as the voice runs it) changes the brush and says so.
    const run = usePaintBridge.getState().runPaintCommand!;
    let said = '';
    act(() => {
      said = run({ kind: 'colour', colour: '#1d4ed8' });
    });
    expect(said).toBe('Цвят: синьо.');
    act(() => {
      said = run({ kind: 'describe' });
    });
    expect(said).toMatch(/^Цвят: синьо, четка:/);
  }, 15000);

  it('says when the camera is not allowed', async () => {
    undo = setLiveSourceFactory(() => fakeSource(() => reading(), 'denied'));
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=paint');
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
    await user.click(screen.getByRole('button', { name: 'Ръка и глас' }));
    await user.click(screen.getByRole('radio', { name: 'Ръка' }));
    const panel = screen.getByRole('complementary', { name: 'Ръка и глас' });
    await user.click(within(panel).getByRole('button', { name: 'Включи камерата' }));
    await waitFor(() => expect(liveText()).toBe('Нямам разрешение за камерата.'));
    expect(within(panel).getByText('Нямам разрешение за камерата.')).toBeInTheDocument();
  });

  it('sets the size by how high the voice is, and the colour by the mood of the face', async () => {
    let current = reading();
    undo = setLiveSourceFactory(() => fakeSource(() => current));
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=paint');
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
    await user.click(screen.getByRole('button', { name: 'Ръка и глас' }));
    const section = screen.getByRole('complementary', { name: 'Ръка и глас' });
    // The size and the colour are in "Рисунка", folded away beside it.
    const size = () =>
      (screen.getByRole('slider', { name: 'Размер', hidden: true }) as HTMLInputElement).value;
    const colour = () =>
      (screen.getByLabelText(/^Цвят #/, { selector: 'input' }) as HTMLInputElement).value;

    // A deep voice: the thickest brush; a high one: the thinnest. The microphone comes on.
    await user.click(within(section).getByRole('switch', { name: 'Размерът следва гласа' }));
    await waitFor(() => expect(liveText()).toMatch(/Микрофонът е включен/));
    current = reading({ sound: { bass: 0.3, mid: 0.3, treble: 0.3, total: 0.3 }, pitch: 90 });
    await waitFor(() => expect(size()).toBe('60'));
    current = reading({ sound: { bass: 0.3, mid: 0.3, treble: 0.3, total: 0.3 }, pitch: 450 });
    await waitFor(() => expect(Number(size())).toBeLessThan(20));
    // Silence keeps the size there is.
    const kept = size();
    current = reading({ pitch: null });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(size()).toBe(kept);

    // The mood of the face gives the colour. The camera comes on.
    await user.click(within(section).getByRole('switch', { name: 'Цветът следва емоцията' }));
    await waitFor(() => expect(liveText()).toMatch(/Камерата е включена/));
    current = reading({ mood: 'sad' });
    await waitFor(() => expect(colour()).toBe('#2f5bc4'));
    expect(within(section).getByText(/Сега: тъга/)).toBeInTheDocument();
    current = reading({ mood: 'happy' });
    await waitFor(() => expect(colour()).toBe('#ffd45a'));

    // People choose their own colour for a mood; it is kept in this browser.
    await user.click(within(section).getByText('Цветове на емоциите'));
    fireEvent.input(within(section).getByLabelText(/^тъга/), { target: { value: '#00aa55' } });
    expect(window.localStorage.getItem('ssb.paint.moodColours')).toBe('{"sad":"#00aa55"}');
    current = reading({ mood: 'sad' });
    await waitFor(() => expect(colour()).toBe('#00aa55'));
    await user.click(within(section).getByRole('button', { name: 'Обичайните цветове' }));
    expect(window.localStorage.getItem('ssb.paint.moodColours')).toBe('');
  }, 15000);

  it("chooses the hand's eraser, and the size with the fingers turns the camera on", async () => {
    undo = setLiveSourceFactory(() => fakeSource(() => reading()));
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=paint');
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
    await user.click(screen.getByRole('button', { name: 'Ръка и глас' }));
    const section = screen.getByRole('complementary', { name: 'Ръка и глас' });
    // The camera is at the top of the section.
    expect(section.querySelector('.live-section > :first-child > .paint-live')).toHaveAttribute(
      'aria-label',
      'Камера и глас',
    );
    await user.click(within(section).getByRole('radio', { name: 'Гума' }));
    expect(within(section).getByRole('radio', { name: 'Гума' })).toBeChecked();
    expect(within(section).getByRole('radio', { name: 'Ръка' })).not.toBeChecked();
    await user.click(within(section).getByRole('radio', { name: 'Ръка' }));
    expect(within(section).getByRole('radio', { name: 'Ръка' })).toBeChecked();

    const sizing = within(section).getByRole('button', { name: 'Дебелина с пръсти' });
    await user.click(sizing);
    expect(sizing).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(liveText()).toMatch(/Камерата е включена/));
  }, 15000);

  it('listens only for colours, without the assistant, and finds them in a sentence', async () => {
    const heard: FakeRecognition[] = [];
    class FakeRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      started = 0;
      constructor() {
        heard.push(this);
      }
      start() {
        this.started += 1;
      }
      stop() {}
      abort() {
        this.onend?.();
      }
      say(text: string, isFinal = true) {
        const result = Object.assign([{ transcript: text }], { isFinal });
        this.onresult?.({ resultIndex: 0, results: [result] });
      }
    }
    const win = window as unknown as { SpeechRecognition?: unknown };
    win.SpeechRecognition = FakeRecognition;
    undo = setLiveSourceFactory(() => fakeSource(() => reading()));
    try {
      loginAsDemo();
      const { user } = renderApp('/p/demo-blog/edit?mode=paint');
      await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
      await user.click(screen.getByRole('button', { name: 'Ръка и глас' }));
      const section = screen.getByRole('complementary', { name: 'Ръка и глас' });
      const colour = () =>
        (screen.getByLabelText(/^Цвят #/, { selector: 'input' }) as HTMLInputElement).value;
      // No swarm of particles any more.
      expect(within(section).queryByRole('radio', { name: 'Частици' })).not.toBeInTheDocument();

      await user.click(within(section).getByRole('button', { name: 'Слушай за цветове' }));
      await waitFor(() => expect(liveText()).toBe('Слушам за цветове. Кажете цвят.'));
      const recognition = heard.at(-1)!;
      expect(recognition).toMatchObject({ lang: 'bg-BG', continuous: true, started: 1 });

      // Already while it is said, and in a sentence.
      act(() => recognition.say('направи го в синьо', false));
      await waitFor(() => expect(colour()).toBe('#1d4ed8'));
      act(() => recognition.say('грийн'));
      await waitFor(() => expect(colour()).toBe('#2a9d8f'));
      expect(within(section).getByText('Чух: „грийн“')).toBeInTheDocument();
      act(() => recognition.say('какво става'));
      await waitFor(() => expect(liveText()).toBe('Не чух цвят в „какво става“.'));
      // The assistant's hands-free listening stays off.
      expect(useVoiceStore.getState().handsFree).toBe(false);

      // The browser ends a recognition after a pause: listening goes on.
      act(() => recognition.onend?.());
      expect(recognition.started).toBe(2);
      await user.click(within(section).getByRole('button', { name: 'Спри слушането' }));
      await waitFor(() => expect(liveText()).toBe('Спрях да слушам за цветове.'));
    } finally {
      delete win.SpeechRecognition;
    }
  });
});
