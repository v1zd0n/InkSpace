import 'fake-indexeddb/auto';

import { type PaintAction, type PaintOp, type Point, seededRandom, silence } from '@ssb/paint';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installFakeCanvas } from '../../test/fakeCanvas';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import type { LiveOverlay, PaintOptions } from '../PaintEngine';
import { paintingStorage } from '../paintingStorage';
import { type LiveCanvas, LiveDriver, type LiveSettings } from './liveDriver';
import type { LiveReading, LiveSource } from './liveSource';
import { setLiveSourceFactory } from './useLiveTools';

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

const reading = (patch: Partial<LiveReading> = {}): LiveReading => ({
  hand: null,
  gesture: 'none',
  mood: 'neutral',
  sound: silence,
  ...patch,
});
const settings: LiveSettings = { handPaused: false, smoothing: 0, voiceMode: 'paint' };

describe('the live tools, frame by frame', () => {
  it('draws with the pointing finger and lifts the pen for an open hand', () => {
    const { canvas, log } = fakeCanvas('hand');
    const driver = new LiveDriver(seededRandom(1));
    driver.frame(
      canvas,
      reading({ hand: hand(0.5, 0.4, false), gesture: 'point' }),
      settings,
      false,
    );
    driver.frame(
      canvas,
      reading({ hand: hand(0.4, 0.4, false), gesture: 'point' }),
      settings,
      false,
    );
    expect(log.strokes).toHaveLength(2);
    expect(log.strokes[1]![0].x).toBeLessThan(log.strokes[1]![1].x);
    expect(log.overlay.ring?.active).toBe(true);

    const report = driver.frame(
      canvas,
      reading({ hand: hand(0.4, 0.4, true), gesture: 'open' }),
      settings,
      false,
    );
    expect(report.painting).toBe(false);
    expect(log.commits).toEqual([{ tool: 'brush', style: 'pen', color: '#2a2522' }]);
    expect(log.overlay.ring?.active).toBe(false);

    // Lifted with the button too.
    driver.frame(
      canvas,
      reading({ hand: hand(0.4, 0.4, false), gesture: 'point' }),
      { ...settings, handPaused: true },
      false,
    );
    expect(log.strokes).toHaveLength(2);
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
    driver.frame(
      canvas,
      reading({ hand: hand(0.5, 0.4, false), gesture: 'point' }),
      settings,
      false,
    );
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
    let current = reading({ hand: hand(0.5, 0.4, false), gesture: 'point', mood: 'happy' });
    undo = setLiveSourceFactory(() => fakeSource(() => current));
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=paint');
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });

    await user.click(screen.getByRole('radio', { name: 'Ръка' }));
    const panel = screen.getByRole('region', { name: 'Камера и глас' });
    expect(within(panel).getByText(/Рисувайте с върха на показалеца/)).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Включи камерата' }));
    await waitFor(() => expect(liveText()).toMatch(/Камерата е включена|Виждам ръката ви/));
    await waitFor(() => expect(within(panel).getByText('радост')).toBeInTheDocument());
    expect(within(panel).getByText('посочва – рояк в линия')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Изключи камерата' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    current = reading({ hand: hand(0.5, 0.4, true), gesture: 'open' });
    await waitFor(() =>
      expect(document.querySelector('.paint-desk .sketch-summary')?.textContent).toMatch(/1 щрих/),
    );

    await user.click(within(panel).getByRole('button', { name: 'Изключи камерата' }));
    await waitFor(() => expect(liveText()).toBe('Камерата е изключена.'));
  });

  it('says when the camera is not allowed', async () => {
    undo = setLiveSourceFactory(() => fakeSource(() => reading(), 'denied'));
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=paint');
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
    await user.click(screen.getByRole('radio', { name: 'Частици' }));
    const panel = screen.getByRole('region', { name: 'Камера и глас' });
    await user.click(within(panel).getByRole('button', { name: 'Включи камерата' }));
    await waitFor(() => expect(liveText()).toBe('Нямам разрешение за камерата.'));
    expect(within(panel).getByText('Нямам разрешение за камерата.')).toBeInTheDocument();
  });
});
