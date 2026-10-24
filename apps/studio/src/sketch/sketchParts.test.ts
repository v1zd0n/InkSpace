import 'fake-indexeddb/auto';

import { emptySketch, type Sketch, type Stroke } from '@ssb/sketch';
import { createStore, set } from 'idb-keyval';
import { describe, expect, it, vi } from 'vitest';

import { i18n } from '../i18n';
import {
  colourByGlyph,
  type DrawTarget,
  droppedColour,
  drawSketch,
  groupColours,
  inkColour,
  toSketchPoint,
} from './drawSketch';
import { newSketchId, pointerKind, samplePoint, shapeKeyChange } from './SketchBoard';
import { focusAfterRemove } from './SketchWorkspace';
import { createSketchStorage } from './sketchStorage';
import { describeSketch, shapeLabel, shapePlacement } from './sketchTexts';

const t = i18n.getFixedT('bg');

function recorder() {
  const calls: string[] = [];
  const target = new Proxy(
    { fillStyle: '', strokeStyle: '', lineWidth: 0, lineCap: 'butt', lineJoin: 'miter' },
    {
      get(object, key: string) {
        if (key in object) return object[key as keyof typeof object];
        return (...args: unknown[]) => calls.push(`${key}(${args.map(String).join(',')})`);
      },
    },
  ) as unknown as DrawTarget;
  return { target, calls };
}

const stroke: Stroke = {
  id: 's1',
  pointer: 'mouse',
  points: [
    [0, 0, 1, 0.5],
    [50, 0, 2, 0.5],
    [100, 0, 3, 0.5],
  ],
};

describe('drawSketch', () => {
  it('clears the canvas, moves the view and draws strokes and shapes in ink', () => {
    const { target, calls } = recorder();
    const sketch: Sketch = {
      ...emptySketch(),
      strokes: [stroke],
      shapes: [{ id: 'p', kind: 'image', x: 10, y: 10, width: 100, height: 50 }],
    };
    const path = vi.fn((data: string) => ({ data }) as unknown as Path2D);

    drawSketch(
      target,
      sketch,
      null,
      { scale: 0.5, scrollLeft: 20, scrollTop: 40, pixelRatio: 2, tremor: false },
      { width: 300, height: 200 },
      path,
    );

    expect(calls[0]).toBe('setTransform(1,0,0,1,0,0)');
    expect(calls[1]).toBe('clearRect(0,0,600,400)');
    expect(calls[2]).toBe('setTransform(1,0,0,1,-40,-80)');
    expect(path).toHaveBeenCalledTimes(1);
    expect(path.mock.calls[0]![0]).toMatch(/^M.* Z$/);
    // The image symbol: a rectangle and its two diagonals.
    expect(calls.filter((call) => call.startsWith('rect('))).toEqual(['rect(10,10,100,50)']);
    expect(calls.filter((call) => call === 'stroke()')).toHaveLength(3);
    expect(target.fillStyle).toBe(inkColour);
  });

  it('also draws the stroke being drawn', () => {
    const { target } = recorder();
    const path = vi.fn((data: string) => ({ data }) as unknown as Path2D);
    drawSketch(
      target,
      emptySketch(),
      stroke,
      { scale: 1, scrollLeft: 0, scrollTop: 0, pixelRatio: 1, tremor: true },
      { width: 10, height: 10 },
      path,
    );
    expect(path).toHaveBeenCalledTimes(1);
  });

  it('colours each group in the debug view and draws dropped strokes faintly', () => {
    const fills: string[] = [];
    const { target } = recorder();
    const watched = new Proxy(target, {
      get(object, key: string) {
        if (key === 'fill') return () => fills.push(String(object.fillStyle));
        return object[key as keyof DrawTarget];
      },
      set(object, key: string, value) {
        (object as unknown as Record<string, unknown>)[key] = value;
        return true;
      },
    });
    const second = { ...stroke, id: 's2' };
    const dropped = { ...stroke, id: 'tap' };
    const colours = colourByGlyph([{ strokes: [stroke] }, { strokes: [second] }]);

    drawSketch(
      watched,
      { ...emptySketch(), strokes: [stroke, second, dropped] },
      null,
      {
        scale: 1,
        scrollLeft: 0,
        scrollTop: 0,
        pixelRatio: 1,
        tremor: false,
        strokeColours: colours,
      },
      { width: 10, height: 10 },
      (data) => ({ data }) as unknown as Path2D,
    );

    expect(fills).toEqual([groupColours[0], groupColours[1], droppedColour]);
  });

  it('turns a screen point into a sheet point', () => {
    expect(toSketchPoint(150, 120, { left: 50, top: 20 }, 0.5)).toEqual({ x: 200, y: 200 });
  });
});

describe('shapeKeyChange', () => {
  const keys = (shiftKey = false, altKey = false) => ({ shiftKey, altKey });

  it('moves with arrows, resizes with Shift, and takes small steps with Alt', () => {
    expect(shapeKeyChange('ArrowRight', keys())).toEqual({ dx: 10, dy: 0, resize: false });
    expect(shapeKeyChange('ArrowUp', keys(true))).toEqual({ dx: 0, dy: -10, resize: true });
    expect(shapeKeyChange('ArrowLeft', keys(false, true))).toEqual({
      dx: -1,
      dy: 0,
      resize: false,
    });
    expect(shapeKeyChange('Enter', keys())).toBeNull();
  });

  it('gives every new item its own id', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newSketchId('s')));
    expect(ids.size).toBe(50);
    expect([...ids][0]).toMatch(/^s[a-z0-9]+$/);
  });
});

describe('pointer samples', () => {
  const event = (pointerType: string, pressure: number) => ({
    clientX: 140,
    clientY: 70,
    pointerType,
    pressure,
    timeStamp: 25,
  });

  it('keeps the pressure of a pen and gives mouse and touch an even 0.5', () => {
    const [x, y, time, pressure] = samplePoint(event('pen', 0.8), { left: 40, top: 20 }, 0.5);
    expect([x, y, pressure]).toEqual([200, 100, 0.8]);
    expect(time).toBe(Math.round(performance.timeOrigin + 25));
    expect(samplePoint(event('mouse', 0), { left: 0, top: 0 }, 1)[3]).toBe(0.5);
    expect(samplePoint(event('touch', 1), { left: 0, top: 0 }, 1)[3]).toBe(0.5);
    expect(samplePoint(event('pen', 3), { left: 0, top: 0 }, 1)[3]).toBe(1);
  });

  it('knows pens and fingers, and treats anything else as a mouse', () => {
    expect(pointerKind('pen')).toBe('pen');
    expect(pointerKind('touch')).toBe('touch');
    expect(pointerKind('mouse')).toBe('mouse');
    expect(pointerKind('')).toBe('mouse');
  });
});

describe('focusAfterRemove', () => {
  it('goes to the next shape, else to the one before, else nowhere', () => {
    expect(focusAfterRemove(['a', 'b', 'c'], 'b')).toBe('c');
    expect(focusAfterRemove(['a', 'b', 'c'], 'c')).toBe('b');
    expect(focusAfterRemove(['a'], 'a')).toBeNull();
    expect(focusAfterRemove(['a'], 'x')).toBeNull();
  });
});

describe('sketch texts', () => {
  it('describes an empty sheet, lines only, and lines with shapes in reading order', () => {
    expect(describeSketch(t, { strokes: 0, shapes: [] })).toBe('Листът е празен.');
    expect(describeSketch(t, { strokes: 1, shapes: [] })).toBe('На листа: 1 линия и 0 фигури.');
    expect(
      describeSketch(t, {
        strokes: 3,
        shapes: [
          { id: 'a', kind: 'heading', row: 'top', column: 'left', width: 600, height: 40 },
          { id: 'b', kind: 'image', row: 'middle', column: 'centre', width: 560, height: 360 },
        ],
      }),
    ).toBe('На листа: 3 линии и 2 фигури. Фигури: Заглавие горе вляво; Снимка в средата.');
  });

  it('names a shape with where it is and how big, and says where it moved', () => {
    expect(
      shapeLabel(t, {
        id: 'a',
        kind: 'button',
        row: 'bottom',
        column: 'right',
        width: 220,
        height: 64,
      }),
    ).toBe('Бутон, долу вдясно, 220 на 64');
    expect(
      shapePlacement(t, { id: 'a', kind: 'text', x: 50.4, y: 90, width: 560, height: 120 }),
    ).toBe('Текст: 50, 90; 560 на 120.');
  });
});

describe('sketchStorage', () => {
  it('keeps a sketch per project and starts empty for a new one', async () => {
    const storage = createSketchStorage(() => createStore('test-sketches-1', 'sketches'));
    const sketch: Sketch = { ...emptySketch(), strokes: [stroke] };

    await storage.save('p1', sketch);

    expect(await storage.load('p1')).toEqual(sketch);
    expect(await storage.load('p2')).toEqual(emptySketch());
  });

  it('ignores a broken copy instead of failing', async () => {
    const store = createStore('test-sketches-2', 'sketches');
    await set('p1', { strokes: 'not a list' }, store);
    expect(await createSketchStorage(() => store).load('p1')).toEqual(emptySketch());
  });

  it('works without IndexedDB, keeping nothing', async () => {
    const storage = createSketchStorage(() => {
      throw new Error('blocked');
    });
    await expect(storage.save('p1', emptySketch())).resolves.toBeUndefined();
    expect(await storage.load('p1')).toEqual(emptySketch());
  });
});
