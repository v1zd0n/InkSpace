import { describe, expect, it, vi } from 'vitest';

import { mixPaint, type Time } from './brushwork';
import { hexOf, labOf, lightOf, mix, withLight } from './colour';
import { landscapeKinds } from './kinds';
import { layerNames, layerSvg, planLandscape } from './landscape';
import { addGrain, type Brush, drawLayer, paintLandscape } from './paintLandscape';
import { seeded } from './random';

const palette = {
  primary: '#a3402a',
  secondary: '#3f6b4f',
  background: '#fbf6ee',
  text: '#2a211c',
  accent: '#8a5a12',
};
const times: Time[] = ['dawn', 'day', 'dusk', 'night'];

describe('mixing colours', () => {
  it('keeps the ends, goes evenly between them and stays a colour', () => {
    expect(hexOf(labOf('#a3402a'))).toBe('#a3402a');
    expect(mix('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(lightOf(mix('#000000', '#ffffff', 0.5))).toBeCloseTo(0.5, 1);
    expect(lightOf(withLight('#a3402a', 0.8))).toBeCloseTo(0.8, 1);
  });

  it('gives the same numbers for the same words', () => {
    const [a, b, c] = [seeded('Слънце'), seeded('Слънце'), seeded('Луна')];
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    expect([c(), c(), c()]).not.toEqual(first);
    expect(first.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});

describe('the landscape of a site', () => {
  it('has three layers in every kind and at every time of the day, with only real numbers', () => {
    for (const kind of landscapeKinds)
      for (const time of times) {
        const plan = planLandscape({ kind, time, palette, space: 'left', seed: 'Слънце' });
        for (const name of layerNames) {
          expect(plan[name].shapes.length, `${kind} ${time} ${name}`).toBeGreaterThan(2);
          const svg = layerSvg(plan[name]);
          expect(svg, `${kind} ${time} ${name}`).not.toMatch(/NaN|undefined|Infinity/);
          expect(svg.match(/<path /g)).toHaveLength(plan[name].shapes.length);
        }
      }
  });

  it('is the same for the same site and another for another one', () => {
    const input = { kind: 'hills', time: 'dusk', palette, space: 'left' } as const;
    const svg = (seed: string) => layerSvg(planLandscape({ ...input, seed }).midground);
    expect(svg('Слънце')).toBe(svg('Слънце'));
    expect(svg('Слънце')).not.toBe(svg('Луна'));
  });

  it('is painted in the colours of the site', () => {
    const svg = (colours: typeof palette) =>
      layerSvg(
        planLandscape({ kind: 'sea', time: 'day', palette: colours, space: 'left', seed: 'a' })
          .backdrop,
      );
    expect(svg(palette)).not.toBe(svg({ ...palette, secondary: '#0f5c78' }));
  });

  it('keeps quiet where the words stand', () => {
    const calm = (space: 'left' | 'center' | 'right') => {
      const paint = mixPaint(palette, 'day', space, seeded('a'));
      return [200, 960, 1720].map((x) => Math.round(paint.calm(x) * 10) / 10);
    };
    expect(calm('left')).toEqual([1, 0.3, 0]);
    expect(calm('right')).toEqual([0, 0.3, 1]);
    expect(calm('center')).toEqual([0, 1, 0]);
  });

  it('is dark at night and light by day', () => {
    const top = (time: Time) => lightOf(mixPaint(palette, time, 'left', seeded('a')).sky.top);
    expect(top('night')).toBeLessThan(0.3);
    expect(top('day')).toBeGreaterThan(0.6);
  });
});

describe('painting the landscape', () => {
  it('draws every shape, with gradients and rings', () => {
    const stops: string[] = [];
    const gradient = { addColorStop: (_: number, color: string) => void stops.push(color) };
    const fills: unknown[] = [];
    const brush = {
      fillStyle: '',
      globalAlpha: 1,
      fill: (_path: unknown, rule: string) => void fills.push(rule),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
    } as unknown as Brush;
    const { backdrop } = planLandscape({
      kind: 'fair',
      time: 'night',
      palette,
      space: 'left',
      seed: 'a',
    });
    drawLayer(brush, backdrop, (d) => d as unknown as Path2D);
    expect(fills).toHaveLength(backdrop.shapes.length);
    expect(fills.filter((rule) => rule === 'evenodd')).toHaveLength(2);
    expect(stops.every((color) => /^#[0-9a-f]{8}$/.test(color))).toBe(true);
    expect(brush.globalAlpha).toBe(1);
  });

  it('grains only what is painted', () => {
    const pixels = new Uint8ClampedArray([100, 100, 100, 255, 9, 9, 9, 0]);
    addGrain(pixels, () => 1, 10);
    expect([...pixels]).toEqual([105, 105, 105, 255, 9, 9, 9, 0]);
  });

  it('uploads its three layers and gives their addresses', async () => {
    const picture = vi.fn(async () => new Blob(['x'], { type: 'image/webp' }));
    const upload = vi.fn(async (_blob: Blob, name: string) => ({ url: `/media/${name}` }));
    const input = { kind: 'city', time: 'dawn', palette, space: 'left', seed: 'a' } as const;
    expect(await paintLandscape(input, { picture, upload })).toEqual({
      backdrop: '/media/landscape-backdrop.webp',
      midground: '/media/landscape-midground.webp',
      foreground: '/media/landscape-foreground.webp',
    });
    picture.mockResolvedValue(new Blob(['x'], { type: 'image/png' }));
    expect((await paintLandscape(input, { picture, upload })).backdrop).toMatch(/\.png$/);
  });
});
