import type { Box, Point } from '@ssb/paint';

import {
  brushTip,
  type SheetFrame,
  type SnailMoveName,
  type SnailPicture,
  sequenceDone,
  sequenceStep,
  snailMoves,
  standingFacing,
  standingFoot,
  topFrame,
} from '../../art/snail/snailMoves';

/**
 * The snail that draws the assistant's drawings on the painting. Seen from above, it crawls to
 * where a line starts, turned the way it goes (any direction), and paints the line with the tip
 * of its brush; while it waits it stands up, turned to where it went, and thinks or dips the brush
 * in its palette. Its place is the tip of the brush, so the line always comes out of the brush.
 */

export type WalkerMode = 'crawl' | 'paint' | 'stand';

export interface Walker {
  /** Where the brush tip is, on the painting. */
  at: Point;
  /** The way it faces, in radians: 0 to the right, π/2 down. */
  heading: number;
  mode: WalkerMode;
  /** Milliseconds in this mode (or this standing sequence), for its frames. */
  clock: number;
  /** What it does standing: moves one after another. */
  standing: readonly SnailMoveName[];
  /** How far the crawl was when it began, in painting pixels. */
  trip: number;
  /** Milliseconds waited with nothing to do; it stands up only after a moment. */
  waited: number;
}

/** Painting pixels a millisecond when crawling, and the longest a crawl takes. */
export const crawlSpeed = 0.45;
export const longestCrawl = 900;
/** Radians a millisecond it turns at most, crawling. */
const turnSpeed = 0.01;
/** Milliseconds of nothing to do before it stands up. */
export const standAfter = 250;
/** Milliseconds it shows the way it faces before what it does standing. */
const turnUp = 300;

export function newWalker(at: Point, heading = 0): Walker {
  return {
    at: { ...at },
    heading,
    mode: 'stand',
    clock: 0,
    standing: ['think'],
    trip: 0,
    waited: standAfter,
  };
}

/** The angle `from` turned towards `to` by at most `most` radians, the short way round. */
export function turnToward(from: number, to: number, most: number): number {
  let difference = (to - from) % (Math.PI * 2);
  if (difference > Math.PI) difference -= Math.PI * 2;
  if (difference < -Math.PI) difference += Math.PI * 2;
  if (Math.abs(difference) <= most) return to;
  return from + Math.sign(difference) * most;
}

/** Where it comes in for a drawing: beside the lower left corner of its box, on the painting. */
export function entryPoint(box: Box, painting: { width: number; height: number }): Point {
  const margin = 24;
  return {
    x: Math.min(Math.max(box.x - 60, margin), painting.width - margin),
    y: Math.min(Math.max(box.y + box.height + 30, margin), painting.height - margin),
  };
}

/**
 * Crawls towards a point for `ms` milliseconds: the milliseconds left once it is there (0 while
 * it is still on the way). A long way is crawled faster, so no crawl takes long.
 */
export function crawlTo(walker: Walker, target: Point, ms: number): number {
  const dx = target.x - walker.at.x;
  const dy = target.y - walker.at.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.5) {
    walker.at = { ...target };
    return ms;
  }
  if (walker.mode !== 'crawl') {
    walker.mode = 'crawl';
    walker.clock = 0;
    walker.trip = distance;
  }
  walker.waited = 0;
  walker.clock += ms;
  walker.heading = turnToward(walker.heading, Math.atan2(dy, dx), turnSpeed * ms);
  const speed = Math.max(crawlSpeed, walker.trip / longestCrawl);
  const step = speed * ms;
  if (step >= distance) {
    walker.at = { ...target };
    return ms - distance / speed;
  }
  walker.at = { x: walker.at.x + (dx / distance) * step, y: walker.at.y + (dy / distance) * step };
  return 0;
}

/** Paints: the brush tip goes to the point of the line, turned the way the line goes. */
export function paintAt(walker: Walker, point: Point, ms: number): void {
  if (walker.mode !== 'paint') {
    walker.mode = 'paint';
    walker.clock = 0;
  }
  walker.waited = 0;
  walker.clock += ms;
  const dx = point.x - walker.at.x;
  const dy = point.y - walker.at.y;
  if (Math.hypot(dx, dy) > 0.8) {
    walker.heading = turnToward(walker.heading, Math.atan2(dy, dx), turnSpeed * 2 * ms);
  }
  walker.at = { ...point };
}

/** Nothing to do for `ms` milliseconds: after a moment it stands up and does `moves`. */
export function wait(walker: Walker, moves: readonly SnailMoveName[], ms: number): void {
  walker.waited += ms;
  if (walker.waited < standAfter) return;
  if (walker.mode !== 'stand' || walker.standing.join() !== moves.join()) {
    // From crawling or painting it first stands up turned the way it went; between two standing
    // moves it goes straight on.
    walker.clock = walker.mode === 'stand' ? turnUp : 0;
    walker.mode = 'stand';
    walker.standing = moves;
  }
  walker.clock += ms;
}

/** Whether what it does standing has come to its end (a loop never does). */
export function standingDone(walker: Walker): boolean {
  return walker.mode === 'stand' && sequenceDone(walker.standing, walker.clock - turnUp);
}

/**
 * What shows the walker: a frame seen from above (crawling, painting), a clip playing (`ms` into
 * it; `step` changes when another move starts), or a still picture.
 */
export type WalkerLook =
  | { kind: 'top'; frame: SheetFrame }
  | {
      kind: 'clip';
      picture: Extract<SnailPicture, { clip: unknown }>;
      ms: number;
      loop: boolean;
      step: string;
    }
  | { kind: 'still'; picture: SnailPicture };

export interface WalkerPose {
  look: WalkerLook;
  /** The point of the picture placed at the walker's place, in the picture's pixels. */
  anchor: Point;
  /** Turned clockwise, in radians, around the anchor. */
  angle: number;
  flip: boolean;
}

/** The picture that shows the walker now, and how to place it. */
export function walkerPose(walker: Walker): WalkerPose {
  // The frames seen from above head up: turned a quarter more than the heading.
  const angle = walker.heading + Math.PI / 2;
  if (walker.mode === 'crawl') {
    return {
      look: { kind: 'top', frame: topFrame('crawl', walker.clock) },
      anchor: brushTip['04'],
      angle,
      flip: false,
    };
  }
  if (walker.mode === 'paint') {
    return {
      look: { kind: 'top', frame: topFrame('paint', walker.clock) },
      anchor: brushTip['05'],
      angle,
      flip: false,
    };
  }
  if (walker.clock < turnUp) {
    const facing = standingFacing(walker.heading);
    return {
      look: { kind: 'still', picture: { still: facing.still } },
      anchor: standingFoot,
      angle: 0,
      flip: facing.flip,
    };
  }
  const step = sequenceStep(walker.standing, walker.clock - turnUp);
  const move = snailMoves[step.name];
  const last = step.index === walker.standing.length - 1;
  const look: WalkerLook =
    'clip' in move.picture
      ? {
          kind: 'clip',
          picture: move.picture,
          ms: step.ms,
          loop: last && move.loop,
          step: `${walker.standing.join(' ')} ${step.index}`,
        }
      : { kind: 'still', picture: move.picture };
  return {
    look,
    anchor: standingFoot,
    angle: 0,
    // It keeps facing the side it went to.
    flip: Math.cos(walker.heading) < -0.2,
  };
}
