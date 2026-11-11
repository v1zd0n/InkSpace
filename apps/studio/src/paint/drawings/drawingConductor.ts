import { announce } from '@ssb/a11y';
import {
  type Box,
  colorFamily,
  type Drawing,
  drawingPen,
  type DrawingStroke,
  lineLength,
  moveDrawing,
  placeBox,
  recolorDrawing,
  restyleDrawing,
  rotateDrawing,
  scaleDrawing,
  strokeLine,
} from '@ssb/paint';

import { lessMotion } from '../../art/snail/motion';
import { frameSize, type SheetId, sheetUrl } from '../../art/snail/snailMoves';
import {
  type DrawingChange,
  drawingChangeSchema,
  type DrawingPart,
  drawingPartSchema,
  type DrawingStart,
  drawingStartSchema,
  generationProgressSchema,
  strokePartSchema,
} from '../../editor/assistant/drawingParts';
import { i18n } from '../../i18n';
import { libraryDrawing } from '../library/drawingLibrary';
import type { PaintEngine } from '../PaintEngine';
import { drawingWhere } from './DrawingsList';
import { strokeOf } from './drawingSchema';
import { usePaintBridge, whenPaintReady } from './paintBridge';
import {
  crawlTo,
  entryPoint,
  newWalker,
  paintAt,
  standingDone,
  wait,
  type Walker,
  walkerPose,
} from './snailPen';

/**
 * Draws what the assistant sends in front of people: each stroke as it arrives, the line growing
 * from its start at a hand's speed. The snail draws it: it crawls to where each line starts and
 * paints it with the tip of its brush (snailPen.ts), and stands thinking (or dips its brush while
 * a painted picture is made) while it waits. When the last stroke is done, the drawing becomes a
 * thing of the painting (one step to undo), selected and ready to move, and the snail hops for
 * joy and goes into its shell. With less motion every stroke appears whole, without the snail.
 */

/** Painting pixels a millisecond, and the least time a stroke takes. */
const speed = 0.9;
const shortest = 140;

interface Run {
  start: DrawingStart;
  /** Drawn from the library because the assistant could not answer (it says so at the end). */
  fromLibrary: boolean;
  /** The drawing this one is drawn again for (hidden while it is drawn), if any. */
  replaced: Drawing | null;
  strokes: (DrawingStroke | undefined)[];
  done: boolean;
  loading: boolean;
  engine: PaintEngine | null;
  drawing: Drawing | null;
  progress: number;
  last: number;
  frame: number;
  /** How many strokes the snail has reached the start of. */
  reached: number;
}

let run: Run | null = null;

const t = (key: string, options?: Record<string, unknown>) => i18n.t(key as never, options);

// ---------------------------------------------------------------- the snail

/** The snail's size on the screen, in CSS pixels. */
const snailSize = 96;
/** The snail and where it is; it stays after a drawing until it has gone into its shell. */
let walker: Walker | null = null;
let farewell = 0;
const sheets = new Map<SheetId, HTMLImageElement>();

function sheetImage(sheet: SheetId): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let image = sheets.get(sheet);
  if (!image) {
    image = new Image();
    image.src = sheetUrl(sheet);
    sheets.set(sheet, image);
  }
  return image;
}

/** The sheets the snail uses on the painting, loaded before it needs them. */
function loadSheets(): void {
  for (const sheet of ['01', '03', '04', '05', '06', '08', '09'] as const) sheetImage(sheet);
}

/** Puts the snail on the painting as it is now. */
function showSnail(engine: PaintEngine, snail: Walker): void {
  const pose = walkerPose(snail);
  const image = sheetImage(pose.frame.sheet);
  if (!image) return;
  engine.setPen({
    image,
    source: {
      x: (pose.frame.cell % 4) * frameSize,
      y: Math.floor(pose.frame.cell / 4) * frameSize,
      size: frameSize,
    },
    at: snail.at,
    anchor: pose.anchor,
    angle: pose.angle,
    flip: pose.flip,
    size: snailSize,
  });
}

function stopFarewell(): void {
  if (farewell && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(farewell);
  farewell = 0;
}

/** The drawing is done: the snail hops for joy (if it drew something) and goes into its shell. */
function sayGoodbye(engine: PaintEngine, drew: boolean): void {
  stopFarewell();
  const snail = walker;
  if (!snail || lessMotion() || typeof requestAnimationFrame === 'undefined') {
    walker = null;
    engine.setPen(null);
    return;
  }
  const moves = drew ? (['happy', 'goHome'] as const) : (['goHome'] as const);
  let last = 0;
  const tick = (time: number) => {
    const elapsed = last ? Math.min(100, time - last) : 16;
    last = time;
    // It stands up at once, not after a moment.
    wait(snail, moves, snail.mode === 'stand' ? elapsed : Math.max(elapsed, 250));
    if (standingDone(snail)) {
      walker = null;
      farewell = 0;
      engine.setPen(null);
      return;
    }
    showSnail(engine, snail);
    farewell = requestAnimationFrame(tick);
  };
  farewell = requestAnimationFrame(tick);
}

/** The strokes that have come so far, without a gap. */
function arrived(current: Run): DrawingStroke[] {
  const strokes: DrawingStroke[] = [];
  for (const stroke of current.strokes) {
    if (!stroke) break;
    strokes.push(stroke);
  }
  return strokes;
}

/** The part of the painting in view, in its pixels; undefined when it cannot be measured. */
function inView(engine: PaintEngine): Box | undefined {
  const canvas = document.querySelector<HTMLCanvasElement>('.paint-stage__canvas');
  const area = canvas?.closest('.paint-stage') ?? canvas?.parentElement;
  if (!canvas || !area) return undefined;
  const sheet = canvas.getBoundingClientRect();
  const frame = area.getBoundingClientRect();
  if (sheet.width <= 0 || frame.width <= 0) return undefined;
  const scale = sheet.width / engine.width;
  const left = Math.max(sheet.left, frame.left, 0);
  const top = Math.max(sheet.top, frame.top, 0);
  const right = Math.min(sheet.right, frame.right, window.innerWidth);
  const bottom = Math.min(sheet.bottom, frame.bottom, window.innerHeight);
  if (right - left < 40 || bottom - top < 40) return undefined;
  return {
    x: (left - sheet.left) / scale,
    y: (top - sheet.top) / scale,
    width: (right - left) / scale,
    height: (bottom - top) / scale,
  };
}

function schedule(current: Run): void {
  if (current.frame || typeof requestAnimationFrame === 'undefined') return;
  current.frame = requestAnimationFrame((time) => {
    current.frame = 0;
    step(current, time);
  });
}

function step(current: Run, time: number): void {
  if (run !== current || !current.engine || !current.drawing) return;
  const strokes = arrived(current);
  const elapsed = current.last ? Math.min(100, time - current.last) : 16;
  current.last = time;
  const drawing = { ...current.drawing, strokes };
  if (lessMotion()) {
    current.progress = strokes.length;
    current.engine.setPen(null);
  } else {
    const snail = (walker ??= newWalker(entryPoint(drawing.box, current.engine), -Math.PI / 4));
    let left = elapsed;
    let painted = false;
    let crawling = false;
    while (left > 0 && current.progress < strokes.length) {
      const index = Math.floor(current.progress);
      const line = strokeLine(drawing, strokes[index]!);
      // The snail first crawls to where the line starts.
      if (current.reached <= index && line[0]) {
        left = crawlTo(snail, line[0], left);
        if (left <= 0) {
          crawling = true;
          break;
        }
        current.reached = index + 1;
      }
      const length = lineLength(line);
      const duration = Math.max(shortest, length / speed);
      const share = Math.min(index + 1 - current.progress, left / duration);
      current.progress += share;
      left -= share * duration;
      painted = true;
    }
    const tip = drawingPen(drawing, current.progress);
    if (painted && tip) paintAt(snail, tip, elapsed);
    else if (!crawling) wait(snail, current.loading ? ['dip'] : ['prepare', 'think'], elapsed);
    showSnail(current.engine, snail);
  }
  current.engine.sketchDrawing(drawing, current.progress, false);
  if (current.done && !current.loading && current.progress >= strokes.length) {
    complete(current);
    return;
  }
  schedule(current);
}

/** The drawing is drawn: it joins the painting, selected, with the select tool to move it. */
function complete(current: Run): void {
  if (run === current) run = null;
  usePaintBridge.getState().setDrawingInProgress(false);
  const engine = current.engine;
  if (!engine || !current.drawing) return;
  const strokes = arrived(current);
  const replaced = current.replaced;
  // What was hidden while it was drawn again comes back as it was, so one step undoes the change.
  if (replaced) engine.previewDrawing(replaced);
  if (strokes.length === 0 && !current.drawing.image) {
    engine.sketchDrawing(null);
    sayGoodbye(engine, false);
    announce(t('paint.drawings.stopped', { name: current.start.name }));
    return;
  }
  sayGoodbye(engine, true);
  const drawing = { ...current.drawing, strokes };
  if (replaced) {
    engine.sketchDrawing(null);
    engine.changeDrawing(replaced.id, () => ({ ...drawing, id: replaced.id }));
    engine.selectDrawing(replaced.id);
    usePaintBridge.getState().chooseTool?.('select');
    announce(t('paint.drawings.redrawn', { name: drawing.name }));
    return;
  }
  engine.addDrawing(drawing);
  usePaintBridge.getState().chooseTool?.('select');
  announce(
    t(current.fromLibrary ? 'paint.drawings.fromLibrary' : 'paint.drawings.drawn', {
      name: drawing.name,
      where: drawingWhere(i18n.t, drawing, { width: engine.width, height: engine.height }),
    }),
  );
}

/** A new drawing starts: the paint mode opens if it is closed, and the drawing finds its place. */
export async function startDrawing(start: DrawingStart): Promise<void> {
  if (run && run.start.id !== start.id) {
    // Another drawing was still being drawn: it ends with what came of it.
    const previous = run;
    previous.done = true;
    previous.progress = arrived(previous).length;
    complete(previous);
  }
  const current: Run = {
    start,
    fromLibrary: false,
    replaced: null,
    strokes: [],
    done: false,
    loading: false,
    engine: null,
    drawing: null,
    progress: 0,
    last: 0,
    frame: 0,
    reached: 0,
  };
  run = current;
  // A snail still saying goodbye goes on from where it is.
  stopFarewell();
  usePaintBridge.getState().setDrawingInProgress(true);
  announce(t('paint.drawings.drawing', { name: start.name }));
  const engine = await whenPaintReady();
  if (run !== current) return;
  current.engine = engine;
  loadSheets();
  // Drawn again changed: in the place of the old one, which is hidden until it is done.
  const replaced = start.replaces
    ? (engine.drawings.find((drawing) => drawing.id === start.replaces) ?? null)
    : null;
  current.replaced = replaced;
  if (replaced && !replaced.image) engine.previewDrawing({ ...replaced, strokes: [] });
  const box =
    replaced?.box ?? placeBox(start.place ?? 'center', engine, start.size ?? 0.35, inView(engine));
  current.drawing = {
    id: start.id,
    name: start.name,
    style: start.style,
    box,
    rotation: replaced?.rotation ?? 0,
    strokes: [],
  };
  schedule(current);
}

/** A stroke of the drawing being drawn has come. */
export function addStroke(drawingId: string, index: number, data: unknown): void {
  if (!run || run.start.id !== drawingId) return;
  const parsed = strokePartSchema.shape.stroke.safeParse(data);
  const stroke = parsed.success ? strokeOf(parsed.data) : null;
  if (!stroke) return;
  run.strokes[index] = stroke;
  schedule(run);
}

/** The whole drawing has come: it is drawn to its end (and drawn at all, if it was not begun). */
export async function endDrawing(part: DrawingPart, fromLibrary = false): Promise<void> {
  if (!run || run.start.id !== part.id) await startDrawing(part);
  const current = run;
  if (!current || current.start.id !== part.id) return;
  current.fromLibrary = fromLibrary;
  part.strokes.forEach((data, index) => {
    const stroke = strokeOf(data);
    if (stroke) current.strokes[index] = stroke;
  });
  if (part.image) {
    current.loading = true;
    const engine = current.engine ?? (await whenPaintReady());
    try {
      await engine.prepareDrawingImage(part);
    } catch {
      if (run === current) {
        current.loading = false;
        current.done = true;
        schedule(current);
      }
      return;
    }
    if (run !== current || !current.drawing) return;
    current.loading = false;
    current.drawing = { ...current.drawing, image: part.image };
    usePaintBridge.getState().setGenerationProgress(null);
  }
  current.done = true;
  schedule(current);
}

/** The answer ended (or was stopped) before the drawing did: it keeps what was drawn. */
export function stopDrawing(): void {
  if (!run) return;
  run.done = true;
  schedule(run);
}

/** Finish the currently received strokes at once when the person presses Stop. */
export function finishDrawing(): void {
  if (!run) return;
  run.done = true;
  run.progress = arrived(run).length;
  if (run.engine && run.drawing) complete(run);
}

let drawnAgain = 0;

/** The same drawing drawn again, as a new one, in front of people. */
export async function drawAgain(part: DrawingPart): Promise<void> {
  drawnAgain += 1;
  // A new drawing, even when this one was drawn in the place of another.
  await endDrawing({ ...part, id: `${part.id}-again-${drawnAgain}`, replaces: undefined });
}

/** The drawing a change is for: by id or name, else the selected one, else the newest. */
function drawingFor(engine: PaintEngine, target: string | undefined): Drawing | null {
  const all = engine.drawings;
  if (target) {
    const said = target.toLowerCase();
    return (
      all.find((drawing) => drawing.id === target) ??
      all.find((drawing) => drawing.name.toLowerCase() === said) ??
      all.find((drawing) => drawing.name.toLowerCase().startsWith(said.slice(0, 4))) ??
      null
    );
  }
  return engine.selectedDrawing ?? all[all.length - 1] ?? null;
}

/** Applies a change of a drawing (from the assistant, the voice or typed words) and says it. */
export async function applyDrawingChange(change: DrawingChange): Promise<boolean> {
  const engine = await whenPaintReady();
  const drawing = drawingFor(engine, change.target);
  if (!drawing) return false;
  const size = { width: engine.width, height: engine.height };
  const name = drawing.name;
  if (change.change === 'remove') {
    engine.removeDrawing(drawing.id);
    announce(t('paint.drawings.removed', { name }));
    return true;
  }
  if (change.change === 'flatten') {
    engine.flattenDrawing(drawing.id);
    announce(t('paint.drawings.flattened', { name }));
    return true;
  }
  const amount = change.amount;
  const next = engine.changeDrawing(drawing.id, (current) => {
    switch (change.change) {
      case 'left':
        return moveDrawing(current, -(amount ?? 80), 0);
      case 'right':
        return moveDrawing(current, amount ?? 80, 0);
      case 'up':
        return moveDrawing(current, 0, -(amount ?? 80));
      case 'down':
        return moveDrawing(current, 0, amount ?? 80);
      case 'bigger':
        return scaleDrawing(current, Math.max(1.05, amount ?? 1.3));
      case 'smaller':
        return scaleDrawing(current, 1 / Math.max(1.05, amount ?? 1.3));
      case 'rotate':
        return rotateDrawing(current, amount ?? 30);
      case 'recolor':
        return change.color ? recolorDrawing(current, change.color) : current;
      case 'restyle':
        return change.style ? restyleDrawing(current, change.style) : current;
      default:
        return current;
    }
  });
  if (!next) return false;
  engine.selectDrawing(next.id);
  switch (change.change) {
    case 'bigger':
    case 'smaller':
      announce(
        t('paint.drawings.sized', {
          name,
          share: Math.round((next.box.width / size.width) * 100),
        }),
      );
      break;
    case 'rotate':
      announce(t('paint.drawings.rotated', { name, degrees: Math.round(next.rotation) }));
      break;
    case 'recolor':
      announce(
        t('paint.drawings.recolored', {
          name,
          colour: t(`paint.colours.${colorFamily(change.color ?? '#2a2522')}`),
        }),
      );
      break;
    case 'restyle':
      announce(
        t('paint.drawings.restyled', {
          name,
          style: change.style?.description ?? t(`paint.drawings.styles.${next.style.kind}`),
        }),
      );
      break;
    default:
      announce(t('paint.drawings.moved', { name, where: drawingWhere(i18n.t, next, size) }));
  }
  return true;
}

/** A data part of the assistant's answer about drawings, wherever it comes from. */
export function receiveDrawingPart(part: { type: string; data?: unknown }): void {
  switch (part.type) {
    case 'data-generation-progress': {
      const parsed = generationProgressSchema.safeParse(part.data);
      if (parsed.success) usePaintBridge.getState().setGenerationProgress(parsed.data);
      break;
    }
    case 'data-drawing-start': {
      const parsed = drawingStartSchema.safeParse(part.data);
      if (parsed.success) void startDrawing(parsed.data);
      break;
    }
    case 'data-stroke': {
      const parsed = strokePartSchema.safeParse(part.data);
      if (parsed.success) addStroke(parsed.data.drawingId, parsed.data.index, parsed.data.stroke);
      break;
    }
    case 'data-drawing': {
      const parsed = drawingPartSchema.safeParse(part.data);
      if (parsed.success) void endDrawing(parsed.data);
      break;
    }
    case 'data-drawing-change': {
      const parsed = drawingChangeSchema.safeParse(part.data);
      if (parsed.success) void applyDrawingChange(parsed.data);
      break;
    }
  }
}

let drawnFromLibrary = 0;

/**
 * Draws a request from the library when the assistant cannot answer (offline, or it is down):
 * the same drawing in front of people, and it says where it came from. False when the library
 * does not know the thing.
 */
export async function drawFromLibrary(text: string, language: string): Promise<boolean> {
  const found = await libraryDrawing(text, language);
  if (!found) return false;
  drawnFromLibrary += 1;
  await endDrawing({ id: `library-${drawnFromLibrary}`, ...found }, true);
  return true;
}

/** Forgets a drawing being drawn (leaving the editor); what was drawn stays where it was. */
export function resetDrawing(): void {
  if (run?.frame && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(run.frame);
  run = null;
  stopFarewell();
  walker = null;
  usePaintBridge.getState().setDrawingInProgress(false);
  usePaintBridge.getState().setGenerationProgress(null);
}
