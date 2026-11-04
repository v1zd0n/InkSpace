import { prepareAnnouncer } from '@ssb/a11y';
import { type Drawing, parsePoints } from '@ssb/paint';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installFakeCanvas } from '../../test/fakeCanvas';
import { PaintEngine, type PaintOptions, type PaintState } from '../PaintEngine';
import { readDrawings, strokeData, strokeOf } from './drawingSchema';
import { DrawingsList } from './DrawingsList';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

const options: PaintOptions = {
  tool: 'select',
  brush: 'brush',
  line: 'straight',
  shape: 'rect',
  filled: false,
  paint: { color: '#2a2522', size: 8, opacity: 1 },
  symmetry: false,
  font: 'sans-serif',
};

const rocket: Drawing = {
  id: 'rocket',
  name: 'Ракета',
  style: { kind: 'illustration' },
  box: { x: 100, y: 100, width: 200, height: 200 },
  rotation: 0,
  strokes: [
    {
      points: parsePoints('50,5 70,40 70,90 30,90 30,40'),
      brush: 'pen',
      color: '#2a2522',
      width: 3,
      fill: '#ff5a5a',
      closed: true,
    },
  ],
};

let uninstall: () => void = () => undefined;
beforeEach(() => {
  uninstall = installFakeCanvas();
  prepareAnnouncer();
});
afterEach(() => uninstall());

/** Who hears the engine's changes besides the test (the list below). */
const listening: { current: ((state: PaintState) => void) | null } = { current: null };

function makeEngine() {
  const states: PaintState[] = [];
  const engine = new PaintEngine(800, 600, 'transparent', options, {
    change: (state) => {
      states.push(state);
      listening.current?.(state);
    },
    pick: () => undefined,
    askText: () => undefined,
    floating: () => undefined,
  });
  return { engine, states };
}

const painted = (engine: PaintEngine, x: number, y: number) =>
  engine.bandPixels(y, 1).data[x * 4 + 3]! > 0;

describe('drawings in the paint engine', () => {
  it('adds a drawing as one step, selected, and undo and redo bring it back', () => {
    const { engine, states } = makeEngine();
    engine.addDrawing(rocket);
    expect(engine.drawings).toEqual([rocket]);
    expect(states.at(-1)).toMatchObject({ selectedDrawing: 'rocket', canUndo: true });
    expect(engine.actions.at(-1)).toEqual({ tool: 'drawing', name: 'Ракета', color: '#2a2522' });

    engine.undo();
    expect(engine.drawings).toEqual([]);
    expect(states.at(-1)?.selectedDrawing).toBeNull();
    engine.redo();
    expect(engine.drawings).toEqual([rocket]);
  });

  it('changes and removes a drawing, one step each', () => {
    const { engine } = makeEngine();
    engine.addDrawing(rocket);
    const moved = engine.changeDrawing('rocket', (drawing) => ({
      ...drawing,
      box: { ...drawing.box, x: 300 },
    }));
    expect(moved?.box.x).toBe(300);
    expect(engine.changeDrawing('none', (drawing) => drawing)).toBeNull();
    engine.undo();
    expect(engine.drawings[0]!.box.x).toBe(100);
    expect(engine.removeDrawing('rocket')).toBe(true);
    expect(engine.drawings).toEqual([]);
    expect(engine.removeDrawing('rocket')).toBe(false);
  });

  it('shows drawings in what is saved and put on the site, and puts them into the pixels', () => {
    const { engine } = makeEngine();
    engine.addDrawing(rocket);
    // The tip of the rocket, at the top of its box.
    expect(painted(engine, 200, 110)).toBe(true);
    expect(engine.flattenDrawing('rocket')).toBe(true);
    expect(engine.drawings).toEqual([]);
    expect(painted(engine, 200, 110)).toBe(true);
    engine.undo();
    expect(engine.drawings).toHaveLength(1);
  });

  it('puts every drawing into the pixels at once (what the site keeps)', () => {
    const { engine } = makeEngine();
    expect(engine.flattenDrawings()).toBe(false);
    engine.addDrawing(rocket);
    engine.addDrawing({ ...rocket, id: 'second', box: { ...rocket.box, x: 400 } });
    expect(engine.flattenDrawings()).toBe(true);
    expect(engine.drawings).toEqual([]);
  });

  it('grabs a drawing with the select tool and drags it as one step', () => {
    const { engine } = makeEngine();
    engine.addDrawing(rocket);
    engine.selectDrawing(null);
    engine.press({ x: 200, y: 200 });
    expect(engine.selectedDrawing?.id).toBe('rocket');
    engine.move({ x: 240, y: 230 });
    engine.release({ x: 240, y: 230 });
    expect(engine.drawings[0]!.box).toMatchObject({ x: 140, y: 130 });
    engine.undo();
    expect(engine.drawings[0]!.box).toMatchObject({ x: 100, y: 100 });

    // A press beside it lets it go.
    engine.press({ x: 700, y: 500 });
    engine.release({ x: 700, y: 500 });
    expect(engine.selectedDrawing).toBeNull();
  });

  it('sizes the selected drawing from a corner', () => {
    const { engine } = makeEngine();
    engine.addDrawing(rocket);
    engine.press({ x: 300, y: 300 });
    engine.move({ x: 400, y: 400 });
    engine.release({ x: 400, y: 400 });
    expect(engine.drawings[0]!.box.width).toBe(300);
  });

  it('opens a painting with its drawings', () => {
    const { engine } = makeEngine();
    engine.load(null, [], 640, 480, [rocket]);
    expect(engine.drawings).toEqual([rocket]);
    expect(engine.canUndo).toBe(false);
  });
});

describe('drawing data', () => {
  it('reads a stroke the assistant sends, keeping it on the grid and the brushes', () => {
    expect(
      strokeOf({ points: '0,0 120,50', brush: 'crayon', color: '#ff0000', width: 30 }),
    ).toEqual({
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
      ],
      brush: 'pen',
      color: '#ff0000',
      width: 8,
    });
    expect(strokeOf({ points: 'x', brush: 'pen', color: '#ff0000', width: 1 })).toBeNull();
  });

  it('gives a stroke back as the assistant reads it', () => {
    const data = {
      points: '12.5,40 15,38.3',
      brush: 'marker',
      color: '#ff0000',
      width: 2.5,
      fill: '#00ff00',
      closed: true,
    };
    expect(strokeData(strokeOf(data)!)).toEqual(data);
    expect(
      strokeData({
        points: [{ x: 1 / 3, y: 2 }],
        brush: 'pen',
        color: '#000000',
        width: 1.04,
      }),
    ).toEqual({ points: '0.3,2', brush: 'pen', color: '#000000', width: 1 });
  });

  it('keeps the drawings that are whole and leaves out the rest', () => {
    expect(readDrawings([rocket, { id: 'broken' }])).toEqual([rocket]);
    expect(readDrawings('nothing')).toEqual([]);
  });
});

/** The list as the paint mode shows it: following the engine's state. */
function List({ engine }: { engine: PaintEngine }) {
  const [state, setState] = useState({
    drawings: engine.drawings,
    selected: engine.selectedDrawing?.id ?? null,
  });
  // The test drives the engine; every change shows here.
  useEffect(() => {
    listening.current = (next) =>
      setState({ drawings: next.drawings, selected: next.selectedDrawing });
    return () => {
      listening.current = null;
    };
  }, []);
  return <DrawingsList engine={engine} drawings={state.drawings} selectedId={state.selected} />;
}

describe('the list of drawings', () => {
  it('says what to ask for while there are none', () => {
    const { engine } = makeEngine();
    render(<List engine={engine} />);
    expect(screen.getByRole('region', { name: 'Нарисувани неща' })).toHaveTextContent(
      'нарисувай ракета',
    );
  });

  it('picks a drawing and moves, sizes, turns and removes it by keyboard', async () => {
    const user = userEvent.setup();
    const { engine } = makeEngine();
    engine.addDrawing(rocket);
    render(<List engine={engine} />);
    const item = screen.getByRole('button', { name: /^Ракета – / });
    expect(item).toHaveAttribute('aria-pressed', 'true');
    expect(item).toHaveTextContent('Ракета – в средата вляво, 25 % от ширината');

    item.focus();
    await user.keyboard('{ArrowRight}');
    expect(engine.drawings[0]!.box.x).toBe(110);
    await waitFor(() =>
      expect(liveText()).toBe('„Ракета“ вече е в средата вляво, 25 % от ширината.'),
    );
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    expect(engine.drawings[0]!.box.y).toBe(150);
    await user.keyboard('+');
    await waitFor(() => expect(liveText()).toBe('„Ракета“ вече заема 29 % от ширината.'));
    await user.keyboard('r');
    await waitFor(() => expect(liveText()).toBe('Завъртане на „Ракета“: 15°.'));
    await user.keyboard('{Delete}');
    expect(engine.drawings).toEqual([]);
    await waitFor(() => expect(liveText()).toBe('Изтрих „Ракета“.'));
  });

  it('restyles and puts a drawing into the painting with its buttons', async () => {
    const user = userEvent.setup();
    const { engine } = makeEngine();
    engine.addDrawing(rocket);
    render(<List engine={engine} />);
    const tools = screen.getByRole('group', { name: 'Промени „Ракета“' });
    await user.click(screen.getByRole('button', { name: 'Контур' }));
    expect(engine.drawings[0]!.style.kind).toBe('outline');
    await waitFor(() => expect(liveText()).toBe('Нарисувах „Ракета“ отново – Контур.'));
    act(() => {
      engine.selectDrawing('rocket');
    });
    await user.click(screen.getByRole('button', { name: 'Наляво' }));
    expect(engine.drawings[0]!.box.x).toBe(90);
    await user.click(screen.getByRole('button', { name: 'Вкарай в рисунката' }));
    expect(engine.drawings).toEqual([]);
    expect(tools).not.toBeInTheDocument();
  });
});
