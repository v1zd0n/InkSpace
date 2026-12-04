import { mixPaint, type Palette, type Space, sizes, type Time } from './brushwork';
import { type Kind, painters } from './kinds';
import { seeded } from './random';
import type { Fill, Layer, Shape } from './shapes';

/**
 * "Пейзажистът": the land behind the opening of a site, painted at once in the studio – no
 * service, no queue. It is made of the five colours of the site at a time of the day, has three
 * layers that move apart while the page is scrolled (the scene block), stays quiet where the
 * words stand, and is the same for the same name: every site has a land of its own.
 */
export interface LandscapeInput {
  kind: Kind;
  time: Time;
  palette: Palette;
  /** Where the words stand. */
  space: Space;
  /** The name of the site. */
  seed: string;
}

export const layerNames = ['backdrop', 'midground', 'foreground'] as const;
export type LayerName = (typeof layerNames)[number];
export type Landscape = Record<LayerName, Layer>;

export function planLandscape({ kind, time, palette, space, seed }: LandscapeInput): Landscape {
  const paint = mixPaint(palette, time, space, seeded(`${seed}|${kind}|${time}`));
  const painted = painters[kind](paint);
  const layer = (name: LayerName): Layer => ({ ...sizes[name], shapes: painted[name] });
  return {
    backdrop: layer('backdrop'),
    midground: layer('midground'),
    foreground: layer('foreground'),
  };
}

const gradientSvg = (fill: Exclude<Fill, string>, id: string) => {
  const stops = fill.stops
    .map(
      ({ at, color, opacity = 1 }) =>
        `<stop offset="${at}" stop-color="${color}" stop-opacity="${opacity}"/>`,
    )
    .join('');
  return fill.type === 'linear'
    ? `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${fill.y1}" y2="${fill.y2}">${stops}</linearGradient>`
    : `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${fill.x}" cy="${fill.y}" r="${fill.r}">${stops}</radialGradient>`;
};

/** A layer as an SVG picture (to look at, and for the sketch of a site). */
export function layerSvg({ width, height, shapes }: Layer): string {
  const body = shapes
    .map(({ d, fill, opacity = 1, ring }: Shape, index) => {
      const own = typeof fill === 'string';
      const defs = own ? '' : `<defs>${gradientSvg(fill, `g${index}`)}</defs>`;
      return `${defs}<path d="${d}" fill="${own ? fill : `url(#g${index})`}"${ring ? ' fill-rule="evenodd"' : ''}${opacity === 1 ? '' : ` opacity="${opacity.toFixed(2)}"`}/>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`;
}
