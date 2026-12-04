import { applyOp, type Block, type Operation, type Page } from '@ssb/schema';
import { create } from 'zustand';

/**
 * The snail builds in front of people (A18): the operations of a proposal, or the home page of a
 * site it made, are played one by one in the preview on a copy of the page, with a cursor for
 * each kind of work. Every frame of the show is the base page with operations applied (never a
 * page changed by hand); the open page itself only changes on Accept, as before.
 */

/** The kinds of work, each with its own cursor and label. */
export type StepKind = 'add' | 'type' | 'paint' | 'move' | 'remove' | 'tune';

/** Text props that are typed letter by letter. */
const typedKeys = new Set([
  'text',
  'label',
  'title',
  'subtitle',
  'author',
  'role',
  'caption',
  'question',
  'answer',
  'heading',
  'description',
]);
/** Colours, and pictures painted into a block. */
const paintKey =
  /tone|colou?r|background|overlay|variant|theme|image|src|backdrop|character|photo/i;

/** The text an operation writes, to be typed: its prop and the words. Null for other work. */
export function typedText(op: Operation): { key: string; text: string } | null {
  const props: Record<string, unknown> | null =
    op.type === 'updateProps' ? op.patch : op.type === 'insert' ? op.block.props : null;
  if (!props) return null;
  // A section's or column's label names it for screen readers; only a button shows its label.
  const container = op.type === 'insert' && op.block.type !== 'button';
  for (const [key, value] of Object.entries(props)) {
    if (container && key === 'label') continue;
    if (typedKeys.has(key) && typeof value === 'string' && value.trim() && !value.includes('<'))
      return { key, text: value };
  }
  return null;
}

/** What kind of work an operation is, for its cursor and label. */
export function stepKind(op: Operation): StepKind {
  switch (op.type) {
    case 'insert':
      return 'add';
    case 'remove':
      return 'remove';
    case 'move':
      return 'move';
    case 'updateStyle':
      return Object.keys(op.patch).some((key) => paintKey.test(key)) ? 'paint' : 'tune';
    case 'updateProps':
      if (typedText(op)) return 'type';
      return Object.keys(op.patch).some((key) => paintKey.test(key)) ? 'paint' : 'tune';
    default:
      return 'tune';
  }
}

/** Where the cursor points: a block (its top, middle or bottom edge), or the top of the page. */
export interface CursorTarget {
  id: string | null;
  edge: 'top' | 'center' | 'bottom';
}

/** Where a block goes in: under the block before it, or at the top of its parent. */
export function landingTarget(page: Page, parentId: string, index: number): CursorTarget {
  const parent = findIn(page.root, parentId);
  const before = parent?.children[index - 1];
  if (before) return { id: before.id, edge: 'bottom' };
  if (!parent || parent.id === page.root.id) return { id: null, edge: 'top' };
  return { id: parent.id, edge: 'top' };
}

function findIn(block: Block, id: string): Block | null {
  if (block.id === id) return block;
  for (const child of block.children) {
    const found = findIn(child, id);
    if (found) return found;
  }
  return null;
}

/** Up to `most` growing beginnings of a text, ending with the whole text, cut between words. */
export function typingChunks(text: string, most = 12): string[] {
  const words = text.split(/(?<=\s)/);
  if (words.length <= 1) {
    const size = Math.max(1, Math.ceil(text.length / Math.min(most, 6)));
    const chunks: string[] = [];
    for (let end = size; end < text.length; end += size) chunks.push(text.slice(0, end));
    return [...chunks, text];
  }
  const per = Math.ceil(words.length / most);
  const chunks: string[] = [];
  for (let end = per; end < words.length; end += per) chunks.push(words.slice(0, end).join(''));
  return [...chunks, text];
}

/** The operation with only the beginning of its text written. */
export function withPartialText(op: Operation, key: string, text: string): Operation {
  if (op.type === 'updateProps') return { ...op, patch: { ...op.patch, [key]: text } };
  if (op.type === 'insert')
    return { ...op, block: { ...op.block, props: { ...op.block.props, [key]: text } } };
  return op;
}

/** One picture of the show: the base page with `applied` operations and maybe a partial one. */
export interface ShowFrame {
  /** The step (operation) this frame belongs to. */
  step: number;
  applied: number;
  partial: Operation | null;
  kind: StepKind;
  cursor: CursorTarget;
  /** How long the frame stays at normal speed, in ms. */
  duration: number;
  /** The cursor jumps instead of gliding (less motion, or the first frame). */
  still: boolean;
}

export const showTiming = { travel: 800, act: 700, ink: 1400, type: 90, calm: 1200 } as const;

/** Whether an operation puts in a whole part at once: it is inked in, not dropped in. */
export function isInked(op: Operation | undefined): boolean {
  return op?.type === 'insert' && op.block.children.length > 0;
}

/** The block that is inked in by a frame, at the moment it lands; null for other frames. */
export function inkedBlock(ops: readonly Operation[], frame: ShowFrame): string | null {
  const op = ops[frame.step];
  return frame.partial === null &&
    frame.applied === frame.step + 1 &&
    op?.type === 'insert' &&
    isInked(op)
    ? op.block.id
    : null;
}

/** The layers of a scene's land, from the sky to the feet. */
export const sceneLayers = ['backdrop', 'midground', 'foreground', 'character'] as const;

/** The layer of a scene a frame paints in, at the moment it lands; null for other frames. */
export function paintedLayer(
  ops: readonly Operation[],
  frame: ShowFrame,
): { id: string; layer: string } | null {
  const op = ops[frame.step];
  if (frame.partial || frame.applied !== frame.step + 1 || op?.type !== 'updateProps') return null;
  const layer = sceneLayers.find((prop) => typeof op.patch[prop] === 'string' && op.patch[prop]);
  return layer ? { id: op.id, layer } : null;
}

/**
 * The frames that play `ops` on `base`: for each operation the cursor first goes to where the
 * work is, then the work happens (text typed a few words at a time). With less motion each
 * operation is one still frame that stays a little longer.
 */
export function showFrames(base: Page, ops: readonly Operation[], calm: boolean): ShowFrame[] {
  const frames: ShowFrame[] = [];
  let page = base;
  ops.forEach((op, step) => {
    const kind = stepKind(op);
    const after = applyOp(page, op).page;
    const own: CursorTarget = {
      id: op.type === 'insert' ? op.block.id : op.type === 'remove' ? null : op.id,
      edge: 'center',
    };
    if (calm) {
      const cursor = op.type === 'remove' ? { id: op.id, edge: 'center' as const } : own;
      frames.push({
        step,
        applied: step + 1,
        partial: null,
        kind,
        cursor,
        duration: showTiming.calm,
        still: true,
      });
      page = after;
      return;
    }
    const approach: CursorTarget =
      op.type === 'insert'
        ? landingTarget(page, op.parentId, op.index)
        : { id: op.id, edge: 'center' };
    frames.push({
      step,
      applied: step,
      partial: null,
      kind,
      cursor: approach,
      duration: showTiming.travel,
      still: false,
    });
    const typed = typedText(op);
    if (typed) {
      for (const chunk of typingChunks(typed.text).slice(0, -1)) {
        frames.push({
          step,
          applied: step,
          partial: withPartialText(op, typed.key, chunk),
          kind: 'type',
          cursor: own,
          duration: showTiming.type,
          still: false,
        });
      }
    }
    frames.push({
      step,
      applied: step + 1,
      partial: null,
      kind: typed ? 'type' : kind,
      cursor: op.type === 'remove' ? approach : own,
      duration: isInked(op) ? showTiming.ink : showTiming.act,
      still: false,
    });
    page = after;
  });
  return frames;
}

/** The page a frame shows. */
export function framePage(base: Page, ops: readonly Operation[], frame: ShowFrame): Page {
  const page = applyAll(base, ops.slice(0, frame.applied));
  return frame.partial ? applyOp(page, frame.partial).page : page;
}

/** A page with every operation of a show done. */
export function applyAll(base: Page, ops: readonly Operation[]): Page {
  return ops.reduce((page, op) => applyOp(page, op).page, base);
}

/** The blocks the show has touched so far, the one worked on now first. */
export function frameChanged(ops: readonly Operation[], frame: ShowFrame): string[] {
  const ids: string[] = [];
  const add = (id: string | null) => {
    if (id && !ids.includes(id)) ids.push(id);
  };
  add(frame.cursor.id);
  for (const op of ops.slice(0, frame.applied)) {
    if (op.type === 'insert') add(op.block.id);
    else if (op.type !== 'remove') add(op.id);
  }
  return ids;
}

/**
 * The opening of a site, assembled in front of people: the empty scene, then its words and its
 * land layer by layer. The other parts come whole (they are inked in).
 */
function openingOperations(parentId: string, index: number, block: Block): Operation[] {
  if (block.type !== 'scene') return expandInserts([{ type: 'insert', parentId, index, block }]);
  const bare = { ...block.props };
  const layers = sceneLayers.filter((prop) => bare[prop]);
  for (const prop of layers) delete bare[prop];
  const [first, ...words] = expandInserts([
    { type: 'insert', parentId, index, block: { ...block, props: bare } },
  ]);
  return [
    first!,
    ...layers.map((prop): Operation => ({
      type: 'updateProps',
      id: block.id,
      patch: { [prop]: block.props[prop] },
    })),
    ...words,
  ];
}

/**
 * A page built again from nothing, for the show of a site the snail made: the base is the page
 * without blocks, and the operations put in each part, in reading order. The opening is
 * assembled piece by piece; each part after it comes whole, so a site is built in under a minute.
 */
export function rebuildOperations(page: Page): { base: Page; ops: Operation[] } {
  let base = page;
  for (const child of page.root.children)
    base = applyOp(base, { type: 'remove', id: child.id }).page;
  const opening = page.root.children.findIndex((block) => block.children.length > 0);
  const ops = page.root.children.flatMap((block, index): Operation[] =>
    index === opening
      ? openingOperations(page.root.id, index, block)
      : [{ type: 'insert', parentId: page.root.id, index, block }],
  );
  return { base, ops };
}

/**
 * The same change with every inserted block that has children put in piece by piece: the block
 * first without children, then each child (and theirs), so the show assembles a section in
 * front of people. Applied in order, it makes the same page as the operations given.
 */
export function expandInserts(ops: readonly Operation[]): Operation[] {
  const out: Operation[] = [];
  const add = (parentId: string, index: number, block: Block) => {
    out.push({ type: 'insert', parentId, index, block: { ...block, children: [] } });
    block.children.forEach((child, at) => add(block.id, at, child));
  };
  for (const op of ops) {
    if (op.type === 'insert' && op.block.children.length) add(op.parentId, op.index, op.block);
    else out.push(op);
  }
  return out;
}

export const showSpeeds = [1, 2, 4] as const;
export type ShowSpeed = (typeof showSpeeds)[number];

/** A show being played. */
export interface Show {
  /** The proposal it plays, or `site:<page id>` for a site the snail made. */
  id: string;
  pageId: string;
  base: Page;
  ops: Operation[];
  /** What each step does, in words, said when it starts. */
  sentences: string[];
  /** Said at the end instead of "Готово" (what the change did, when it was put in). */
  endText?: string;
  frames: ShowFrame[];
  index: number;
}

interface ShowState {
  show: Show | null;
  speed: ShowSpeed;
  /** Shows already played, so a proposal shown again is not played again. */
  played: readonly string[];
  /** How the last show ended: played out or shown all at once, or put away with its proposal. */
  ended: 'done' | 'cancelled' | null;
  /** A whole site was just built to its end: the snail is glad and people are shown around. */
  finale: string | null;
  endFinale(): void;
  start(show: Omit<Show, 'frames' | 'index'>, calm: boolean): void;
  /** The next frame; false when the show has ended. */
  next(): boolean;
  faster(): ShowSpeed;
  /** Shows everything at once (the end is said). */
  stop(): void;
  /** Ends the show quietly: its proposal was decided, or another page opened. */
  cancel(): void;
  reset(): void;
}

/** The show the preview plays, shared by the preview, its controls and the chat. */
export const useBuildShow = create<ShowState>()((set, get) => ({
  show: null,
  speed: 1,
  played: [],
  ended: null,
  finale: null,
  endFinale: () => set({ finale: null }),
  start: (show, calm) => {
    const frames = showFrames(show.base, show.ops, calm);
    set((state) => ({
      show: frames.length ? { ...show, frames, index: 0 } : null,
      ended: null,
      finale: null,
      played: state.played.includes(show.id) ? state.played : [...state.played, show.id],
    }));
  },
  next: () => {
    const { show } = get();
    if (!show) return false;
    if (show.index + 1 >= show.frames.length) {
      const still = show.frames.every((frame) => frame.still);
      set({
        show: null,
        ended: 'done',
        finale: show.id.startsWith('site:') && !still ? show.id : null,
      });
      return false;
    }
    set({ show: { ...show, index: show.index + 1 } });
    return true;
  },
  faster: () => {
    const speed = showSpeeds[(showSpeeds.indexOf(get().speed) + 1) % showSpeeds.length]!;
    set({ speed });
    return speed;
  },
  stop: () => set((state) => (state.show ? { show: null, ended: 'done' } : state)),
  cancel: () => set((state) => (state.show ? { show: null, ended: 'cancelled' } : state)),
  reset: () => set({ show: null, speed: 1, played: [], ended: null, finale: null }),
}));
