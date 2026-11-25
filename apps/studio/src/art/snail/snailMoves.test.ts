import { describe, expect, it } from 'vitest';

import {
  clipLength,
  clipNames,
  clipUrl,
  facings,
  feelingPicture,
  restingPicture,
  sequenceDone,
  sequenceStep,
  sheetIds,
  sheetUrl,
  snailFeelings,
  snailMoves,
  standingFacing,
  stillUrl,
  topFrame,
} from './snailMoves';

describe('the snail moves', () => {
  it('has a clip and its still frame for every main state', () => {
    for (const clip of clipNames) {
      expect(clipUrl(clip), clip).not.toBe('');
      expect(stillUrl({ clip }), clip).not.toBe('');
      expect(clipLength[clip], clip).toBeGreaterThan(1000);
    }
  });

  it('has a still picture for every feeling, facing and gesture without a clip', () => {
    for (const still of [...snailFeelings, ...facings, 'inShell', 'startled'] as const) {
      expect(stillUrl({ still }), still).not.toBe('');
    }
    for (const [name, move] of Object.entries(snailMoves)) {
      expect(stillUrl(move.picture), name).not.toBe('');
    }
  });

  it('keeps the sheets seen from above for the painting', () => {
    for (const sheet of sheetIds) expect(sheetUrl(sheet), sheet).not.toBe('');
    expect(topFrame('crawl', 0)).toEqual({ sheet: '04', cell: 8 });
    expect(topFrame('paint', 1000 / 12)).toEqual({ sheet: '05', cell: 9 });
    // It loops.
    expect(topFrame('crawl', 800)).toEqual({ sheet: '04', cell: 8 });
  });

  it('plays moves one after another, a loop once round unless it is the last', () => {
    const crawl = snailMoves.crawl.ms;
    expect(sequenceStep(['crawl', 'wave'], 0)).toEqual({ index: 0, name: 'crawl', ms: 0 });
    expect(sequenceStep(['crawl', 'wave'], crawl + 1)).toEqual({ index: 1, name: 'wave', ms: 1 });
    expect(sequenceDone(['crawl', 'wave'], crawl)).toBe(false);
    expect(sequenceDone(['crawl', 'wave'], crawl + snailMoves.wave.ms)).toBe(true);
    expect(sequenceDone(['think'], 1e9)).toBe(false);
    // The last move loops round, or rests past its end.
    expect(sequenceStep(['talk'], snailMoves.talk.ms + 10).ms).toBe(10);
    expect(sequenceStep(['wave'], snailMoves.wave.ms + 10).ms).toBe(snailMoves.wave.ms + 10);
  });

  it('rests on the picture of its last move', () => {
    expect(restingPicture(['crawl', 'talk'])).toEqual({ clip: 'talk' });
    expect(restingPicture(['happy', 'goHome'])).toEqual({ still: 'inShell' });
    expect(feelingPicture('proud')).toEqual({ still: 'proud' });
  });

  it('stands turned the way it goes, mirrored to the left', () => {
    expect(standingFacing(0)).toEqual({ still: 'facingRight', flip: false });
    expect(standingFacing(Math.PI)).toEqual({ still: 'facingRight', flip: true });
    expect(standingFacing(Math.PI / 2)).toEqual({ still: 'facingDown', flip: false });
    expect(standingFacing(-Math.PI / 2)).toEqual({ still: 'facingUp', flip: false });
    expect(standingFacing(Math.PI * 2 + 0.1)).toEqual(standingFacing(0.1));
  });
});
