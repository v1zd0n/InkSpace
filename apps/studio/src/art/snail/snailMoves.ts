/**
 * The assistant's snail in motion. Its main states are short clips (src/art/snail/clips: WebM
 * with transparency, cut out of the purple background of the generated videos, 320 px square),
 * each with a still frame of its own (`<name>.webp`, its first frame). Gestures without a clip are
 * still pictures (src/art/snail/stills, cut from the reference sheets onto the same square). Seen
 * from above on the painting the snail still uses the frames of sheets 04 and 05: no clip shows it
 * from that angle. The snail is decoration: what it does is always said in words too.
 */
const clipFiles = import.meta.glob<string>('./clips/*.webm', { eager: true, import: 'default' });
const clipStills = import.meta.glob<string>('./clips/*.webp', { eager: true, import: 'default' });
const stillFiles = import.meta.glob<string>('./stills/*.webp', { eager: true, import: 'default' });
const sheetFiles = import.meta.glob<string>('./snail-*.webp', { eager: true, import: 'default' });

export const clipNames = [
  'idle',
  'listen',
  'think',
  'talk',
  'paint',
  'crawl',
  'wave',
  'happy',
  'sleep',
] as const;
export type ClipName = (typeof clipNames)[number];

/** How long each clip plays once, in milliseconds (24 frames a second). */
export const clipLength: Record<ClipName, number> = {
  idle: 3000,
  listen: 4750,
  think: 6000,
  talk: 3000,
  paint: 2833,
  crawl: 2958,
  wave: 5000,
  happy: 2250,
  sleep: 5792,
};

/** The size of a clip and of a still picture, in pixels (square). */
export const pictureSize = 320;

/** The sixteen faces and gestures of the reference sheet 10, each a still picture. */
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

/** Standing, turned a way, seen a little from above (from the turnaround sheets 01 and 03). */
export const facings = [
  'facingRight',
  'facingDownRight',
  'facingDown',
  'facingDownLeft',
  'facingUpLeft',
  'facingUp',
  'facingUpRight',
] as const;
export type Facing = (typeof facings)[number];

/** Still pictures of gestures without a clip. */
export type StillName = SnailFeeling | Facing | 'inShell' | 'startled';

/** What the snail shows at a moment: a clip, or a still picture. */
export type SnailPicture = { clip: ClipName } | { still: StillName };

export interface SnailMove {
  /** The clip it plays, or a still picture held for `ms`. */
  picture: SnailPicture;
  /** How long it plays once, in milliseconds. */
  ms: number;
  /** Plays again and again (while what it shows lasts); else it rests on its last frame. */
  loop: boolean;
}

export function clipUrl(clip: ClipName): string {
  return clipFiles[`./clips/${clip}.webm`] ?? '';
}

/** The still picture of a clip (its first frame) or of a gesture. */
export function stillUrl(picture: SnailPicture): string {
  if ('clip' in picture) return clipStills[`./clips/${picture.clip}.webp`] ?? '';
  return stillFiles[`./stills/${picture.still}.webp`] ?? '';
}

const clip = (name: ClipName, loop: boolean): SnailMove => ({
  picture: { clip: name },
  ms: clipLength[name],
  loop,
});
const still = (name: StillName, ms: number): SnailMove => ({
  picture: { still: name },
  ms,
  loop: false,
});

export const snailMoves = {
  /** Breathes, blinks and taps the palette once. */
  idle: clip('idle', false),
  /** Listens, with a small nod, while it is spoken to. */
  listen: clip('listen', true),
  /** Thinks, the brush at its chin. */
  think: clip('think', true),
  /** Talks. */
  talk: clip('talk', true),
  /** Paints with short strokes, while a drawing or a picture is made. */
  paint: clip('paint', true),
  /** Crawls (in place: the page moves it). */
  crawl: clip('crawl', true),
  /** A few steps of crawling, then still. */
  arrive: clip('crawl', false),
  /** Waves hello with its brush. */
  wave: clip('wave', false),
  /** Hops for joy at a finished drawing. */
  happy: clip('happy', false),
  /** Falls asleep: slow breaths, then still with its eyes closed. */
  sleep: clip('sleep', false),
  /** In its shell for a moment (play `idle` after it to come out again). */
  hide: still('inShell', 900),
  /** Goes into its shell and stays there: the end of a drawing. */
  goHome: still('inShell', 700),
  /** Wakes up with a start (play `idle` after it to settle). */
  startle: still('startled', 800),
} satisfies Record<string, SnailMove>;

export type SnailMoveName = keyof typeof snailMoves;

export function feelingPicture(feeling: SnailFeeling): SnailPicture {
  return { still: feeling };
}

/** Where a sequence is: the move playing and how long it has played (in its round). */
export interface SequenceStep {
  index: number;
  name: SnailMoveName;
  /** Milliseconds into the move (past its end, for a move that rests). */
  ms: number;
}

/**
 * Moves played one after another: each but the last plays once (a loop, one round); the last
 * loops if it is a loop, else it rests on its last frame. Where it is after `ms` milliseconds.
 */
export function sequenceStep(names: readonly SnailMoveName[], ms: number): SequenceStep {
  const list = names.length ? names : (['idle'] as const);
  let left = Math.max(0, ms);
  for (let index = 0; index < list.length - 1; index += 1) {
    const length = snailMoves[list[index]!].ms;
    if (left < length) return { index, name: list[index]!, ms: left };
    left -= length;
  }
  const index = list.length - 1;
  const last = snailMoves[list[index]!];
  return { index, name: list[index]!, ms: last.loop ? left % last.ms : left };
}

/** Whether a sequence has come to rest (its last move is no loop and has played). */
export function sequenceDone(names: readonly SnailMoveName[], ms: number): boolean {
  const last = snailMoves[names[names.length - 1] ?? 'idle'];
  if (last.loop) return false;
  return ms >= names.reduce((sum, name) => sum + snailMoves[name].ms, 0);
}

/** The picture shown still for a sequence, with less motion: its last move's. */
export function restingPicture(names: readonly SnailMoveName[]): SnailPicture {
  return snailMoves[names[names.length - 1] ?? 'idle'].picture;
}

// ------------------------------------------------------------- seen from above, on the painting

export const sheetIds = ['04', '05'] as const;
export type SheetId = (typeof sheetIds)[number];

/** The size of a frame on its sheet (4 × 4 frames), in pixels. */
export const frameSize = 256;

export function sheetUrl(sheet: SheetId): string {
  return sheetFiles[`./snail-${sheet}.webp`] ?? '';
}

export interface SheetFrame {
  sheet: SheetId;
  /** 0–15, left to right and top to bottom. */
  cell: number;
}

/** Crawling and painting seen from above, heading up (lower rows of sheets 04 and 05). */
export const topMoves = {
  crawl: { sheet: '04', cells: [8, 9, 10, 11, 12, 13, 14, 15], fps: 10 },
  paint: { sheet: '05', cells: [8, 9, 10, 11, 12, 13, 14, 15], fps: 12 },
} as const satisfies Record<string, { sheet: SheetId; cells: readonly number[]; fps: number }>;

/** The frame of a move seen from above after `ms` milliseconds (it loops). */
export function topFrame(kind: keyof typeof topMoves, ms: number): SheetFrame {
  const move = topMoves[kind];
  const index = Math.floor((Math.max(0, ms) * move.fps) / 1000) % move.cells.length;
  return { sheet: move.sheet, cell: move.cells[index]! };
}

/**
 * Where the brush tip is in the frames seen from above, in the frame's pixels: the snail on the
 * painting is placed and turned around it, so the line comes out of the brush.
 */
export const brushTip: Record<SheetId, { x: number; y: number }> = {
  '04': { x: 213, y: 47 },
  '05': { x: 181, y: 14 },
};

/**
 * Standing, turned the way it goes on the painting (`heading` in radians: 0 to the right, π/2
 * down), and whether the picture is mirrored for it.
 */
export function standingFacing(heading: number): { still: Facing; flip: boolean } {
  const eighth = Math.round(heading / (Math.PI / 4));
  const way = ((eighth % 8) + 8) % 8;
  const poses: { still: Facing; flip: boolean }[] = [
    { still: 'facingRight', flip: false },
    { still: 'facingDownRight', flip: false },
    { still: 'facingDown', flip: false },
    { still: 'facingDownLeft', flip: false },
    { still: 'facingRight', flip: true },
    { still: 'facingUpLeft', flip: false },
    { still: 'facingUp', flip: false },
    { still: 'facingUpRight', flip: false },
  ];
  return poses[way]!;
}

/** Where the snail stands in a clip or still picture: the middle of the bottom of its body. */
export const standingFoot = { x: 152, y: 272 };
