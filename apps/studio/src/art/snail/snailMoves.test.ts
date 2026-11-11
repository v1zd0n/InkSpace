import { describe, expect, it } from 'vitest';

import {
  feelingFrame,
  moveDuration,
  moveFrame,
  sequenceDone,
  sequenceFrame,
  sheetIds,
  sheetUrl,
  snailFeelings,
  snailMoves,
  standingFrame,
} from './snailMoves';

describe('the snail moves', () => {
  it('has a picture for every sheet and uses all eleven', () => {
    for (const sheet of sheetIds) expect(sheetUrl(sheet), sheet).not.toBe('');
    const used = new Set<string>(['10']);
    for (const move of Object.values(snailMoves)) {
      for (const frame of move.frames) used.add(frame.sheet);
    }
    for (let heading = 0; heading < 8; heading += 1) {
      used.add(standingFrame((heading * Math.PI) / 4).sheet);
    }
    expect([...used].sort()).toEqual([...sheetIds]);
  });

  it('only points at the sixteen cells of a sheet', () => {
    for (const [name, move] of Object.entries(snailMoves)) {
      for (const frame of [...move.frames, move.still]) {
        expect(frame.cell, name).toBeGreaterThanOrEqual(0);
        expect(frame.cell, name).toBeLessThan(16);
      }
    }
  });

  it('loops a loop and holds the last frame of a move that plays once', () => {
    const talk = snailMoves.talk;
    expect(moveFrame(talk, 0)).toEqual({ sheet: '07', cell: 8 });
    expect(moveFrame(talk, 1000 / talk.fps)).toEqual({ sheet: '07', cell: 9 });
    expect(moveFrame(talk, moveDuration(talk))).toEqual({ sheet: '07', cell: 8 });
    const wave = snailMoves.wave;
    expect(moveFrame(wave, moveDuration(wave) * 3)).toEqual({ sheet: '09', cell: 7 });
    expect(moveFrame(wave, -50)).toEqual({ sheet: '09', cell: 0 });
  });

  it('plays moves one after another, a loop once round unless it is the last', () => {
    const crawl = moveDuration(snailMoves.crawlSide);
    expect(sequenceFrame(['crawlSide', 'wave'], 0)).toEqual({ sheet: '04', cell: 0 });
    expect(sequenceFrame(['crawlSide', 'wave'], crawl + 1)).toEqual({ sheet: '09', cell: 0 });
    expect(sequenceDone(['crawlSide', 'wave'], crawl)).toBe(false);
    expect(sequenceDone(['crawlSide', 'wave'], crawl + moveDuration(snailMoves.wave))).toBe(true);
    expect(sequenceDone(['think'], 1e9)).toBe(false);
  });

  it('stands turned the way it goes, mirrored to the left', () => {
    expect(standingFrame(0)).toEqual({ sheet: '01', cell: 2 });
    expect(standingFrame(Math.PI)).toEqual({ sheet: '01', cell: 2, flip: true });
    expect(standingFrame(Math.PI / 2)).toEqual({ sheet: '01', cell: 0 });
    expect(standingFrame(-Math.PI / 2)).toEqual({ sheet: '03', cell: 4 });
    expect(standingFrame(Math.PI * 2 + 0.1)).toEqual(standingFrame(0.1));
  });

  it('has sixteen feelings, one for each cell of sheet 10', () => {
    expect(snailFeelings).toHaveLength(16);
    expect(feelingFrame('happy')).toEqual({ sheet: '10', cell: 0 });
    expect(feelingFrame('shrug')).toEqual({ sheet: '10', cell: 15 });
  });
});
