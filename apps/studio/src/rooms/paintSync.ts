import { type Change, createPacer, inOrder } from '@ssb/collab';
import { applyOps, type PaintOp, type Point } from '@ssb/paint';
import { useEffect, useMemo, useState } from 'react';

import type { PaintEngine, PaintStep } from '../paint/PaintEngine';
import { isBlank } from '../paint/site/siteDrawing';
import {
  downloadRoomPicture,
  type Room,
  type RoomStep,
  uploadRoomPicture,
} from '../supabase/rooms';
import { attachSurface, sendLive, sendStep, showSurface, useRoom } from './roomSession';
import type { Sketcher } from './sketchSync';

/** The most drawing instructions in one step (the schema takes 5000), and how big they may be. */
const stepOps = 2000;
const stepBytes = 150_000;
/** The most instructions in a live message (the schema takes 400). */
const liveOps = 400;

/** Drawing instructions in steps small enough to send. */
export function opsSteps(ops: readonly PaintOp[]): Change[] {
  const steps: Change[] = [];
  let batch: PaintOp[] = [];
  let bytes = 0;
  for (const op of ops) {
    const size = JSON.stringify(op).length;
    if (batch.length > 0 && (batch.length === stepOps || bytes + size > stepBytes)) {
      steps.push({ kind: 'paint-ops', ops: batch });
      batch = [];
      bytes = 0;
    }
    batch.push(op);
    bytes += size;
  }
  if (batch.length > 0) steps.push({ kind: 'paint-ops', ops: batch });
  return steps;
}

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element;
}

interface Layer {
  canvas: HTMLCanvasElement;
  /** Their steps, one after the other (a picture loads before the next step is drawn). */
  queue: Promise<void>;
}

/** Replays saved paintings from rooms that used a separate layer for each participant. */
export class LayerBook {
  private readonly layers = new Map<string, Layer>();

  constructor(
    private width: number,
    private height: number,
    /** A picture of the room's storage, ready to draw (null: it could not be had). */
    private readonly picture: (path: string) => Promise<CanvasImageSource | null>,
    /** Something was drawn on a layer. */
    private readonly changed: () => void,
  ) {}

  private layerOf(author: string): Layer {
    let layer = this.layers.get(author);
    if (!layer) {
      layer = {
        canvas: canvasOf(this.width, this.height),
        queue: Promise.resolve(),
      };
      this.layers.set(author, layer);
    }
    return layer;
  }

  /** Someone's layer (an empty one for someone who has not painted). */
  canvas(author: string): HTMLCanvasElement {
    return this.layerOf(author).canvas;
  }

  /** A step of someone, after their earlier ones. */
  apply(author: string, change: Change): Promise<void> {
    const layer = this.layerOf(author);
    layer.queue = layer.queue.then(async () => {
      const ctx = layer.canvas.getContext('2d');
      if (!ctx) return;
      if (change.kind === 'paint-ops') applyOps(ctx, change.ops);
      else if (change.kind === 'paint-clear') ctx.clearRect(0, 0, this.width, this.height);
      else if (change.kind === 'paint-patch') {
        const picture = await this.picture(change.path).catch(() => null);
        const { x, y, width, height } = change.box;
        this.grow(x + width, y + height);
        const grown = layer.canvas.getContext('2d');
        if (picture && grown) {
          grown.clearRect(x, y, width, height);
          grown.drawImage(picture, x, y, width, height);
          if ('close' in picture) picture.close();
        }
      } else return;
      this.changed();
    });
    return layer.queue;
  }

  /** Makes every layer at least this big (the owner's page grew), keeping what is on them. */
  grow(width: number, height: number): void {
    if (width <= this.width && height <= this.height) return;
    this.width = Math.max(this.width, width);
    this.height = Math.max(this.height, height);
    for (const layer of this.layers.values()) {
      const bigger = canvasOf(this.width, this.height);
      bigger.getContext('2d')?.drawImage(layer.canvas, 0, 0);
      layer.canvas = bigger;
    }
  }

  /** Everything drawn so far. */
  idle(): Promise<void> {
    return Promise.all([...this.layers.values()].map((layer) => layer.queue)).then(() => undefined);
  }
}

function pngOf(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

async function roomPicture(path: string): Promise<CanvasImageSource | null> {
  if (typeof createImageBitmap === 'undefined') return null;
  return createImageBitmap(await downloadRoomPicture(path));
}

/** The people whose layers are painted, bottom first: the owner, then the guests as they came. */
export function paintOrder(room: Pick<Room, 'members'>): string[] {
  const owner = room.members.filter((member) => member.role === 'owner');
  const guests = room.members.filter(
    (member) => member.role === 'guest' && member.status === 'joined',
  );
  return [...owner, ...guests].map((member) => member.id);
}

type PaintChange = Extract<Change, { kind: 'paint-ops' | 'paint-clear' | 'paint-patch' }>;
type PaintDraft =
  | Exclude<PaintChange, { kind: 'paint-patch' }>
  | {
      kind: 'paint-patch';
      box: Extract<PaintChange, { kind: 'paint-patch' }>['box'];
      picture: HTMLCanvasElement;
      order: number;
    };

function isPaint(change: Change): change is PaintChange {
  return (
    change.kind === 'paint-clear' || change.kind === 'paint-ops' || change.kind === 'paint-patch'
  );
}

interface SharedStep {
  author: string;
  order: number;
  change: PaintDraft | PaintChange;
}

function compareSteps(a: SharedStep, b: SharedStep): number {
  return a.order - b.order || (a.author < b.author ? -1 : Number(a.author !== b.author));
}

/** A common raster, with a deterministic order even when two people paint at the same time. */
class SharedPaint {
  private steps: SharedStep[] = [];
  private queue = Promise.resolve();
  private last: SharedStep | undefined;
  private clock = 1;
  private canvas: HTMLCanvasElement | undefined;

  constructor(
    private readonly base: HTMLCanvasElement,
    private readonly size: () => { width: number; height: number },
    private readonly changed: (canvas: HTMLCanvasElement) => void,
  ) {}

  private reset() {
    const { width, height } = this.size();
    const sheet = canvasOf(width, height);
    sheet.getContext('2d')?.drawImage(this.base, 0, 0);
    return sheet;
  }

  next() {
    return ++this.clock;
  }

  add(steps: SharedStep[]): Promise<void> {
    for (const step of steps) this.clock = Math.max(this.clock, step.order);
    this.queue = this.queue.then(async () => {
      const { width, height } = this.size();
      const last = this.last;
      const rebuild =
        this.canvas?.width !== width ||
        this.canvas?.height !== height ||
        (last && steps.some((step) => compareSteps(step, last) < 0));
      this.steps.push(...steps);
      if (rebuild) this.canvas = this.reset();
      const ctx = this.canvas?.getContext('2d');
      if (!ctx) return;
      for (const step of (rebuild ? this.steps : steps).sort(compareSteps)) {
        const { change } = step;
        if (change.kind === 'paint-ops') applyOps(ctx, change.ops);
        else if (change.kind === 'paint-clear') ctx.clearRect(0, 0, width, height);
        else {
          const image =
            'picture' in change ? change.picture : await roomPicture(change.path).catch(() => null);
          if (image) {
            const { x, y, width: patchWidth, height: patchHeight } = change.box;
            ctx.clearRect(x, y, patchWidth, patchHeight);
            ctx.drawImage(image, x, y, patchWidth, patchHeight);
            if ('close' in image) image.close();
          }
        }
        this.last = step;
      }
    });
    const tail = this.queue;
    return tail.then(() => {
      if (tail === this.queue && this.canvas) this.changed(this.canvas);
    });
  }

  idle() {
    return this.queue;
  }
}

interface PaintRoomOptions {
  engine: PaintEngine | null;
  ready: boolean;
  mine: 'here' | 'room';
  keep?: () => Promise<void>;
}

/** The committed room painting becomes the engine's working pixels and stays when the room ends. */
export function usePaintRoom({ engine, ready, mine, keep }: PaintRoomOptions): {
  pointers: Readonly<Record<string, Sketcher>>;
  loading: boolean;
} | null {
  const live = useRoom((state) => state.phase === 'live');
  const me = useRoom((state) => state.me);
  const roomId = useRoom((state) => state.room?.id);
  const here = useRoom((state) => state.here);
  const [pointers, setPointers] = useState<Record<string, Sketcher>>({});
  const [opened, setOpened] = useState<string | null>(null);

  useEffect(() => {
    if (!live || !ready || !engine || !me || !roomId) return undefined;
    let stopped = false;
    const base = canvasOf(engine.width, engine.height);
    const shared = new SharedPaint(
      base,
      () => engine,
      (sheet) => {
        if (!stopped) engine.receiveRoomPicture(sheet);
      },
    );
    showSurface('paint');

    const drafts: { step: SharedStep; change: PaintDraft; applied: Promise<void> }[] = [];
    let uploading: Promise<void> | null = null;
    const flush = () => {
      if (uploading) return uploading;
      uploading = (async () => {
        while (drafts.length && useRoom.getState().room?.id === roomId) {
          const draft = drafts[0]!;
          const { change } = draft;
          if (change.kind === 'paint-patch') {
            const blob = await pngOf(change.picture);
            if (!blob) throw new Error('Could not encode the room painting');
            const path = await uploadRoomPicture(roomId, blob, `${me}/${crypto.randomUUID()}.png`);
            const uploaded: PaintChange = {
              kind: 'paint-patch',
              box: change.box,
              path,
              order: change.order,
            };
            sendStep('paint', uploaded);
            await draft.applied;
            draft.step.change = uploaded;
          } else {
            sendStep('paint', change);
          }
          drafts.shift();
        }
      })().finally(() => {
        uploading = null;
      });
      return uploading;
    };
    const send = (changes: PaintDraft[]) => {
      const steps = changes.map((change) => ({ author: me, order: change.order!, change }));
      const applied = shared.add(steps);
      for (const step of steps) drafts.push({ step, change: step.change, applied });
      void flush().catch(() => undefined);
    };
    const patch = (
      box: Extract<PaintDraft, { kind: 'paint-patch' }>['box'],
      order: number,
    ): PaintDraft => ({ kind: 'paint-patch', box, picture: engine.boxPicture(box), order });

    const previews = new Map<string, PaintOp[]>();
    const showPreviews = () => engine.previewRoomOps([...previews.values()].flat());
    const pacer = createPacer<PaintOp, Point>({
      interval: 66,
      send: ({ cursor, ops }) =>
        sendLive({
          t: 'live',
          surface: 'paint',
          cursor,
          ...(ops.length > 0 && { ops: ops.slice(-liveOps) }),
        }),
    });
    let lastCursor: Point | null = null;
    const pending: RoomStep[] = [];
    let loaded = false;
    let start = Promise.resolve();
    const receive = (steps: RoomStep[]) =>
      shared.add(
        steps.flatMap(({ author, change }) =>
          isPaint(change) ? [{ author, change, order: change.order ?? shared.next() }] : [],
        ),
      );

    const detach = attachSurface({
      surface: 'paint',
      replay(_snapshots, steps) {
        start = (async () => {
          const room = useRoom.getState().room;
          const legacy = new LayerBook(engine.width, engine.height, roomPicture, () => undefined);
          const older = inOrder(
            steps.filter(({ change }) => isPaint(change) && change.order === undefined),
          );
          await Promise.all(older.map((step) => legacy.apply(step.author, step.change)));
          if (stopped) return;
          const order = room ? paintOrder(room) : [];
          const authors = new Set(older.map(({ author }) => author));
          const ctx = base.getContext('2d');
          for (const author of [...order, ...authors]) {
            if (authors.delete(author)) ctx?.drawImage(legacy.canvas(author), 0, 0);
          }

          const newer = steps.filter(({ change }) => isPaint(change) && change.order !== undefined);
          const hasOwnerPaint = steps.some(({ author }) => author === me);
          if (mine === 'here' && !hasOwnerPaint && older.length === 0) {
            const box = { x: 0, y: 0, width: engine.width, height: engine.height };
            const seed = patch(box, 1);
            if (seed.kind === 'paint-patch') {
              const pixels = seed.picture
                .getContext('2d')
                ?.getImageData(0, 0, box.width, box.height);
              if (pixels && !isBlank(pixels.data)) send([seed]);
            }
          }
          await receive([...newer, ...pending.splice(0)]);
          while (pending.length && !stopped) await receive(pending.splice(0));
          if (stopped) return;
          loaded = true;
          engine.listen({
            step(step: PaintStep) {
              if (step.kind === 'clear') send([{ kind: 'paint-clear', order: shared.next() }]);
              else if (step.kind === 'box') send([patch(step.box, shared.next())]);
              else
                send(
                  opsSteps(step.ops).flatMap((change) =>
                    change.kind === 'paint-ops' ? [{ ...change, order: shared.next() }] : [],
                  ),
                );
              pacer.flush();
              sendLive({ t: 'live', surface: 'paint', cursor: lastCursor, done: true });
            },
            drawing(update) {
              if (update.cursor !== undefined) lastCursor = update.cursor;
              pacer.push(update);
            },
          });
          setOpened(roomId);
        })();
      },
      step(author, seq, change) {
        previews.delete(author);
        showPreviews();
        const step = { id: 0, author, seq, surface: 'paint' as const, change };
        if (loaded) void receive([step]);
        else pending.push(step);
      },
      live(author, event) {
        if (event.ops?.length || event.done || !event.cursor) {
          if (event.done || (!event.cursor && !event.ops?.length)) previews.delete(author);
          else previews.set(author, [...(previews.get(author) ?? []), ...event.ops!].slice(-2000));
          showPreviews();
        }
        setPointers((now) => {
          if (!event.cursor) {
            if (!now[author]) return now;
            const rest = { ...now };
            delete rest[author];
            return rest;
          }
          return { ...now, [author]: { cursor: event.cursor, at: Date.now() } };
        });
      },
      async settle() {
        await start;
        engine.cancelGesture();
        engine.raisePen();
        engine.commitFloating();
        await Promise.all([flush(), shared.idle()]);
        await keep?.();
      },
      async drain() {
        await start;
        await shared.idle();
        engine.cancelGesture();
        engine.commitFloating();
        await keep?.();
      },
    });
    return () => {
      engine.cancelGesture();
      engine.commitFloating();
      stopped = true;
      detach();
      pacer.stop();
      engine.listen(null);
      engine.previewRoomOps([]);
      setOpened(null);
      setPointers({});
    };
  }, [live, ready, engine, me, roomId, mine, keep]);

  // Pointers of people who left, or not heard of for a while, go.
  const shown = useMemo(
    () => Object.fromEntries(Object.entries(pointers).filter(([id]) => here.includes(id))),
    [pointers, here],
  );
  useEffect(() => {
    if (!live) return undefined;
    const timer = window.setInterval(() => {
      setPointers((now) => {
        const fresh = Object.entries(now).filter(([, item]) => Date.now() - item.at < 5000);
        return fresh.length === Object.keys(now).length ? now : Object.fromEntries(fresh);
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [live]);

  if (!live || !me) return null;
  return { pointers: shown, loading: opened !== roomId };
}
