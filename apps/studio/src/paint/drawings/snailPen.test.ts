import { describe, expect, it } from 'vitest';

import { brushTip, standingFoot } from '../../art/snail/snailMoves';
import {
  crawlSpeed,
  crawlTo,
  entryPoint,
  longestCrawl,
  newWalker,
  paintAt,
  standAfter,
  standingDone,
  turnToward,
  wait,
  walkerPose,
} from './snailPen';

describe('the snail on the painting', () => {
  it('turns the short way round, by at most so much', () => {
    expect(turnToward(0, 0.1, 1)).toBeCloseTo(0.1);
    expect(turnToward(0, 2, 0.5)).toBeCloseTo(0.5);
    // From just below "right" to just above it: through 0, not all the way round.
    expect(turnToward(0.1, Math.PI * 2 - 0.1, 0.05)).toBeCloseTo(0.05);
  });

  it('comes in beside the lower left corner of the box, on the painting', () => {
    expect(
      entryPoint({ x: 300, y: 100, width: 200, height: 200 }, { width: 1000, height: 600 }),
    ).toEqual({ x: 240, y: 330 });
    expect(
      entryPoint({ x: 0, y: 400, width: 200, height: 200 }, { width: 1000, height: 600 }),
    ).toEqual({ x: 24, y: 576 });
  });

  it('crawls to where a line starts, turned the way it goes, and says the time left', () => {
    const snail = newWalker({ x: 0, y: 0 });
    expect(crawlTo(snail, { x: 0, y: 100 }, 100)).toBe(0);
    expect(snail.mode).toBe('crawl');
    expect(snail.at.y).toBeCloseTo(crawlSpeed * 100);
    expect(snail.heading).toBeGreaterThan(0);
    const left = crawlTo(snail, { x: 0, y: 100 }, 1000);
    expect(left).toBeGreaterThan(0);
    expect(snail.at).toEqual({ x: 0, y: 100 });
    // Already there: all the time is left.
    expect(crawlTo(snail, { x: 0, y: 100 }, 40)).toBe(40);
  });

  it('crawls a long way faster, so no crawl takes long', () => {
    const snail = newWalker({ x: 0, y: 0 });
    let time = 0;
    while (crawlTo(snail, { x: 5000, y: 0 }, 16) === 0) time += 16;
    expect(time).toBeLessThanOrEqual(longestCrawl);
  });

  it('paints with the tip of its brush, turned along the line', () => {
    const snail = newWalker({ x: 0, y: 0 }, 0);
    paintAt(snail, { x: 0, y: 10 }, 200);
    expect(snail.mode).toBe('paint');
    expect(snail.at).toEqual({ x: 0, y: 10 });
    expect(snail.heading).toBeCloseTo(Math.PI / 2);
    const pose = walkerPose(snail);
    expect(pose.look).toMatchObject({ kind: 'top', frame: { sheet: '05' } });
    expect(pose.anchor).toEqual(brushTip['05']);
    expect(pose.angle).toBeCloseTo(Math.PI);
  });

  it('stands up only after a moment of waiting, turned the way it went, then does its moves', () => {
    const snail = newWalker({ x: 0, y: 0 });
    paintAt(snail, { x: -10, y: 0 }, 400);
    wait(snail, ['think'], standAfter / 2);
    expect(snail.mode).toBe('paint');
    wait(snail, ['think'], standAfter);
    expect(snail.mode).toBe('stand');
    expect(walkerPose(snail)).toMatchObject({
      look: { kind: 'still', picture: { still: 'facingRight' } },
      flip: true,
      anchor: standingFoot,
      angle: 0,
    });
    wait(snail, ['think'], 400);
    expect(walkerPose(snail)).toMatchObject({
      look: { kind: 'clip', picture: { clip: 'think' }, loop: true },
      flip: true,
    });
    expect(standingDone(snail)).toBe(false);
  });

  it('plays a clip once before the next move, and tells a new move by its step', () => {
    const snail = newWalker({ x: 0, y: 0 });
    wait(snail, ['happy', 'goHome'], 400);
    const first = walkerPose(snail).look;
    expect(first).toMatchObject({ kind: 'clip', picture: { clip: 'happy' }, loop: false });
    wait(snail, ['think'], 400);
    const second = walkerPose(snail).look;
    expect(second.kind === 'clip' && first.kind === 'clip' && second.step !== first.step).toBe(
      true,
    );
  });

  it('comes to the end of what it does standing, unless it is a loop', () => {
    const snail = newWalker({ x: 0, y: 0 });
    wait(snail, ['happy', 'goHome'], 100);
    expect(standingDone(snail)).toBe(false);
    wait(snail, ['happy', 'goHome'], 5000);
    expect(standingDone(snail)).toBe(true);
    expect(walkerPose(snail).look).toEqual({ kind: 'still', picture: { still: 'inShell' } });
  });

  it('crawls seen from above, placed by the brush tip', () => {
    const snail = newWalker({ x: 0, y: 0 }, 0);
    crawlTo(snail, { x: 100, y: 0 }, 16);
    expect(walkerPose(snail)).toMatchObject({
      look: { kind: 'top', frame: { sheet: '04' } },
      anchor: brushTip['04'],
      flip: false,
    });
  });
});
