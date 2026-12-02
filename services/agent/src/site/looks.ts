import type { TokensPatch } from '@ssb/schema';

import type { IllustrationId } from '@ssb/blocks';

import { type DirectionId, type Direction, directions, pickFont } from './directions.js';
import type { PatternId } from './plan.js';

/**
 * What comes with a design direction besides its colours: the land its opening is drawn on in
 * the studio at once (apps/studio/src/art/landscape), the two directions next to it ("Друг
 * стил") and the drawings that draw themselves in its sections. Chosen in code, so it costs no
 * answer of the model and always fits together.
 */

/** The kinds of land the studio can draw behind the opening of a site. */
export const landscapeKinds = [
  'hills',
  'city',
  'sea',
  'forest',
  'mountains',
  'fair',
  'space',
] as const;
export type LandscapeKind = (typeof landscapeKinds)[number];

export const dayTimes = ['dawn', 'day', 'dusk', 'night'] as const;
export type DayTime = (typeof dayTimes)[number];

export interface Landscape {
  kind: LandscapeKind;
  time: DayTime;
}

/** The land of each direction, used when the world of the site does not name its own. */
export const directionLand: Readonly<Record<DirectionId, Landscape>> = {
  'night-fair': { kind: 'fair', time: 'night' },
  'morning-street': { kind: 'city', time: 'dawn' },
  'golden-hills': { kind: 'hills', time: 'dusk' },
  'lantern-night': { kind: 'hills', time: 'night' },
  editorial: { kind: 'city', time: 'day' },
  swiss: { kind: 'mountains', time: 'day' },
  'riso-zine': { kind: 'city', time: 'dusk' },
  botanical: { kind: 'forest', time: 'day' },
  'quiet-luxury': { kind: 'sea', time: 'night' },
  'retro-poster': { kind: 'mountains', time: 'dusk' },
  playful: { kind: 'hills', time: 'day' },
  ceramic: { kind: 'sea', time: 'dawn' },
  coastal: { kind: 'sea', time: 'day' },
  notebook: { kind: 'forest', time: 'dawn' },
  craft: { kind: 'forest', time: 'dusk' },
  'retro-future': { kind: 'space', time: 'night' },
};

/** The two directions offered as another style: one near in feeling, one that surprises. */
export const directionNeighbours: Readonly<
  Record<DirectionId, readonly [DirectionId, DirectionId]>
> = {
  'night-fair': ['retro-poster', 'lantern-night'],
  'morning-street': ['ceramic', 'retro-poster'],
  'golden-hills': ['coastal', 'lantern-night'],
  'lantern-night': ['quiet-luxury', 'golden-hills'],
  editorial: ['ceramic', 'quiet-luxury'],
  swiss: ['editorial', 'retro-future'],
  'riso-zine': ['playful', 'retro-poster'],
  botanical: ['ceramic', 'craft'],
  'quiet-luxury': ['editorial', 'lantern-night'],
  'retro-poster': ['craft', 'night-fair'],
  playful: ['riso-zine', 'coastal'],
  ceramic: ['morning-street', 'editorial'],
  coastal: ['golden-hills', 'quiet-luxury'],
  notebook: ['playful', 'editorial'],
  craft: ['botanical', 'retro-poster'],
  'retro-future': ['lantern-night', 'riso-zine'],
};

/** The drawing that fits a kind of section (only where a drawing says something). */
export const patternDrawings: Partial<Record<PatternId, IllustrationId>> = {
  schedule: 'calendar',
  contact: 'envelope',
  steps: 'arrow',
  faq: 'notebook',
  team: 'people',
};

/** The theme a direction gives a site, with fonts the studio has. */
export function directionTokens(direction: Direction, fonts: ReadonlySet<string>): TokensPatch {
  return {
    colors: { ...direction.colors },
    fonts: {
      heading: pickFont(direction.fonts.heading, fonts),
      body: pickFont(direction.fonts.body, fonts),
    },
    radii: { ...direction.radii },
    spacing: { unit: direction.spacing },
  };
}

export interface StyleChoice {
  id: DirectionId;
  name: string;
  tokens: TokensPatch;
}

/** The other styles a site can be shown in with one press, each with its whole theme. */
export function otherStyles(
  direction: Direction,
  fonts: ReadonlySet<string>,
  language: 'bg' | 'en',
): StyleChoice[] {
  return directionNeighbours[direction.id].map((id) => ({
    id,
    name: directions[id].name[language],
    tokens: directionTokens(directions[id], fonts),
  }));
}
