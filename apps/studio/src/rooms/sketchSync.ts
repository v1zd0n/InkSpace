import { type Change, createPacer, inOrder, SharedSketch } from '@ssb/collab';
import type { PlacedShape, Sketch, Stroke } from '@ssb/sketch';
import type { TFunction } from 'i18next';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { attachSurface, sendLive, sendStep, showSurface, useRoom } from './roomSession';

/**
 * The sketch drawn together. Everyone keeps their own strokes and shapes (with their own undo);
 * what changes in them goes to the room as steps, and everyone else's are shown with them. Only
 * the owner may take anyone's away – turning the sketch into blocks does.
 */

/** Strokes and shapes, without the sheet. */
export interface SketchPart {
  strokes: readonly Stroke[];
  shapes: readonly PlacedShape[];
}

export const noPart: SketchPart = { strokes: [], shapes: [] };

/** The most points a stroke has in a message (the schema takes 5000). */
export const maxSentPoints = 4000;
/** How big the strokes of one step may be, as JSON (a broadcast takes 200 KB). */
const stepBytes = 150_000;

/** A stroke as it goes to the others: a very long one keeps every few points and its end. */
export function fitStroke(stroke: Stroke): Stroke {
  if (stroke.points.length <= maxSentPoints) return stroke;
  const every = Math.ceil(stroke.points.length / (maxSentPoints - 1));
  const points = stroke.points.filter((_point, index) => index % every === 0);
  const last = stroke.points.at(-1);
  if (last && points.at(-1) !== last) points.push(last);
  return { ...stroke, points };
}

const sameShape = (a: PlacedShape, b: PlacedShape) =>
  a.kind === b.kind && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let start = 0; start < items.length; start += size)
    out.push(items.slice(start, start + size));
  return out;
}

/**
 * What changed between two versions of my part of the sketch, as steps of the room: what was
 * taken away, the strokes drawn (a few at once, each step small enough to send), and the shapes
 * placed, moved or sized.
 */
export function sketchSteps(before: SketchPart, after: SketchPart): Change[] {
  const steps: Change[] = [];
  const strokesBefore = new Map(before.strokes.map((stroke) => [stroke.id, stroke]));
  const shapesBefore = new Map(before.shapes.map((shape) => [shape.id, shape]));
  const strokesAfter = new Set(after.strokes.map((stroke) => stroke.id));
  const shapesAfter = new Set(after.shapes.map((shape) => shape.id));

  const removed = [
    ...before.strokes.filter((stroke) => !strokesAfter.has(stroke.id)).map((stroke) => stroke.id),
    ...before.shapes.filter((shape) => !shapesAfter.has(shape.id)).map((shape) => shape.id),
  ];
  for (const ids of chunks(removed, 2000)) steps.push({ kind: 'sketch-remove', ids });

  let batch: Stroke[] = [];
  let bytes = 0;
  for (const stroke of after.strokes) {
    if (strokesBefore.get(stroke.id) === stroke) continue;
    const sent = fitStroke(stroke);
    const size = JSON.stringify(sent).length;
    if (batch.length > 0 && (batch.length === 200 || bytes + size > stepBytes)) {
      steps.push({ kind: 'sketch-add', strokes: batch });
      batch = [];
      bytes = 0;
    }
    batch.push(sent);
    bytes += size;
  }
  if (batch.length > 0) steps.push({ kind: 'sketch-add', strokes: batch });

  const placed = after.shapes.filter((shape) => {
    const earlier = shapesBefore.get(shape.id);
    return !earlier || !sameShape(earlier, shape);
  });
  for (const shapes of chunks(placed, 200)) steps.push({ kind: 'sketch-shapes', shapes });
  return steps;
}

const startOf = (stroke: Stroke) => stroke.points[0]?.[2] ?? 0;

/** The sketch shown: mine with everyone else's, the strokes in the order they were drawn. */
export function mergeSketch(mine: Sketch, others: SketchPart): Sketch {
  if (others.strokes.length === 0 && others.shapes.length === 0) return mine;
  return {
    ...mine,
    strokes: [...others.strokes, ...mine.strokes].sort((a, b) => startOf(a) - startOf(b)),
    shapes: [...mine.shapes, ...others.shapes],
  };
}

/** My part of what the board gives back: the others' strokes and shapes are not mine to change. */
export function minePart(next: Sketch, others: ReadonlySet<string>): Sketch {
  if (others.size === 0) return next;
  return {
    ...next,
    strokes: next.strokes.filter((stroke) => !others.has(stroke.id)),
    shapes: next.shapes.filter((shape) => !others.has(shape.id)),
  };
}

/** Whether two sketches have the very same strokes and shapes. */
export function sameDrawing(a: SketchPart, b: SketchPart): boolean {
  return (
    a.strokes.length === b.strokes.length &&
    a.shapes.length === b.shapes.length &&
    a.strokes.every((stroke, index) => stroke === b.strokes[index]) &&
    a.shapes.every((shape, index) => shape === b.shapes[index])
  );
}

/** A sketch without some of its strokes and shapes. */
export function withoutIds(sketch: Sketch, ids: ReadonlySet<string>): Sketch {
  return {
    ...sketch,
    strokes: sketch.strokes.filter((stroke) => !ids.has(stroke.id)),
    shapes: sketch.shapes.filter((shape) => !ids.has(shape.id)),
  };
}

/** A sketch with more strokes and shapes (the ones it has already are kept as they are). */
export function withPart(sketch: Sketch, part: SketchPart): Sketch {
  const strokes = new Set(sketch.strokes.map((stroke) => stroke.id));
  const shapes = new Set(sketch.shapes.map((shape) => shape.id));
  return {
    ...sketch,
    strokes: [...sketch.strokes, ...part.strokes.filter((stroke) => !strokes.has(stroke.id))],
    shapes: [...sketch.shapes, ...part.shapes.filter((shape) => !shapes.has(shape.id))],
  };
}

/** Who drew how much of the sketch, in words – once someone else has drawn too (else ''). */
export function whoDrew(
  t: TFunction,
  counts: ReadonlyMap<string, number>,
  me: string | null,
  nameOf: (id: string) => string,
): string {
  if (![...counts.keys()].some((id) => id !== me)) return '';
  const list = [...counts]
    .map(([id, count]) =>
      t('rooms.sketch.personCount', {
        name: id === me ? t('rooms.sketch.you') : nameOf(id),
        count,
      }),
    )
    .join(', ');
  return t('rooms.sketch.byPeople', { list });
}

/** What someone else is doing on the sketch right now. */
export interface Sketcher {
  stroke?: Stroke | undefined;
  cursor: { x: number; y: number } | null;
  at: number;
}

/** How long someone's cursor stays without news (they stopped, or the message was lost). */
const staleMs = 5000;

export interface RoomSketch {
  /** Everyone else's strokes and shapes. */
  others: SketchPart;
  othersIds: ReadonlySet<string>;
  /** Who made a stroke or shape (null: me, or nobody). */
  ownerOf(id: string): string | null;
  /** How many strokes and shapes each person made. */
  counts: ReadonlyMap<string, number>;
  /** What the others are drawing right now. */
  sketchers: Readonly<Record<string, Sketcher>>;
  /** The stroke I am drawing and where my pointer is (null, null: off the sheet). */
  drawing(stroke: Stroke | null, cursor: { x: number; y: number } | null, done?: boolean): void;
  /** The owner takes everyone else's strokes and shapes away (they became blocks). */
  takeOthers(): SketchPart;
}

interface RoomSketchOptions {
  /** My part of the sketch here (with its own undo). */
  present: Sketch | undefined;
  /**
   * Whose copy of my part is right when coming in: this browser's (the owner's sketch is kept
   * here), or the room's (a guest's, who drew in the room before).
   */
  mine: 'here' | 'room';
  /** The room's copy of my part, for a guest coming in. */
  adopt?(part: SketchPart): void;
  /** The owner took some of my strokes or shapes away. */
  taken(ids: ReadonlySet<string>): void;
}

/** The sketch of the room this sketch is in, or null outside a room. */
export function useRoomSketch({
  present,
  mine,
  adopt,
  taken,
}: RoomSketchOptions): RoomSketch | null {
  const live = useRoom((state) => state.phase === 'live');
  const me = useRoom((state) => state.me);
  const owner = useRoom((state) => state.room?.owner.id ?? null);
  const roomId = useRoom((state) => state.room?.id ?? null);
  const here = useRoom((state) => state.here);
  const [others, setOthers] = useState<SketchPart>(noPart);
  const [counts, setCounts] = useState<ReadonlyMap<string, number>>(new Map());
  const [sketchers, setSketchers] = useState<Record<string, Sketcher>>({});
  const shared = useRef<SharedSketch | null>(null);
  // My part as the room has it; null until the room's history came.
  const sent = useRef<SketchPart | null>(null);
  // The room's copy of my part, given to a guest's sketch, until the sketch shows it.
  const adopting = useRef<SketchPart | null>(null);

  const latest = useRef({ present, mine, adopt, taken });
  useLayoutEffect(() => {
    latest.current = { present, mine, adopt, taken };
  });

  /** Sends what changed in my part since the room last heard of it. */
  const sendMine = useCallback(() => {
    const now = latest.current.present;
    const sketch = shared.current;
    if (!now || !sketch || !me) return;
    if (adopting.current) {
      if (!sameDrawing(now, adopting.current)) return;
      sent.current = adopting.current;
      adopting.current = null;
    }
    if (!sent.current) return;
    const changes = sketchSteps(sent.current, now);
    for (const change of changes) {
      if (sendStep('sketch', change) === null) return;
      sketch.apply(me, change);
    }
    sent.current = { strokes: now.strokes, shapes: now.shapes };
    if (changes.length > 0) setCounts(sketch.countsByAuthor());
  }, [me]);

  // In the room: its sketch comes, then every step of it.
  useEffect(() => {
    if (!live || !me || !roomId) return undefined;
    const sketch = new SharedSketch(owner ?? undefined);
    shared.current = sketch;
    sent.current = null;
    const publish = () => {
      const part = sketch.partOf(me, false);
      setOthers(part);
      setCounts(sketch.countsByAuthor());
    };
    showSurface('sketch');
    const detach = attachSurface({
      surface: 'sketch',
      replay(_snapshots, steps) {
        for (const step of inOrder(steps)) sketch.apply(step.author, step.change);
        const roomMine = sketch.partOf(me, true);
        if (latest.current.mine === 'room') {
          adopting.current = roomMine;
          latest.current.adopt?.(roomMine);
        } else {
          sent.current = roomMine;
          sendMine();
        }
        publish();
      },
      step(author, _seq, change) {
        if (author === me) return;
        const mineBefore = sketch.partOf(me, true);
        if (!sketch.apply(author, change)) return;
        if (change.kind === 'sketch-remove') {
          const ids = new Set(change.ids);
          const gone = [...mineBefore.strokes, ...mineBefore.shapes].filter((item) =>
            ids.has(item.id),
          );
          if (gone.length > 0 && sent.current) {
            sent.current = {
              strokes: sent.current.strokes.filter((stroke) => !ids.has(stroke.id)),
              shapes: sent.current.shapes.filter((shape) => !ids.has(shape.id)),
            };
            latest.current.taken(ids);
          }
        }
        if (change.kind === 'sketch-add') {
          const drawn = new Set(change.strokes.map((stroke) => stroke.id));
          setSketchers((now) => {
            const theirs = now[author];
            if (!theirs?.stroke || !drawn.has(theirs.stroke.id)) return now;
            return { ...now, [author]: { ...theirs, stroke: undefined } };
          });
        }
        publish();
      },
      live(author, event) {
        setSketchers((now) => {
          if (event.done && !event.cursor) {
            const rest = { ...now };
            delete rest[author];
            return rest;
          }
          return {
            ...now,
            [author]: {
              stroke: event.done ? undefined : event.stroke,
              cursor: event.cursor,
              at: Date.now(),
            },
          };
        });
      },
    });
    return () => {
      detach();
      shared.current = null;
      sent.current = null;
      adopting.current = null;
      setOthers(noPart);
      setCounts(new Map());
      setSketchers({});
    };
  }, [live, me, owner, roomId, sendMine]);

  // Every change of my part goes to the room.
  useEffect(() => {
    sendMine();
  }, [present, sendMine]);

  // Who left, or has not been heard of for a while, is no longer drawing.
  useEffect(() => {
    if (!live) return undefined;
    const timer = window.setInterval(() => {
      setSketchers((now) => {
        const fresh = Object.entries(now).filter(
          ([, sketcher]) => Date.now() - sketcher.at < staleMs,
        );
        return fresh.length === Object.keys(now).length ? now : Object.fromEntries(fresh);
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [live]);

  // What I draw right now, at most 15 times a second.
  const pacer = useMemo(
    () =>
      createPacer<Stroke, { x: number; y: number }>({
        interval: 66,
        send: ({ cursor, ops }) => {
          const stroke = ops.at(-1);
          sendLive({
            t: 'live',
            surface: 'sketch',
            cursor,
            ...(stroke && { stroke: fitStroke(stroke) }),
          });
        },
      }),
    [],
  );
  useEffect(() => () => pacer.stop(), [pacer]);

  // Who left is no longer drawing.
  const sketchersHere = useMemo(
    () => Object.fromEntries(Object.entries(sketchers).filter(([id]) => here.includes(id))),
    [sketchers, here],
  );

  const othersIds = useMemo(
    () => new Set([...others.strokes, ...others.shapes].map((item) => item.id)),
    [others],
  );

  if (!live || !me) return null;
  return {
    others,
    othersIds,
    ownerOf: (id) => {
      const author = shared.current?.authorOf(id) ?? null;
      return author === me ? null : author;
    },
    counts,
    sketchers: sketchersHere,
    drawing(stroke, cursor, done) {
      if (done) {
        pacer.stop();
        sendLive({ t: 'live', surface: 'sketch', cursor, done: true });
        return;
      }
      pacer.push({ cursor, ...(stroke && { ops: [stroke] }) });
    },
    takeOthers() {
      const sketch = shared.current;
      if (!sketch || owner !== me) return noPart;
      const part = sketch.partOf(me, false);
      const ids = [...part.strokes, ...part.shapes].map((item) => item.id);
      for (const chunk of chunks(ids, 2000)) {
        const change: Change = { kind: 'sketch-remove', ids: chunk };
        if (sendStep('sketch', change) === null) break;
        sketch.apply(me, change);
      }
      setOthers(sketch.partOf(me, false));
      setCounts(sketch.countsByAuthor());
      return part;
    },
  };
}
