/**
 * The assistant's snail in motion: eleven sheets of 4 × 4 frames (src/art/snail, cut from the
 * generated sheets, 256 px a frame), and the moves made of them. Frames are read left to right,
 * top to bottom; every frame faces right (a flip faces it left). The snail is decoration: what it
 * does is always said in words too.
 */
const files = import.meta.glob<string>('./snail-*.webp', { eager: true, import: 'default' });

export const sheetIds = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'] as const;
export type SheetId = (typeof sheetIds)[number];

/** The size of a frame on its sheet, in pixels. */
export const frameSize = 256;

export interface SnailFrame {
  sheet: SheetId;
  /** 0–15, left to right and top to bottom. */
  cell: number;
  /** Mirrored: facing left. */
  flip?: boolean;
}

export interface SnailMove {
  frames: readonly SnailFrame[];
  /** Frames a second. */
  fps: number;
  /** Plays again and again (while what it shows lasts); else it stops on its last frame. */
  loop: boolean;
  /** The frame shown still when less motion is asked for. */
  still: SnailFrame;
}

export function sheetUrl(sheet: SheetId): string {
  return files[`./snail-${sheet}.webp`] ?? '';
}

const cells = (sheet: SheetId, list: readonly number[]): SnailFrame[] =>
  list.map((cell) => ({ sheet, cell }));
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

function move(
  sheet: SheetId,
  list: readonly number[],
  fps: number,
  loop: boolean,
  still = list[0]!,
): SnailMove {
  return { frames: cells(sheet, list), fps, loop, still: { sheet, cell: still } };
}

export const snailMoves = {
  /** Turns once around, from facing us back to facing us (01, standing). */
  turn: move('01', [0, 1, 2, 5, 4, 3, 6, 7, 0], 10, false),
  /** Crawls in profile, to the right (04, top rows). */
  crawlSide: move('04', range(0, 7), 10, true),
  /** Crawls turned three-quarters to us (02). */
  crawlTurned: move('02', range(0, 15), 12, true, 0),
  /** A few steps towards us, then still (03, lower rows). */
  arrive: move('03', [8, 9, 10, 11, 12], 8, false, 12),
  /** Crawls seen from above, heading up; turned to any direction on the painting (04). */
  crawlTop: move('04', range(8, 15), 10, true, 8),
  /** Paints at the ground in front of him, in profile (05, top rows). */
  paintSide: move('05', range(0, 7), 10, true, 3),
  /** Paints seen from above, the brush ahead on his right; turned like crawlTop (05). */
  paintTop: move('05', range(8, 15), 12, true, 8),
  /** Looks at the brush and readies its tip (06, top rows). */
  prepare: move('06', range(0, 7), 8, false, 0),
  /** Dips the brush in the paints of the palette (06, lower rows). */
  dip: move('06', range(8, 15), 8, true, 10),
  /** Breathes, blinks and taps the palette once (07, top rows). */
  idle: move('07', range(0, 7), 8, false, 0),
  /** Attentive pose while the microphone is receiving a phrase. */
  listen: move('07', [0], 1, true, 0),
  /** Talks (07, lower rows). */
  talk: move('07', range(8, 15), 10, true, 8),
  /** Thinks, the brush at his chin (08, top rows). */
  think: move('08', range(0, 7), 7, true, 2),
  /** Hops for joy, paint flying from the brush (08, lower rows). */
  happy: move('08', range(8, 15), 10, false, 8),
  /** Waves hello (09, top rows). */
  wave: move('09', range(0, 7), 10, false, 1),
  /** Hides in his shell and comes out again (09, lower rows). */
  hide: move('09', range(8, 15), 8, false, 15),
  /** Goes into his shell and stays there: the end of a drawing on the painting (09). */
  goHome: move('09', range(8, 11), 8, false, 11),
  /** Falls asleep: one slow breath, then still with his eyes closed (11, top rows). */
  sleep: move('11', range(0, 7), 5, false, 0),
  /** Wakes up with a start (11, lower rows). */
  startle: move('11', range(8, 15), 10, false, 15),
} satisfies Record<string, SnailMove>;

export type SnailMoveName = keyof typeof snailMoves;

/** The sixteen faces and gestures of sheet 10, each a still frame. */
export const snailFeelings = [
  'happy',
  'laughing',
  'surprised',
  'sad',
  'confused',
  'proud',
  'sleepy',
  'listening',
  'oops',
  'pointLeft',
  'pointRight',
  'pointUp',
  'pointDown',
  'thumbsUp',
  'clapping',
  'shrug',
] as const;
export type SnailFeeling = (typeof snailFeelings)[number];

export function feelingFrame(feeling: SnailFeeling): SnailFrame {
  return { sheet: '10', cell: snailFeelings.indexOf(feeling) };
}

/** How long a move plays once, in milliseconds. */
export function moveDuration(move: SnailMove): number {
  return (move.frames.length * 1000) / move.fps;
}

/** The frame of a move after `ms` milliseconds: looping, or held on the last one. */
export function moveFrame(move: SnailMove, ms: number): SnailFrame {
  const count = move.frames.length;
  const index = Math.floor((Math.max(0, ms) * move.fps) / 1000);
  return move.frames[move.loop ? index % count : Math.min(index, count - 1)]!;
}

/**
 * Moves played one after another: each but the last plays once (a loop, one round); the last
 * loops if it is a loop, else it stays on its last frame. The frame after `ms` milliseconds.
 */
export function sequenceFrame(names: readonly SnailMoveName[], ms: number): SnailFrame {
  let left = Math.max(0, ms);
  for (let index = 0; index < names.length - 1; index += 1) {
    const current = snailMoves[names[index]!];
    const length = moveDuration(current);
    if (left < length) return moveFrame(current, left);
    left -= length;
  }
  return moveFrame(snailMoves[names[names.length - 1] ?? 'idle'], left);
}

/** Whether a sequence has come to rest (its last move is no loop and has played). */
export function sequenceDone(names: readonly SnailMoveName[], ms: number): boolean {
  const last = snailMoves[names[names.length - 1] ?? 'idle'];
  if (last.loop) return false;
  return ms >= names.reduce((sum, name) => sum + moveDuration(snailMoves[name]), 0);
}

/**
 * Standing, seen a little from above, turned the way he goes on the painting (`heading` in
 * radians: 0 to the right, π/2 down). From the turnaround sheets 01 and 03.
 */
export function standingFrame(heading: number): SnailFrame {
  const eighth = Math.round(heading / (Math.PI / 4));
  const way = ((eighth % 8) + 8) % 8;
  const poses: SnailFrame[] = [
    { sheet: '01', cell: 2 }, // right
    { sheet: '01', cell: 8 }, // down and right
    { sheet: '01', cell: 0 }, // down, towards us
    { sheet: '01', cell: 14 }, // down and left
    { sheet: '01', cell: 2, flip: true }, // left
    { sheet: '03', cell: 1 }, // up and left
    { sheet: '03', cell: 4 }, // up, away from us
    { sheet: '03', cell: 5 }, // up and right
  ];
  return poses[way]!;
}

/**
 * Where the brush tip is in the frames seen from above, in the frame's pixels: the snail on the
 * painting is placed and turned around it, so the line comes out of the brush.
 */
export const brushTip: Partial<Record<SheetId, { x: number; y: number }>> = {
  '04': { x: 213, y: 47 },
  '05': { x: 181, y: 14 },
};

/** Where the snail stands in a standing frame: the middle of the bottom of his body. */
export const standingFoot = { x: 128, y: 244 };
