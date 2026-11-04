import { type Change, createPacer, inOrder } from '@ssb/collab';
import { applyOps, type PaintOp, type Point } from '@ssb/paint';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { PaintEngine, PaintStep } from '../paint/PaintEngine';
import { isBlank } from '../paint/site/siteDrawing';
import { downloadRoomPicture, type Room, uploadRoomPicture } from '../supabase/rooms';
import { attachSurface, sendLive, sendStep, showSurface, useRoom } from './roomSession';
import type { Sketcher } from './sketchSync';

/**
 * The painting drawn together. Everyone paints on a layer of their own, so nobody's paint (or
 * eraser) touches anyone else's: each person's steps are drawn on their layer in their order, and
 * the layers lie in the room's order – the owner's at the bottom, then the guests' as they came.
 */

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
  /** What someone is painting right now, over their layer until it becomes a step. */
  preview: HTMLCanvasElement;
  /** Their steps, one after the other (a picture loads before the next step is drawn). */
  queue: Promise<void>;
}

/** Each person's layer of a room's painting, drawn from their steps in their order. */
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
        preview: canvasOf(this.width, this.height),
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

  preview(author: string): HTMLCanvasElement {
    return this.layerOf(author).preview;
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
        ctx.clearRect(x, y, width, height);
        if (picture) ctx.drawImage(picture, x, y, width, height);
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
      for (const key of ['canvas', 'preview'] as const) {
        const bigger = canvasOf(this.width, this.height);
        bigger.getContext('2d')?.drawImage(layer[key], 0, 0);
        layer[key] = bigger;
      }
    }
  }

  /** What someone paints right now, until their next step (or the end of the stroke). */
  paintPreview(author: string, ops: readonly PaintOp[]): void {
    const ctx = this.preview(author).getContext('2d');
    if (!ctx) return;
    applyOps(ctx, [...ops]);
    this.changed();
  }

  clearPreview(author: string): void {
    const layer = this.layers.get(author);
    layer?.preview.getContext('2d')?.clearRect(0, 0, this.width, this.height);
    if (layer) this.changed();
  }

  /** Everything drawn so far. */
  idle(): Promise<void> {
    return Promise.all([...this.layers.values()].map((layer) => layer.queue)).then(() => undefined);
  }
}

/** Whether a canvas has nothing painted on it. */
function blank(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  return !ctx || isBlank(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
}

/** Whether two canvases of the same size have the same pixels. */
function samePixels(a: HTMLCanvasElement, b: HTMLCanvasElement): boolean {
  const one = a.getContext('2d')?.getImageData(0, 0, a.width, a.height).data;
  const two = b.getContext('2d')?.getImageData(0, 0, b.width, b.height).data;
  if (!one || !two || one.length !== two.length) return false;
  for (let index = 0; index < one.length; index += 1) if (one[index] !== two[index]) return false;
  return true;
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

interface PaintRoomOptions {
  engine: PaintEngine | null;
  /** The painting is ready (over the site: the page is laid under it). */
  ready: boolean;
  /**
   * Whose copy of my layer is right when coming in: this painting's (the owner's, made from the
   * site), or the room's (a guest's, who painted in the room before).
   */
  mine: 'here' | 'room';
}

/** The painting of the room this painting is in: the others' pointers (null outside a room). */
export function usePaintRoom({ engine, ready, mine }: PaintRoomOptions): {
  pointers: Readonly<Record<string, Sketcher>>;
} | null {
  const live = useRoom((state) => state.phase === 'live');
  const me = useRoom((state) => state.me);
  const room = useRoom((state) => state.room);
  const roomId = room?.id ?? null;
  const here = useRoom((state) => state.here);
  const [pointers, setPointers] = useState<Record<string, Sketcher>>({});
  const order = useMemo(() => (room ? paintOrder(room) : []), [room]);
  const book = useRef<LayerBook | null>(null);

  /** The others' layers (and what they paint right now) under and over mine. */
  const stack = useRef<() => void>(() => undefined);
  useLayoutEffect(() => {
    stack.current = () => {
      const layers = book.current;
      if (!engine || !layers || !me) return;
      const people = order.includes(me) ? order : [...order, me];
      const at = people.indexOf(me);
      const of = (ids: string[]) => ids.flatMap((id) => [layers.canvas(id), layers.preview(id)]);
      engine.setCompanions({ below: of(people.slice(0, at)), above: of(people.slice(at + 1)) });
    };
    stack.current();
  }, [engine, me, order]);

  useEffect(() => {
    if (!live || !ready || !engine || !me || !roomId) return undefined;
    let stopped = false;
    const layers = new LayerBook(engine.width, engine.height, roomPicture, () => stack.current());
    book.current = layers;
    showSurface('paint');

    // My steps, one after the other: a picture is uploaded before the next step goes.
    let outbox = Promise.resolve();
    const send = (step: PaintStep) => {
      outbox = outbox.then(async () => {
        if (stopped) return;
        if (step.kind === 'clear') sendStep('paint', { kind: 'paint-clear' });
        else if (step.kind === 'ops')
          for (const change of opsSteps(step.ops)) sendStep('paint', change);
        else {
          const blob = await pngOf(engine.boxPicture(step.box));
          if (!blob || stopped) return;
          const path = await uploadRoomPicture(roomId, blob, `${me}/${Date.now()}.png`).catch(
            () => null,
          );
          if (path && !stopped) sendStep('paint', { kind: 'paint-patch', box: step.box, path });
        }
      });
    };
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

    const detach = attachSurface({
      surface: 'paint',
      replay(_snapshots, steps) {
        for (const step of inOrder(steps)) void layers.apply(step.author, step.change);
        void layers.idle().then(() => {
          if (stopped) return;
          const roomMine = layers.canvas(me);
          if (mine === 'room') {
            engine.load(blank(roomMine) ? null : roomMine, [], engine.width, engine.height);
          }
          engine.listen({
            step(step) {
              send(step);
              pacer.flush();
              sendLive({ t: 'live', surface: 'paint', cursor: lastCursor, done: true });
            },
            drawing(update) {
              if (update.cursor !== undefined) lastCursor = update.cursor;
              pacer.push(update);
            },
          });
          // The owner's painting came from the site: the room gets it as it is now.
          const now = engine.boxPicture({ x: 0, y: 0, width: engine.width, height: engine.height });
          if (mine === 'here' && !samePixels(now, roomMine) && !(blank(now) && blank(roomMine))) {
            send(
              blank(now)
                ? { kind: 'clear' }
                : { kind: 'box', box: { x: 0, y: 0, width: engine.width, height: engine.height } },
            );
          }
          stack.current();
        });
      },
      step(author, _seq, change) {
        if (author === me) return;
        layers.clearPreview(author);
        void layers.apply(author, change);
      },
      live(author, event) {
        if (event.ops?.length) layers.paintPreview(author, event.ops);
        if (event.done) layers.clearPreview(author);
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
    });
    return () => {
      stopped = true;
      detach();
      pacer.stop();
      engine.listen(null);
      engine.setCompanions({ below: [], above: [] });
      book.current = null;
      setPointers({});
    };
  }, [live, ready, engine, me, roomId, mine]);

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
  return { pointers: shown };
}
