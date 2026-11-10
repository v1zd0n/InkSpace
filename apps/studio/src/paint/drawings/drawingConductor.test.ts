import { prepareAnnouncer } from '@ssb/a11y';
import { waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installFakeCanvas } from '../../test/fakeCanvas';
import { PaintEngine, type PaintOptions, type PaintTool } from '../PaintEngine';
import {
  applyDrawingChange,
  drawAgain,
  finishDrawing,
  receiveDrawingPart,
  resetDrawing,
  stopDrawing,
} from './drawingConductor';
import { canvasContext, usePaintBridge } from './paintBridge';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

const options: PaintOptions = {
  tool: 'brush',
  brush: 'brush',
  line: 'straight',
  shape: 'rect',
  filled: false,
  paint: { color: '#2a2522', size: 8, opacity: 1 },
  symmetry: false,
  font: 'sans-serif',
};

const stroke = (points: string) => ({ points, brush: 'pen', color: '#2a2522', width: 2 });
const start = {
  id: 'd1',
  name: 'Ракета',
  style: { kind: 'outline' as const },
  place: 'top-left' as const,
  size: 0.5,
};

let uninstall: () => void = () => undefined;
let engine: PaintEngine;
let tools: PaintTool[] = [];

beforeEach(() => {
  uninstall = installFakeCanvas();
  prepareAnnouncer();
  // Less motion: every stroke appears whole, so the test needs no timing.
  document.documentElement.dataset.motion = 'reduced';
  tools = [];
  engine = new PaintEngine(1000, 600, 'transparent', options, {
    change: () => undefined,
    pick: () => undefined,
    askText: () => undefined,
    floating: () => undefined,
  });
  usePaintBridge.getState().connect(engine, (tool) => tools.push(tool));
});

afterEach(() => {
  resetDrawing();
  usePaintBridge.getState().disconnect(engine);
  delete document.documentElement.dataset.motion;
  uninstall();
});

describe('drawing what the assistant sends', () => {
  it('keeps a decoded painted image as a movable layer and undoes it in one step', async () => {
    vi.spyOn(engine, 'prepareDrawingImage').mockResolvedValue();
    const image = {
      dataUrl: 'data:image/png;base64,YWJj',
      width: 512,
      height: 512,
      prompt: 'a painted dog',
      model: 'test',
    };
    receiveDrawingPart({ type: 'data-drawing', data: { ...start, strokes: [], image } });
    await waitFor(() => expect(engine.drawings).toHaveLength(1));
    expect(engine.drawings[0]?.image).toEqual(image);
    expect(canvasContext()?.drawings[0]?.image).toEqual(image);
    await applyDrawingChange({ change: 'left', amount: 30 });
    expect(engine.drawings[0]?.image).toEqual(image);
    engine.undo();
    expect(engine.drawings).toHaveLength(1);
    engine.undo();
    expect(engine.drawings).toHaveLength(0);
  });
  it('finishes an animation on Stop and leaves it as one undoable drawing', async () => {
    receiveDrawingPart({
      type: 'data-drawing',
      data: { ...start, strokes: [stroke('10,10 20,20')] },
    });
    finishDrawing();
    await waitFor(() => expect(engine.drawings).toHaveLength(1));
    expect(usePaintBridge.getState().drawingInProgress).toBe(false);
    engine.undo();
    expect(engine.drawings).toHaveLength(0);
  });
  it('draws the strokes as they come and keeps the drawing, selected, when it is whole', async () => {
    receiveDrawingPart({ type: 'data-drawing-start', data: start });
    await waitFor(() => expect(liveText()).toBe('Асистентът рисува „Ракета“…'));
    receiveDrawingPart({
      type: 'data-stroke',
      data: { drawingId: 'd1', index: 0, stroke: stroke('10,10 90,90') },
    });
    receiveDrawingPart({
      type: 'data-stroke',
      data: { drawingId: 'd1', index: 1, stroke: stroke('90,10 10,90') },
    });
    receiveDrawingPart({
      type: 'data-drawing',
      data: { ...start, strokes: [stroke('10,10 90,90'), stroke('90,10 10,90')] },
    });
    await waitFor(() => expect(engine.drawings).toHaveLength(1));
    const [drawing] = engine.drawings;
    expect(drawing).toMatchObject({ id: 'd1', name: 'Ракета', rotation: 0 });
    expect(drawing!.strokes).toHaveLength(2);
    // Top left, a margin from the edges, half of the smaller side.
    expect(drawing!.box).toEqual({ x: 36, y: 36, width: 300, height: 300 });
    expect(engine.selectedDrawing?.id).toBe('d1');
    expect(tools).toEqual(['select']);
    await waitFor(() =>
      expect(liveText()).toBe(
        'Готово: „Ракета“ е нарисувана горе вляво, 30 % от ширината. Можете да я местите.',
      ),
    );
    expect(canvasContext()).toMatchObject({
      width: 1000,
      drawings: [
        {
          id: 'd1',
          name: 'Ракета',
          x: 36,
          width: 300,
          // Its strokes go with it, so the assistant can draw it again changed.
          strokes: [stroke('10,10 90,90'), stroke('90,10 10,90')],
        },
      ],
      selected: 'd1',
    });
  });

  it('draws a drawing again changed in its place, as one step to undo', async () => {
    receiveDrawingPart({
      type: 'data-drawing',
      data: { ...start, strokes: [stroke('10,10 90,90')] },
    });
    await waitFor(() => expect(engine.drawings).toHaveLength(1));
    engine.changeDrawing('d1', (drawing) => ({ ...drawing, rotation: 30 }));
    const before = engine.drawings[0]!;

    receiveDrawingPart({
      type: 'data-drawing-start',
      data: { ...start, id: 'd2', place: 'bottom-right', replaces: 'd1' },
    });
    // The old one is hidden while the new one is drawn over its place.
    await waitFor(() => expect(engine.drawings[0]!.strokes).toEqual([]));
    receiveDrawingPart({
      type: 'data-drawing',
      data: {
        ...start,
        id: 'd2',
        replaces: 'd1',
        strokes: [stroke('10,10 90,90'), stroke('50,0 50,100')],
      },
    });
    await waitFor(() => expect(engine.drawings[0]!.strokes).toHaveLength(2));
    expect(engine.drawings).toHaveLength(1);
    expect(engine.drawings[0]).toMatchObject({ id: 'd1', box: before.box, rotation: 30 });
    expect(engine.selectedDrawing?.id).toBe('d1');
    await waitFor(() =>
      expect(liveText()).toBe(
        'Готово: „Ракета“ е нарисувана наново на мястото си. Отмяната връща старата.',
      ),
    );

    engine.undo();
    expect(engine.drawings).toEqual([before]);
  });

  it('sends the strokes of the selected and the three newest drawings only', async () => {
    for (const id of ['a', 'b', 'c', 'd', 'e']) {
      await drawAgain({ ...start, id, strokes: [stroke('10,10 90,90')] });
    }
    await waitFor(() => expect(engine.drawings).toHaveLength(5));
    engine.selectDrawing(engine.drawings[0]!.id);
    const sent = canvasContext()!.drawings.map((drawing) => Boolean(drawing.strokes));
    expect(sent).toEqual([true, false, true, true, true]);
  });

  it('keeps what was drawn when the answer stops early, and nothing when nothing came', async () => {
    receiveDrawingPart({ type: 'data-drawing-start', data: start });
    receiveDrawingPart({
      type: 'data-stroke',
      data: { drawingId: 'd1', index: 0, stroke: stroke('10,10 90,90') },
    });
    await waitFor(() => expect(liveText()).toBe('Асистентът рисува „Ракета“…'));
    stopDrawing();
    await waitFor(() => expect(engine.drawings).toHaveLength(1));
    expect(engine.drawings[0]!.strokes).toHaveLength(1);

    receiveDrawingPart({ type: 'data-drawing-start', data: { ...start, id: 'd2' } });
    await waitFor(() => expect(liveText()).toBe('Асистентът рисува „Ракета“…'));
    stopDrawing();
    await waitFor(() => expect(liveText()).toBe('Рисуването на „Ракета“ спря.'));
    expect(engine.drawings).toHaveLength(1);
  });

  it('leaves out parts that are not what they say', async () => {
    receiveDrawingPart({ type: 'data-drawing-start', data: { id: 'x' } });
    receiveDrawingPart({ type: 'data-stroke', data: { drawingId: 'nothing', index: 0 } });
    receiveDrawingPart({ type: 'data-other', data: {} });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(engine.drawings).toEqual([]);
  });

  it('draws a drawing again as a new one', async () => {
    await drawAgain({ ...start, strokes: [stroke('10,10 90,90')] });
    await drawAgain({ ...start, strokes: [stroke('10,10 90,90')] });
    await waitFor(() => expect(engine.drawings).toHaveLength(2));
    expect(new Set(engine.drawings.map((drawing) => drawing.id)).size).toBe(2);
  });
});

describe('changing drawings', () => {
  beforeEach(async () => {
    receiveDrawingPart({
      type: 'data-drawing',
      data: { ...start, strokes: [stroke('10,10 90,90')] },
    });
    await waitFor(() => expect(engine.drawings).toHaveLength(1));
  });

  it('moves, sizes, turns and recolours the drawing it names, and says so', async () => {
    expect(await applyDrawingChange({ change: 'right', amount: 100, target: 'Ракета' })).toBe(true);
    expect(engine.drawings[0]!.box.x).toBe(136);
    await waitFor(() => expect(liveText()).toBe('„Ракета“ вече е горе вляво, 30 % от ширината.'));
    await applyDrawingChange({ change: 'bigger', amount: 2 });
    expect(engine.drawings[0]!.box.width).toBe(600);
    await waitFor(() => expect(liveText()).toBe('„Ракета“ вече заема 60 % от ширината.'));
    await applyDrawingChange({ change: 'rotate' });
    expect(engine.drawings[0]!.rotation).toBe(30);
    await applyDrawingChange({ change: 'recolor', color: '#e63946' });
    expect(engine.drawings[0]!.strokes[0]!.color).toBe('#e63946');
    await waitFor(() => expect(liveText()).toBe('„Ракета“ вече е в червено.'));
    await applyDrawingChange({ change: 'restyle', style: { kind: 'sketch' } });
    expect(engine.drawings[0]!.style.kind).toBe('sketch');
  });

  it('removes or puts a drawing into the painting; a name it does not know changes nothing', async () => {
    expect(await applyDrawingChange({ change: 'left', target: 'Дракон' })).toBe(false);
    await applyDrawingChange({ change: 'flatten' });
    expect(engine.drawings).toEqual([]);
    await waitFor(() =>
      expect(liveText()).toBe('„Ракета“ вече е част от рисунката и не се мести отделно.'),
    );
    engine.undo();
    await applyDrawingChange({ change: 'remove', target: 'd1' });
    expect(engine.drawings).toEqual([]);
  });
});
