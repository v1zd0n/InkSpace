import { parsePoints } from '@ssb/paint';
import { describe, expect, it } from 'vitest';

import { strokeOf } from '../drawings/drawingSchema';
import {
  brushForWords,
  findThing,
  type IconData,
  iconLines,
  iconStrokes,
  libraryDrawing,
  placeFromWords,
  sizeFromWords,
  styleFromWords,
} from './drawingLibrary';
import { libraryThings } from './libraryIcons';

const square: IconData = {
  name: 'square',
  size: 24,
  node: [
    ['rect', { x: 2, y: 2, width: 20, height: 20 }],
    ['path', { d: 'M4 4L20 20M20 4L4 20' }],
    ['circle', { cx: 12, cy: 12, r: 3 }],
  ],
};

describe('finding a thing', () => {
  it('finds a thing by the beginning of its word, in either language', () => {
    expect(findThing(libraryThings, 'Нарисувай ракетата горе вдясно')?.en).toBe('Rocket');
    expect(findThing(libraryThings, 'draw a little house')?.bg).toBe('Къща');
    expect(findThing(libraryThings, 'нарисувай котенце')?.en).toBe('Cat');
    expect(findThing(libraryThings, 'нарисувай нещо странно')).toBeNull();
  });

  it('has an icon for every thing it knows', () => {
    expect(libraryThings.length).toBeGreaterThan(80);
    for (const thing of libraryThings) expect(thing.icon.node.length).toBeGreaterThan(0);
  });
});

describe('the lines of an icon', () => {
  it('turns rectangles, paths (one line per move) and circles into points', () => {
    const lines = iconLines(square);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatchObject({ closed: true });
    expect(lines[0]!.points[0]).toEqual({ x: 2, y: 2 });
    expect(lines[1]!.points[0]).toEqual({ x: 4, y: 4 });
    expect(lines[1]!.points.at(-1)!.x).toBeCloseTo(20);
    expect(lines[2]!.points[0]).toEqual({ x: 20, y: 4 });
    expect(lines[3]!.closed).toBe(true);
  });

  it('draws the rocket of the library with lines along its curves', () => {
    const rocket = libraryThings.find((thing) => thing.en === 'Rocket')!;
    const lines = iconLines(rocket.icon);
    expect(lines.length).toBeGreaterThanOrEqual(4);
    expect(lines.every((line) => line.points.length >= 2 && line.points.length <= 60)).toBe(true);
  });
});

describe('strokes in a style', () => {
  it('draws an illustration with its closed parts filled and its points on the grid', () => {
    const strokes = iconStrokes(square, { kind: 'illustration' });
    expect(strokes[0]).toMatchObject({ brush: 'brush', fill: '#ffd166', closed: true });
    expect(strokes[1]!.fill).toBeUndefined();
    const points = parsePoints(strokes[0]!.points);
    expect(points[0]).toEqual({ x: 13.3, y: 13.3 });
    expect(strokes.every((stroke) => strokeOf(stroke) !== null)).toBe(true);
  });

  it('draws a sketch with a pencil that wobbles a little, the same each time', () => {
    const sketch = iconStrokes(square, { kind: 'sketch' }, 5);
    expect(sketch.every((stroke) => stroke.brush === 'pencil' && !stroke.fill)).toBe(true);
    expect(sketch[0]!.points).not.toBe(iconStrokes(square, { kind: 'outline' })[0]!.points);
    expect(iconStrokes(square, { kind: 'sketch' }, 5)).toEqual(sketch);
  });

  it('draws an outline with the pen and a style in words with the brush they name', () => {
    expect(iconStrokes(square, { kind: 'outline' })[0]).toMatchObject({ brush: 'pen' });
    expect(
      iconStrokes(square, { kind: 'custom', description: 'с неонови светлини' })[0],
    ).toMatchObject({ brush: 'neon' });
  });
});

describe('words of a request', () => {
  it('reads the style', () => {
    expect(styleFromWords('нарисувай ракета')).toEqual({ kind: 'illustration' });
    expect(styleFromWords('скица на котка')).toEqual({ kind: 'sketch' });
    expect(styleFromWords('draw a house outline')).toEqual({ kind: 'outline' });
    expect(styleFromWords('нарисувай котка като детска рисунка с пастели долу вляво')).toEqual({
      kind: 'custom',
      description: 'детска рисунка с пастели',
    });
  });

  it('reads the brush a style in words asks for', () => {
    expect(brushForWords('с пастели')).toBe('pencil');
    expect(brushForWords('graffiti')).toBe('spray');
    expect(brushForWords('акварел')).toBe('brush');
  });

  it('reads the place and the size', () => {
    expect(placeFromWords('ракета горе вдясно')).toBe('top-right');
    expect(placeFromWords('a cat at the bottom')).toBe('bottom');
    expect(placeFromWords('ракета')).toBe('center');
    expect(sizeFromWords('голяма ракета')).toBe(0.48);
    expect(sizeFromWords('малка ракета')).toBe(0.22);
    expect(sizeFromWords('ракета')).toBe(0.35);
  });

  it('gives a whole drawing for a request it knows, in the studio language', async () => {
    const drawing = await libraryDrawing('нарисувай скица на ракета горе вляво', 'bg');
    expect(drawing).toMatchObject({ name: 'Ракета', style: { kind: 'sketch' }, place: 'top-left' });
    expect(drawing!.strokes.length).toBeGreaterThan(3);
    expect((await libraryDrawing('draw a rocket', 'en'))?.name).toBe('Rocket');
    expect(await libraryDrawing('нарисувай дракон', 'bg')).toBeNull();
  });
});
