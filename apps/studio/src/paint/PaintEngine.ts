import {
  applyOps,
  type Box,
  boxBetween,
  brushSegment,
  type BrushStyle,
  burstOps,
  clampBox,
  type DragMode,
  dragBox,
  type Drawing,
  drawingBounds,
  drawingOps,
  drawingPen,
  eraserSegment,
  floodFill,
  grabAt,
  handlesOf,
  hexToRgb,
  hitDrawing,
  historyBudget,
  type LineKind,
  lineOps,
  mirrorOps,
  moveDrawing,
  type Paint,
  type PaintAction,
  type PaintOp,
  placePasted,
  type Point,
  pressureSize,
  pushSnapshot,
  redoSnapshot,
  rgbToHex,
  scaleDrawing,
  type ShapeKind,
  shapeOps,
  type Snapshots,
  startSnapshots,
  textOps,
  undoSnapshot,
} from '@ssb/paint';

import { changedBox, pixelBox, unionBox } from './changedBox';
import { slotPoint, type WheelChoice } from './live/colourWheel';
import { isBlank } from './site/siteDrawing';

/** The tools that work with a mouse, a finger, a pen or the keyboard. */
export const paintTools = [
  'brush',
  'line',
  'shape',
  'burst',
  'fill',
  'text',
  'select',
  'eyedropper',
  'eraser',
  'particles',
  'hand',
  'voice',
] as const;
export type PaintTool = (typeof paintTools)[number];

/** The tools that paint over time (the particles, the hand, the voice): they need a frame loop. */
export const liveTools: ReadonlySet<PaintTool> = new Set(['particles', 'hand', 'voice']);

/** What the live tools show over the painting and never paint: where they are aiming. */
export interface LiveOverlay {
  /**
   * A ring where the hand or the voice is: filled while it paints, in the brush's colour when
   * `color` is given (so the hand sees what it will paint).
   */
  ring?: { point: Point; active: boolean; size: number; color?: string };
  /** The particles of the swarm. */
  particles?: readonly Point[];
  /** The hand's wheel of colours: filling its ring while it opens, then its choices around. */
  wheel?: {
    centre: Point;
    radius: number;
    choices: readonly WheelChoice[];
    hovered: number | null;
    /** 0–1 while it opens; 1 when it is open. */
    progress: number;
  };
}

export interface PaintOptions {
  tool: PaintTool;
  brush: BrushStyle;
  line: LineKind;
  shape: ShapeKind;
  filled: boolean;
  paint: Paint;
  /** Every mark is painted again mirrored across the vertical middle. */
  symmetry: boolean;
  /** CSS font family of the text tool. */
  font: string;
}

/** A painting at one moment: its pixels, its drawings and what was done to it. */
interface Snapshot {
  image: ImageData;
  actions: PaintAction[];
  drawings: Drawing[];
}

/** A piece lifted off the painting (or a pasted picture) that floats until it is placed. */
interface Floating {
  image: HTMLCanvasElement;
  box: Box;
  /** Where it was lifted from (it goes back there when cancelled); null for a pasted picture. */
  origin: Box | null;
}

type Drag =
  | { kind: 'stroke'; last: Point; drawn: boolean }
  | { kind: 'two-point'; start: Point; end: Point }
  | { kind: 'marquee'; start: Point; end: Point }
  | { kind: 'floating'; mode: DragMode; start: Point; box: Box }
  | { kind: 'drawing'; mode: DragMode; start: Point; drawing: Drawing; moved: boolean };

/** What the workspace shows of the painting. */
export interface PaintState {
  canUndo: boolean;
  canRedo: boolean;
  actions: readonly PaintAction[];
  width: number;
  height: number;
  /** How many times the painting has changed since the engine was made. */
  changes: number;
  /** The drawings over the painting, the last one on top. */
  drawings: readonly Drawing[];
  /** The id of the drawing that is selected, if any. */
  selectedDrawing: string | null;
}

/**
 * A change of what the painting shows (its layer and drawings together), for the others of a
 * room: the drawing instructions painted, when that is all that happened; else the box where the
 * pixels changed (the bucket, a selection, undo), or everything taken away.
 */
export type PaintStep =
  { kind: 'ops'; ops: PaintOp[] } | { kind: 'box'; box: Box } | { kind: 'clear' };

/** Who follows the painting's changes (a room). */
export interface PaintListeners {
  step(step: PaintStep): void;
  /** What is painted right now and not yet a step, and where the pointer is. */
  drawing(update: { ops?: PaintOp[]; cursor?: Point | null }): void;
}

/** The layers of the others of a room: under this painting's layer, and over it. */
/** The snail that draws in front of people: a frame of a sheet, placed and turned. */
export interface PenSprite {
  image: CanvasImageSource;
  /** The square frame on the sheet, in the sheet's pixels. */
  source: { x: number; y: number; size: number };
  /** The point of the painting the anchor goes to. */
  at: Point;
  /** The point of the frame (in its pixels) placed at `at` and turned around. */
  anchor: Point;
  /** Turned clockwise, in radians. */
  angle: number;
  /** Mirrored (facing left). */
  flip: boolean;
  /** The frame's size on the screen, in CSS pixels. */
  size: number;
}

export interface PaintEvents {
  /** The history, the size or the painting's actions changed. */
  change(state: PaintState): void;
  /** The eyedropper picked a colour. */
  pick(color: string): void;
  /** The text tool asks for words to write at a point. */
  askText(point: Point): void;
  /** A piece started or stopped floating. */
  floating(active: boolean): void;
}

const handleReach = 10;
const checker = 16;

function canvas(width: number, height: number): HTMLCanvasElement {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element;
}

function context(element: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = element.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No 2D canvas');
  return ctx;
}

/**
 * The painting behind the paint mode: a layer of pixels with its history, the tools that paint
 * on it, and a view canvas that shows the layer over its background with what is being drawn
 * (the line before it is let go, the selection, the keyboard cursor). The view is drawn only
 * when something changes, never in a loop.
 */
export class PaintEngine {
  width: number;
  height: number;
  background: string;
  options: PaintOptions;
  /** The keyboard's drawing cursor, when the keyboard is in use. */
  cursor: Point | null = null;
  /** The keyboard holds the pen down: moving the cursor paints. */
  penDown = false;
  /** The first point of a line, shape or selection made with the keyboard. */
  anchor: Point | null = null;
  /** Where the pointer is over the painting, and whether it is pressed (for the live tools). */
  pointer: { point: Point | null; down: boolean } = { point: null, down: false };
  /** How many times the painting has changed (each step, undo, redo, load and new size). */
  changes = 0;
  private overlay: LiveOverlay = {};
  private overSite = false;
  private blocked: readonly { top: number; height: number }[] = [];

  private layer: HTMLCanvasElement;
  private layerCtx: CanvasRenderingContext2D;
  private view: HTMLCanvasElement | null = null;
  private history: Snapshots<Snapshot>;
  private drag: Drag | null = null;
  private floatingPiece: Floating | null = null;
  private frame = 0;
  private scale = 1;
  private strokeAction: PaintAction | null = null;
  private random: () => number;
  private drawingList: Drawing[] = [];
  private selected: string | null = null;
  /** A drawing being drawn in front of people (by the assistant), up to `progress` strokes. */
  private sketching: { drawing: Drawing; progress: number; pen: boolean } | null = null;
  private pen: PenSprite | null = null;
  private drawingCache = new WeakMap<Drawing, PaintOp[]>();
  private imageCache = new WeakMap<
    NonNullable<Drawing['image']>,
    { image: HTMLImageElement; ready: Promise<void> }
  >();
  private listeners: PaintListeners | null = null;
  /** The painting as the listeners last heard of it. */
  private synced: Snapshot | null = null;
  /** The instructions painted since then, and whether pixels changed in other ways. */
  private recording: PaintOp[] = [];
  private direct = false;
  private cleared = false;
  private roomPicture: HTMLCanvasElement | null = null;
  private roomPreview: readonly PaintOp[] = [];
  private previewLayer: HTMLCanvasElement | null = null;

  constructor(
    width: number,
    height: number,
    background: string,
    options: PaintOptions,
    private events: PaintEvents,
    random: () => number = Math.random,
  ) {
    this.width = width;
    this.height = height;
    this.background = background;
    this.options = options;
    this.random = random;
    this.layer = canvas(width, height);
    this.layerCtx = context(this.layer);
    this.history = startSnapshots(this.snapshot([]));
  }

  // ---------------------------------------------------------------- view

  attach(view: HTMLCanvasElement | null): void {
    this.view = view;
    if (view) {
      view.width = this.width;
      view.height = this.height;
    }
    this.requestRender();
  }

  /** How many screen pixels a painting pixel takes, so the overlays keep their thickness. */
  setDisplayScale(scale: number): void {
    this.scale = scale > 0 ? scale : 1;
    this.requestRender();
  }

  setOptions(options: PaintOptions): void {
    const toolChanged = options.tool !== this.options.tool;
    this.options = options;
    if (toolChanged) {
      if (this.floatingPiece && options.tool !== 'select') this.commitFloating();
      this.anchor = null;
      this.penDown = false;
    }
    this.requestRender();
  }

  setBackground(background: string): void {
    this.background = background;
    this.requestRender();
  }

  requestRender(): void {
    if (this.frame || typeof requestAnimationFrame === 'undefined') {
      if (typeof requestAnimationFrame === 'undefined') this.render();
      return;
    }
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  destroy(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.view = null;
  }

  private drawBackground(ctx: CanvasRenderingContext2D, forView: boolean): void {
    if (this.background !== 'transparent') {
      ctx.fillStyle = this.background;
      ctx.fillRect(0, 0, this.width, this.height);
    } else if (forView && !this.overSite) {
      // A light chequer shows that the picture has no background.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.fillStyle = '#ece6dc';
      for (let y = 0; y < this.height; y += checker) {
        for (let x = (y / checker) % 2 ? checker : 0; x < this.width; x += checker * 2) {
          ctx.fillRect(x, y, checker, checker);
        }
      }
    }
  }

  render(): void {
    const view = this.view;
    const ctx = view?.getContext('2d');
    if (!view || !ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);
    this.drawBackground(ctx, true);
    if (this.roomPreview.length) {
      const preview = (this.previewLayer ??= canvas(this.width, this.height));
      if (preview.width !== this.width) preview.width = this.width;
      if (preview.height !== this.height) preview.height = this.height;
      const ink = context(preview);
      ink.clearRect(0, 0, this.width, this.height);
      ink.drawImage(this.layer, 0, 0);
      applyOps(ink, [...this.roomPreview]);
      ctx.drawImage(preview, 0, 0);
    } else {
      ctx.drawImage(this.layer, 0, 0);
    }
    this.drawDrawings(ctx);
    const line = 1.5 / this.scale;

    // What is being drawn and is not on the layer yet.
    if (this.drag?.kind === 'two-point') this.previewTwoPoint(ctx, this.drag.start, this.drag.end);
    if (
      this.anchor &&
      this.cursor &&
      (this.options.tool === 'line' || this.options.tool === 'shape')
    ) {
      this.previewTwoPoint(ctx, this.anchor, this.cursor);
    }
    const marquee =
      this.drag?.kind === 'marquee'
        ? boxBetween(this.drag.start, this.drag.end)
        : this.anchor && this.cursor && this.options.tool === 'select' && !this.floatingPiece
          ? boxBetween(this.anchor, this.cursor)
          : null;
    if (marquee) this.outline(ctx, marquee, line);

    if (this.floatingPiece) {
      const { image, box } = this.floatingPiece;
      ctx.drawImage(image, box.x, box.y, box.width, box.height);
      this.outline(ctx, box, line);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#2a2522';
      ctx.lineWidth = line;
      const half = 5 / this.scale;
      for (const handle of Object.values(handlesOf(box))) {
        ctx.fillRect(handle.x - half, handle.y - half, half * 2, half * 2);
        ctx.strokeRect(handle.x - half, handle.y - half, half * 2, half * 2);
      }
      ctx.restore();
    }

    // Over the site: the parts outside every section are hatched, since nothing drawn there stays.
    if (this.overSite && this.blocked.length) {
      ctx.save();
      ctx.fillStyle = 'rgba(42, 37, 34, 0.18)';
      ctx.strokeStyle = 'rgba(42, 37, 34, 0.28)';
      ctx.lineWidth = line * 2;
      for (const gap of this.blocked) {
        ctx.fillRect(0, gap.top, this.width, gap.height);
        const step = 24 / this.scale;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, gap.top, this.width, gap.height);
        ctx.clip();
        ctx.beginPath();
        for (let x = -gap.height; x < this.width; x += step) {
          ctx.moveTo(x, gap.top + gap.height);
          ctx.lineTo(x + gap.height, gap.top);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
    if (this.overlay.particles?.length) {
      ctx.save();
      ctx.fillStyle = 'rgba(42, 37, 34, 0.35)';
      const radius = 2.5 / this.scale;
      for (const particle of this.overlay.particles) {
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (this.overlay.ring) {
      const { point, active, size, color } = this.overlay.ring;
      const radius = Math.max(10 / this.scale, size);
      ctx.save();
      ctx.lineWidth = line * 2;
      if (color) {
        // The brush's colour inside, a dark and a light edge, so it shows on any picture.
        ctx.globalAlpha = active ? 0.85 : 0.35;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius + line * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = active ? '#d9412f' : '#2a2522';
      } else {
        ctx.strokeStyle = active ? '#d9412f' : '#2a2522';
        ctx.fillStyle = active ? 'rgba(217, 65, 47, 0.18)' : 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (this.overlay.wheel) this.drawWheel(ctx, this.overlay.wheel, line);
    this.drawSelectedDrawing(ctx, line);
    this.drawPen(ctx);
    if (this.cursor) this.drawCursor(ctx, this.cursor, line);
  }

  private opsOf(drawing: Drawing): PaintOp[] {
    let ops = this.drawingCache.get(drawing);
    if (!ops) {
      ops = drawingOps(drawing);
      this.drawingCache.set(drawing, ops);
    }
    return ops;
  }

  /** Decode once per artwork, shared by moves, undo snapshots and exports. */
  prepareDrawingImage(drawing: Pick<Drawing, 'image'>): Promise<void> {
    if (!drawing.image) return Promise.resolve();
    const cached = this.imageCache.get(drawing.image);
    if (cached) return cached.ready;
    const image = new Image();
    const ready = new Promise<void>((resolve, reject) => {
      image.onload = () => {
        this.requestRender();
        resolve();
      };
      image.onerror = () => reject(new Error('drawing_invalid_art'));
    });
    this.imageCache.set(drawing.image, { image, ready });
    image.src = drawing.image.dataUrl;
    return ready;
  }

  private drawOneDrawing(ctx: CanvasRenderingContext2D, drawing: Drawing): void {
    if (!drawing.image) {
      applyOps(ctx, this.opsOf(drawing));
      return;
    }
    void this.prepareDrawingImage(drawing).catch(() => undefined);
    const image = this.imageCache.get(drawing.image)?.image;
    if (!image?.complete || !image.naturalWidth) return;
    const { x, y, width, height } = drawing.box;
    ctx.save();
    ctx.translate(x + width / 2, y + height / 2);
    ctx.rotate((drawing.rotation * Math.PI) / 180);
    ctx.drawImage(image, -width / 2, -height / 2, width, height);
    ctx.restore();
  }

  /** The drawings over the layer, and the one being drawn so far. */
  private drawDrawings(ctx: CanvasRenderingContext2D): void {
    for (const drawing of this.drawingList) this.drawOneDrawing(ctx, drawing);
    if (this.sketching) {
      if (this.sketching.drawing.image) this.drawOneDrawing(ctx, this.sketching.drawing);
      else applyOps(ctx, drawingOps(this.sketching.drawing, this.sketching.progress));
    }
  }

  private drawSelectedDrawing(ctx: CanvasRenderingContext2D, line: number): void {
    const drawing = this.drawingList.find((item) => item.id === this.selected);
    if (!drawing) return;
    const box = drawingBounds(drawing);
    this.outline(ctx, box, line);
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#2a2522';
    ctx.lineWidth = line;
    const half = 5 / this.scale;
    const handles = handlesOf(box);
    for (const handle of [handles.nw, handles.ne, handles.se, handles.sw]) {
      ctx.fillRect(handle.x - half, handle.y - half, half * 2, half * 2);
      ctx.strokeRect(handle.x - half, handle.y - half, half * 2, half * 2);
    }
    ctx.restore();
  }

  /** The hand's wheel of colours: its ring filling while it opens, then its choices around. */
  private drawWheel(
    ctx: CanvasRenderingContext2D,
    wheel: NonNullable<LiveOverlay['wheel']>,
    line: number,
  ): void {
    const { centre, radius, choices, hovered, progress } = wheel;
    ctx.save();
    ctx.lineCap = 'round';
    if (progress < 1) {
      ctx.lineWidth = line * 5;
      ctx.strokeStyle = 'rgba(42, 37, 34, 0.25)';
      ctx.beginPath();
      ctx.arc(centre.x, centre.y, radius * 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#d9412f';
      ctx.beginPath();
      ctx.arc(
        centre.x,
        centre.y,
        radius * 0.35,
        -Math.PI / 2,
        -Math.PI / 2 + progress * Math.PI * 2,
      );
      ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(255, 253, 248, 0.82)';
    ctx.strokeStyle = '#2a2522';
    ctx.lineWidth = line * 2;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius * 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    choices.forEach((choice, slot) => {
      const at = slotPoint(centre, slot, choices.length, radius);
      const size = radius * (slot === hovered ? 0.36 : 0.26);
      ctx.lineWidth = line * (slot === hovered ? 4 : 2);
      ctx.fillStyle = choice.kind === 'colour' ? choice.colour : '#ffffff';
      ctx.strokeStyle = '#2a2522';
      ctx.beginPath();
      ctx.arc(at.x, at.y, size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (choice.kind === 'size') {
        // A plus for a thicker brush, a minus for a thinner one.
        const arm = size * 0.5;
        ctx.lineWidth = line * 3;
        ctx.beginPath();
        ctx.moveTo(at.x - arm, at.y);
        ctx.lineTo(at.x + arm, at.y);
        if (choice.step > 0) {
          ctx.moveTo(at.x, at.y - arm);
          ctx.lineTo(at.x, at.y + arm);
        }
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  /** The pen: the assistant's snail where it is, else a dot at the tip of the line being drawn. */
  private drawPen(ctx: CanvasRenderingContext2D): void {
    if (this.pen) {
      const { image, source, at, anchor, angle, flip, size } = this.pen;
      // The same size on the screen at any zoom.
      const factor = size / this.scale / source.size;
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(angle);
      ctx.scale(flip ? -factor : factor, factor);
      ctx.drawImage(
        image,
        source.x,
        source.y,
        source.size,
        source.size,
        -anchor.x,
        -anchor.y,
        source.size,
        source.size,
      );
      ctx.restore();
      return;
    }
    if (!this.sketching?.pen) return;
    const point = drawingPen(this.sketching.drawing, this.sketching.progress);
    if (!point) return;
    ctx.save();
    ctx.fillStyle = '#d9412f';
    ctx.beginPath();
    ctx.arc(point.x, point.y, 6 / this.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------- a room

  /** Follows every change of the painting from now on (null: nobody does). */
  listen(listeners: PaintListeners | null): void {
    this.listeners = listeners;
    this.synced = listeners ? this.history.present : null;
    this.recording = [];
    this.direct = false;
    this.cleared = false;
  }

  /** Applies a committed room update when no local gesture is holding the pixels. */
  receiveRoomPicture(picture: HTMLCanvasElement): void {
    this.roomPicture = picture;
    this.applyRoomPicture();
  }

  previewRoomOps(ops: readonly PaintOp[]): void {
    this.roomPreview = ops;
    if (ops.length === 0) this.previewLayer = null;
    this.requestRender();
  }

  private applyRoomPicture(): void {
    const picture = this.roomPicture;
    if (!picture || this.drag || this.floatingPiece || this.recording.length) return;
    this.roomPicture = null;
    const ctx = picture.getContext('2d');
    if (!ctx) return;
    const next = ctx.getImageData(0, 0, this.width, this.height);
    const before = this.history.present.image;
    const box = changedBox(before, next);
    if (!box) return;
    const oldPixels = new Uint32Array(before.data.buffer);
    const newPixels = new Uint32Array(next.data.buffer);
    // Keep room edits through local undo and redo, including edits that overlap ours.
    for (const snapshot of [...this.history.past, ...this.history.future]) {
      const { width, height, data } = snapshot.image;
      const pixels = new Uint32Array(data.buffer);
      for (let y = box.y; y < Math.min(height, box.y + box.height); y += 1) {
        for (let x = box.x; x < Math.min(width, box.x + box.width); x += 1) {
          const index = y * next.width + x;
          if (oldPixels[index] !== newPixels[index]) pixels[y * width + x] = newPixels[index]!;
        }
      }
    }
    this.layerCtx.putImageData(next, 0, 0);
    this.history = { ...this.history, present: { ...this.history.present, image: next } };
    if (this.listeners) this.synced = this.history.present;
    this.notify();
    this.requestRender();
  }

  /** The layer with its drawings, in a box (what a step of the room shows there). */
  boxPicture(box: Box): HTMLCanvasElement {
    let source = this.layerCtx;
    if (this.drawingList.length > 0) {
      source = context(canvas(this.width, this.height));
      source.drawImage(this.layer, 0, 0);
      for (const drawing of this.drawingList) this.drawOneDrawing(source, drawing);
    }
    const out = canvas(Math.max(1, box.width), Math.max(1, box.height));
    context(out).putImageData(source.getImageData(box.x, box.y, out.width, out.height), 0, 0);
    return out;
  }

  /** Tells the listeners what changed since they last heard. */
  private sync(): void {
    const listeners = this.listeners;
    const before = this.synced;
    const after = this.history.present;
    const ops = this.recording;
    const { direct, cleared } = this;
    this.recording = [];
    this.direct = false;
    this.cleared = false;
    if (!listeners || !before || before === after) return;
    this.synced = after;
    this.roomPicture = null;
    if (cleared && after.drawings.length === 0) {
      listeners.step({ kind: 'clear' });
      return;
    }
    const sameDrawings =
      before.drawings.length === after.drawings.length &&
      before.drawings.every((drawing, index) => drawing === after.drawings[index]);
    const sameSize =
      before.image.width === after.image.width && before.image.height === after.image.height;
    if (!direct && sameDrawings && sameSize && ops.length > 0) {
      listeners.step({ kind: 'ops', ops });
      return;
    }
    let box = changedBox(before.image, after.image);
    if (!sameDrawings) {
      const kept = new Set(after.drawings);
      const was = new Set(before.drawings);
      for (const drawing of [
        ...before.drawings.filter((item) => !kept.has(item)),
        ...after.drawings.filter((item) => !was.has(item)),
      ]) {
        box = unionBox(box, drawingBounds(drawing));
      }
    }
    const whole = box && pixelBox(box, 8, this.width, this.height);
    if (whole) listeners.step({ kind: 'box', box: whole });
  }

  // ---------------------------------------------------------------- drawings

  get drawings(): readonly Drawing[] {
    return this.drawingList;
  }

  get selectedDrawing(): Drawing | null {
    return this.drawingList.find((drawing) => drawing.id === this.selected) ?? null;
  }

  /**
   * The snail that draws in front of people (the assistant's), as it is now: a frame of its
   * sheet, placed and turned on the painting; null when it is gone. Shown over everything.
   */
  setPen(pen: PenSprite | null): void {
    this.pen = pen;
    this.requestRender();
  }

  /**
   * Shows a drawing being drawn, up to `progress` strokes, with the pen at its tip (none with less
   * motion); null when it is done or stopped.
   */
  sketchDrawing(drawing: Drawing | null, progress = 0, pen = true): void {
    this.sketching = drawing ? { drawing, progress, pen } : null;
    this.requestRender();
  }

  /** Selects a drawing (null: none). */
  selectDrawing(id: string | null): void {
    const next = id && this.drawingList.some((drawing) => drawing.id === id) ? id : null;
    if (next === this.selected) return;
    this.selected = next;
    this.emit(false);
    this.requestRender();
  }

  /** A new drawing on top of the others, selected; one step to undo. */
  addDrawing(drawing: Drawing): void {
    this.sketching = null;
    this.drawingList = [...this.drawingList.filter((item) => item.id !== drawing.id), drawing];
    this.selected = drawing.id;
    const color = drawing.strokes[0]?.color ?? this.options.paint.color;
    this.commit({ tool: 'drawing', name: drawing.name, color });
  }

  /** A drawing changed (moved, sized, turned, coloured, restyled); one step to undo. */
  changeDrawing(id: string, change: (drawing: Drawing) => Drawing): Drawing | null {
    const drawing = this.drawingList.find((item) => item.id === id);
    if (!drawing) return null;
    const next = change(drawing);
    this.drawingList = this.drawingList.map((item) => (item.id === id ? next : item));
    this.commit(null);
    return next;
  }

  /** Takes a drawing away; one step to undo. */
  removeDrawing(id: string): boolean {
    if (!this.drawingList.some((drawing) => drawing.id === id)) return false;
    this.drawingList = this.drawingList.filter((drawing) => drawing.id !== id);
    if (this.selected === id) this.selected = null;
    this.commit(null);
    return true;
  }

  /** Puts a drawing into the painting's pixels, where it can no longer be moved; one step. */
  flattenDrawing(id: string): boolean {
    const drawing = this.drawingList.find((item) => item.id === id);
    if (!drawing) return false;
    if (drawing.image && !this.imageCache.get(drawing.image)?.image.naturalWidth) return false;
    this.drawOneDrawing(this.layerCtx, drawing);
    this.direct = true;
    this.drawingList = this.drawingList.filter((item) => item.id !== id);
    if (this.selected === id) this.selected = null;
    this.commit(null);
    return true;
  }

  /** Puts every drawing into the pixels (what the site keeps is pixels); one step, if any. */
  flattenDrawings(): boolean {
    if (this.drawingList.length === 0) return false;
    if (
      this.drawingList.some(
        (drawing) => drawing.image && !this.imageCache.get(drawing.image)?.image.naturalWidth,
      )
    )
      return false;
    this.bakeDrawings();
    this.commit(null);
    return true;
  }

  private bakeDrawings(): void {
    for (const drawing of this.drawingList) this.drawOneDrawing(this.layerCtx, drawing);
    this.direct = true;
    this.drawingList = [];
    this.selected = null;
  }

  /** The topmost drawing at a point of the painting, if any. */
  drawingAt(point: Point): Drawing | null {
    return hitDrawing(this.drawingList, point);
  }

  /** Shows a drawing moved by the hand while it holds it, not yet a step. */
  previewDrawing(drawing: Drawing): void {
    this.drawingList = this.drawingList.map((item) => (item.id === drawing.id ? drawing : item));
    this.requestRender();
  }

  /** What the hand moved becomes one step. */
  commitDrawing(): void {
    this.commit(null);
  }

  private previewTwoPoint(ctx: CanvasRenderingContext2D, start: Point, end: Point): void {
    ctx.save();
    ctx.globalAlpha = 0.7;
    applyOps(ctx, this.twoPointOps(start, end));
    ctx.restore();
  }

  private outline(ctx: CanvasRenderingContext2D, box: Box, line: number): void {
    ctx.save();
    ctx.lineWidth = line;
    ctx.setLineDash([6 / this.scale, 4 / this.scale]);
    ctx.strokeStyle = '#2a2522';
    ctx.strokeRect(box.x, box.y, box.width, box.height);
    ctx.lineDashOffset = 5 / this.scale;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(box.x, box.y, box.width, box.height);
    ctx.restore();
  }

  /** A crosshair with a ring the size of the tool: coral while the keyboard paints. */
  private drawCursor(ctx: CanvasRenderingContext2D, point: Point, line: number): void {
    const arm = 14 / this.scale;
    ctx.save();
    ctx.lineWidth = line * 2;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(point.x - arm, point.y);
    ctx.lineTo(point.x + arm, point.y);
    ctx.moveTo(point.x, point.y - arm);
    ctx.lineTo(point.x, point.y + arm);
    ctx.stroke();
    ctx.lineWidth = line;
    ctx.strokeStyle = this.penDown ? '#d9412f' : '#2a2522';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(
      point.x,
      point.y,
      Math.max(4 / this.scale, this.options.paint.size / 2),
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- the live tools

  /** The pointer moves over the painting without being pressed (the voice follows it). */
  hover(point: Point | null): void {
    this.pointer = { point, down: this.pointer.down };
    this.listeners?.drawing({ cursor: point });
  }

  /** What the live tools show over the painting. */
  setOverlay(overlay: LiveOverlay): void {
    this.overlay = overlay;
    this.requestRender();
  }

  /** Paint from a live tool (mirrored too, with the symmetry on), not yet a step of the history. */
  paintLive(ops: PaintOp[]): void {
    this.paintOps(ops);
    this.requestRender();
  }

  /** A stroke of the chosen brush between two points, from the hand. */
  brushLive(from: Point, to: Point): void {
    this.segment(from, to, 0.5);
    this.requestRender();
  }

  /** Erases between two points with the brush's size, from the hand's eraser. */
  eraseLive(from: Point, to: Point): void {
    this.paintOps(eraserSegment(from, to, this.options.paint.size));
    this.requestRender();
  }

  /** What a live tool painted becomes one step of the history. */
  commitLive(action: PaintAction): void {
    this.commit(action);
  }

  // ---------------------------------------------------------------- the keyboard

  /** Shows the keyboard's drawing cursor at a point, or hides it. */
  setCursor(point: Point | null): void {
    this.cursor = point;
    this.requestRender();
  }

  /** Marks (or forgets) the first point of a line, shape or selection made with the keyboard. */
  setAnchor(point: Point | null): void {
    this.anchor = point;
    this.requestRender();
  }

  /** Lowers the keyboard's pen at a point: moving the cursor paints until it is raised. */
  lowerPen(point: Point): void {
    this.penDown = true;
    this.cursor = point;
    // The particles paint by themselves where the cursor is (the live tools' loop).
    if (!liveTools.has(this.options.tool)) this.press(point);
  }

  /** Raises the keyboard's pen; the stroke becomes a step of the history. */
  raisePen(point?: Point): boolean {
    if (!this.penDown) return false;
    this.penDown = false;
    if (!liveTools.has(this.options.tool)) this.release(point);
    this.requestRender();
    return true;
  }

  // ---------------------------------------------------------------- history

  private snapshot(actions: PaintAction[]): Snapshot {
    return {
      image: this.layerCtx.getImageData(0, 0, this.width, this.height),
      actions,
      drawings: [...this.drawingList],
    };
  }

  get actions(): readonly PaintAction[] {
    return this.history.present.actions;
  }

  get canUndo(): boolean {
    return this.history.past.length > 0;
  }

  get canRedo(): boolean {
    return this.history.future.length > 0;
  }

  get hasPaint(): boolean {
    return this.drawingList.length > 0 || !isBlank(this.history.present.image.data);
  }

  private notify(): void {
    this.emit(true);
  }

  /** Tells the workspace what the painting is now; `changed` when the painting itself changed. */
  private emit(changed: boolean): void {
    if (changed) this.changes += 1;
    this.events.change({
      canUndo: this.canUndo,
      canRedo: this.canRedo,
      actions: this.actions,
      width: this.width,
      height: this.height,
      changes: this.changes,
      drawings: this.drawingList,
      selectedDrawing: this.selected,
    });
  }

  /** Keeps what is on the layer as a step of the history, with what was done. */
  private commit(action: PaintAction | null): void {
    if (
      this.listeners &&
      this.drawingList.length > 0 &&
      this.drawingList.every(
        (drawing) => !drawing.image || this.imageCache.get(drawing.image)?.image.naturalWidth,
      )
    ) {
      this.bakeDrawings();
    }
    const actions = action ? [...this.actions, action] : [...this.actions];
    this.history = pushSnapshot(
      this.history,
      this.snapshot(actions),
      (snapshot) => snapshot.image.data.byteLength,
      historyBudget,
    );
    this.notify();
    this.sync();
    this.requestRender();
  }

  private restore(snapshot: Snapshot): void {
    if (snapshot.image.width !== this.width || snapshot.image.height !== this.height) {
      this.setSize(snapshot.image.width, snapshot.image.height);
    }
    this.layerCtx.putImageData(snapshot.image, 0, 0);
    this.drawingList = [...snapshot.drawings];
    if (!this.drawingList.some((drawing) => drawing.id === this.selected)) this.selected = null;
  }

  undo(): boolean {
    this.cancelGesture();
    if (!this.canUndo) return false;
    this.history = undoSnapshot(this.history);
    this.restore(this.history.present);
    this.direct = true;
    this.notify();
    this.sync();
    this.requestRender();
    return true;
  }

  redo(): boolean {
    this.cancelGesture();
    if (!this.canRedo) return false;
    this.history = redoSnapshot(this.history);
    this.restore(this.history.present);
    this.direct = true;
    this.notify();
    this.sync();
    this.requestRender();
    return true;
  }

  // ---------------------------------------------------------------- painting

  private paintOps(ops: PaintOp[]): void {
    const painted = this.options.symmetry ? [...ops, ...mirrorOps(ops, this.width)] : ops;
    applyOps(this.layerCtx, painted);
    if (!this.listeners) return;
    this.recording.push(...painted);
    // A stroke or a live tool goes on a while: the others see it as it is painted.
    if (this.drag?.kind === 'stroke' || liveTools.has(this.options.tool)) {
      this.listeners.drawing({ ops: painted });
    }
  }

  private twoPointOps(start: Point, end: Point): PaintOp[] {
    const { tool, line, shape, filled, paint } = this.options;
    return tool === 'shape'
      ? shapeOps(shape, start, end, paint, filled)
      : lineOps(line, start, end, paint);
  }

  private segment(from: Point, to: Point, pressure: number): void {
    const { tool, brush, paint } = this.options;
    if (tool === 'eraser') {
      this.paintOps(eraserSegment(from, to, paint.size));
      return;
    }
    this.paintOps(
      brushSegment(
        brush,
        from,
        to,
        { ...paint, size: pressureSize(paint.size, pressure) },
        this.random,
      ),
    );
  }

  private strokeActionNow(): PaintAction {
    const { tool, brush, paint } = this.options;
    return tool === 'eraser'
      ? { tool: 'erase' }
      : { tool: 'brush', style: brush, color: paint.color };
  }

  /** A press of the pointer (or Enter at the keyboard cursor) at a point of the painting. */
  press(point: Point, pressure = 0.5): void {
    const { tool, paint } = this.options;
    this.pointer = { point, down: true };
    switch (tool) {
      case 'brush':
      case 'eraser':
        this.drag = { kind: 'stroke', last: point, drawn: true };
        this.strokeAction = this.strokeActionNow();
        this.segment(point, point, pressure);
        this.requestRender();
        break;
      case 'line':
      case 'shape':
        this.drag = { kind: 'two-point', start: point, end: point };
        break;
      case 'burst':
        this.paintOps(burstOps(point, paint, this.random));
        this.commit({ tool: 'burst', color: paint.color });
        break;
      case 'fill':
        this.fillAt(point);
        break;
      case 'eyedropper':
        this.events.pick(this.colorAt(point));
        break;
      case 'text':
        this.events.askText(point);
        break;
      case 'select':
        this.pressSelect(point);
        break;
    }
  }

  move(point: Point, pressure = 0.5): void {
    this.pointer = { point, down: this.pointer.down };
    this.listeners?.drawing({ cursor: point });
    const drag = this.drag;
    if (!drag) return;
    switch (drag.kind) {
      case 'stroke':
        this.segment(drag.last, point, pressure);
        drag.last = point;
        break;
      case 'two-point':
      case 'marquee':
        drag.end = point;
        break;
      case 'floating':
        if (this.floatingPiece) {
          this.floatingPiece.box = dragBox(
            drag.box,
            drag.mode,
            point.x - drag.start.x,
            point.y - drag.start.y,
          );
        }
        break;
      case 'drawing': {
        const dx = point.x - drag.start.x;
        const dy = point.y - drag.start.y;
        if (Math.hypot(dx, dy) > 1) drag.moved = true;
        this.previewDrawing(this.draggedDrawing(drag.drawing, drag.mode, dx, dy));
        break;
      }
    }
    this.requestRender();
  }

  /** A drawing moved from inside, or sized from a corner (around its middle, as it keeps its
   * shape). */
  private draggedDrawing(start: Drawing, mode: DragMode, dx: number, dy: number): Drawing {
    if (mode === 'move' || mode.length === 1) return moveDrawing(start, dx, dy);
    const bounds = drawingBounds(start);
    const box = dragBox(bounds, mode, dx, dy);
    const factor = Math.max(box.width / bounds.width, box.height / bounds.height);
    return scaleDrawing(start, factor);
  }

  release(point?: Point): void {
    this.pointer = { point: point ?? this.pointer.point, down: false };
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    switch (drag.kind) {
      case 'stroke':
        this.commit(this.strokeAction);
        this.strokeAction = null;
        break;
      case 'two-point':
        this.drawTwoPoint(drag.start, point ?? drag.end);
        break;
      case 'marquee':
        this.lift(boxBetween(drag.start, point ?? drag.end));
        break;
      case 'floating':
        this.requestRender();
        break;
      case 'drawing':
        if (drag.moved) this.commit(null);
        else this.requestRender();
        break;
    }
    this.applyRoomPicture();
  }

  /** Stops what the pointer was doing without keeping it (e.g. the pointer was cancelled). */
  cancelGesture(): void {
    const drag = this.drag;
    this.drag = null;
    if (drag?.kind === 'stroke') this.commit(this.strokeAction);
    if (drag?.kind === 'drawing') this.previewDrawing(drag.drawing);
    this.strokeAction = null;
    this.applyRoomPicture();
    this.requestRender();
  }

  /** A line or shape from one point to the other, kept when it is more than a click. */
  drawTwoPoint(start: Point, end: Point): boolean {
    const { tool, line, shape, filled, paint } = this.options;
    if (Math.hypot(end.x - start.x, end.y - start.y) < 2) {
      this.requestRender();
      return false;
    }
    this.paintOps(this.twoPointOps(start, end));
    this.commit(
      tool === 'shape'
        ? { tool: 'shape', kind: shape, color: paint.color, filled }
        : { tool: 'line', kind: line, color: paint.color },
    );
    return true;
  }

  fillAt(point: Point): number {
    const image = this.layerCtx.getImageData(0, 0, this.width, this.height);
    const rgb = hexToRgb(this.options.paint.color);
    const alpha = Math.round(this.options.paint.opacity * 255);
    let filled = floodFill(image, point.x, point.y, rgb, undefined, alpha);
    if (this.options.symmetry)
      filled += floodFill(image, this.width - point.x, point.y, rgb, undefined, alpha);
    if (filled === 0) return 0;
    this.layerCtx.putImageData(image, 0, 0);
    this.direct = true;
    this.commit({ tool: 'fill', color: this.options.paint.color });
    return filled;
  }

  /** The colour seen at a point: the painting over its background. */
  colorAt(point: Point): string {
    const x = Math.min(this.width - 1, Math.max(0, Math.floor(point.x)));
    const y = Math.min(this.height - 1, Math.max(0, Math.floor(point.y)));
    const [r = 0, g = 0, b = 0, a = 0] = this.bandPixels(y, 1).data.slice(x * 4, x * 4 + 4);
    const background =
      this.background !== 'transparent'
        ? this.background
        : !this.overSite && (Math.floor(x / checker) + Math.floor(y / checker)) % 2 === 0
          ? '#ece6dc'
          : '#ffffff';
    const under = hexToRgb(background);
    const alpha = a / 255;
    return rgbToHex({
      r: r * alpha + under.r * (1 - alpha),
      g: g * alpha + under.g * (1 - alpha),
      b: b * alpha + under.b * (1 - alpha),
    });
  }

  /** Writes text with its top left corner at a point. */
  writeText(point: Point, text: string): boolean {
    const ops = textOps(point, text, this.options.paint, this.options.font);
    if (ops.length === 0) return false;
    this.paintOps(ops);
    this.commit({ tool: 'text', text: text.trim(), color: this.options.paint.color });
    return true;
  }

  // ---------------------------------------------------------------- selection

  get hasFloating(): boolean {
    return this.floatingPiece !== null;
  }

  get floatingBox(): Box | null {
    return this.floatingPiece ? { ...this.floatingPiece.box } : null;
  }

  private pressSelect(point: Point): void {
    // A drawing is grabbed by a corner of the selected one, or anywhere inside one.
    const selected = this.selectedDrawing;
    const corner = selected && grabAt(drawingBounds(selected), point, handleReach / this.scale);
    const drawing =
      corner && corner !== 'move' && corner.length === 2
        ? selected
        : hitDrawing(this.drawingList, point);
    if (drawing && !this.floatingPiece) {
      const mode: DragMode = drawing === selected && corner ? corner : 'move';
      this.selectDrawing(drawing.id);
      this.drag = { kind: 'drawing', mode, start: point, drawing, moved: false };
      return;
    }
    this.selectDrawing(null);
    if (this.floatingPiece) {
      const mode = grabAt(this.floatingPiece.box, point, handleReach / this.scale);
      if (mode) {
        this.drag = { kind: 'floating', mode, start: point, box: { ...this.floatingPiece.box } };
        return;
      }
      this.commitFloating();
    }
    this.drag = { kind: 'marquee', start: point, end: point };
  }

  /** Lifts an area of the painting so it can be moved, resized, copied or deleted. */
  lift(area: Box): boolean {
    const box = clampBox(area, this.width, this.height);
    if (box.width < 4 || box.height < 4) {
      this.requestRender();
      return false;
    }
    const image = canvas(box.width, box.height);
    context(image).putImageData(
      this.layerCtx.getImageData(box.x, box.y, box.width, box.height),
      0,
      0,
    );
    this.layerCtx.clearRect(box.x, box.y, box.width, box.height);
    this.direct = true;
    this.floatingPiece = { image, box: { ...box }, origin: box };
    this.events.floating(true);
    this.commit(null);
    return true;
  }

  /** A picture (a file, the clipboard, a copied piece) floating in the middle of the painting. */
  pastePicture(source: CanvasImageSource, width: number, height: number): void {
    if (this.floatingPiece) this.commitFloating();
    const image = canvas(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
    context(image).drawImage(source, 0, 0, image.width, image.height);
    this.floatingPiece = { image, box: placePasted({ width, height }, this), origin: null };
    this.events.floating(true);
    this.requestRender();
  }

  /** Puts the floating piece down where it is. */
  commitFloating(): boolean {
    const piece = this.floatingPiece;
    if (!piece) return false;
    this.floatingPiece = null;
    const { image, box } = piece;
    this.layerCtx.drawImage(image, box.x, box.y, box.width, box.height);
    this.direct = true;
    this.events.floating(false);
    this.commit(piece.origin ? null : { tool: 'picture' });
    return true;
  }

  /** Puts a lifted piece back where it was; a pasted picture is dropped. */
  cancelFloating(): boolean {
    const piece = this.floatingPiece;
    if (!piece) return false;
    this.floatingPiece = null;
    this.events.floating(false);
    if (piece.origin) {
      const { image, origin } = piece;
      this.layerCtx.drawImage(image, origin.x, origin.y, origin.width, origin.height);
      this.direct = true;
      this.commit(null);
    } else {
      this.requestRender();
    }
    return true;
  }

  /** Drops the floating piece (for a lifted one: the area stays empty). */
  deleteFloating(): boolean {
    if (!this.floatingPiece) return false;
    this.floatingPiece = null;
    this.events.floating(false);
    this.requestRender();
    return true;
  }

  /** Moves or resizes the floating piece by (dx, dy). */
  nudgeFloating(dx: number, dy: number, resize: boolean): Box | null {
    const piece = this.floatingPiece;
    if (!piece) return null;
    piece.box = dragBox(piece.box, resize ? 'se' : 'move', dx, dy);
    this.requestRender();
    return { ...piece.box };
  }

  /** The floating piece as a PNG, for the clipboard. */
  floatingBlob(): Promise<Blob | null> {
    const piece = this.floatingPiece;
    if (!piece) return Promise.resolve(null);
    const out = canvas(
      Math.max(1, Math.round(piece.box.width)),
      Math.max(1, Math.round(piece.box.height)),
    );
    context(out).drawImage(piece.image, 0, 0, out.width, out.height);
    return new Promise((resolve) => out.toBlob(resolve, 'image/png'));
  }

  // ---------------------------------------------------------------- the whole painting

  private setSize(width: number, height: number): void {
    const keep = this.layerCtx.getImageData(
      0,
      0,
      Math.min(width, this.width),
      Math.min(height, this.height),
    );
    this.width = width;
    this.height = height;
    this.layer.width = width;
    this.layer.height = height;
    this.layerCtx = context(this.layer);
    this.layerCtx.putImageData(keep, 0, 0);
    if (this.view) {
      this.view.width = width;
      this.view.height = height;
    }
  }

  /** A new size for the painting; what is painted stays at the top left. One step to undo. */
  resize(width: number, height: number): void {
    if (this.floatingPiece) this.commitFloating();
    if (width === this.width && height === this.height) return;
    this.setSize(width, height);
    this.direct = true;
    this.cursor = this.cursor && {
      x: Math.min(this.cursor.x, width),
      y: Math.min(this.cursor.y, height),
    };
    this.commit(null);
  }

  /** Paints the whole painting over and takes its drawings away; one step to undo. */
  clear(): void {
    this.floatingPiece = null;
    this.drawingList = [];
    this.selected = null;
    this.events.floating(false);
    this.layerCtx.clearRect(0, 0, this.width, this.height);
    this.cleared = true;
    this.commit({ tool: 'erase' });
  }

  /** Opens a saved painting: its picture and its actions, as a new start of the history. */
  load(
    image: CanvasImageSource | null,
    actions: PaintAction[],
    width: number,
    height: number,
    drawings: Drawing[] = [],
  ): void {
    this.roomPicture = null;
    this.floatingPiece = null;
    this.drag = null;
    this.sketching = null;
    this.selected = null;
    this.drawingList = [...drawings];
    for (const drawing of drawings) void this.prepareDrawingImage(drawing).catch(() => undefined);
    this.setSize(width, height);
    this.layerCtx.clearRect(0, 0, width, height);
    if (image) this.layerCtx.drawImage(image, 0, 0, width, height);
    this.history = startSnapshots(this.snapshot(actions));
    // A new start: the listeners take it as it is (a room is told separately).
    if (this.listeners) this.synced = this.history.present;
    this.recording = [];
    this.direct = false;
    this.notify();
    this.requestRender();
  }

  /** The painting as a file: over its background, or transparent where it has none. */
  async toBlob(
    type: 'image/png' | 'image/webp' | 'image/jpeg' = 'image/png',
    withBackground = true,
  ): Promise<Blob | null> {
    await Promise.all(this.drawingList.map((drawing) => this.prepareDrawingImage(drawing)));
    const out = canvas(this.width, this.height);
    const ctx = context(out);
    if (withBackground) this.drawBackground(ctx, false);
    ctx.drawImage(this.layer, 0, 0);
    for (const drawing of this.drawingList) this.drawOneDrawing(ctx, drawing);
    if (this.floatingPiece) {
      const { image, box } = this.floatingPiece;
      ctx.drawImage(image, box.x, box.y, box.width, box.height);
    }
    return new Promise((resolve) => out.toBlob(resolve, type, 0.92));
  }

  /** The pixels of a band of the layer and its drawings, from `top`, `height` high, whole width. */
  bandPixels(top: number, height: number): ImageData {
    if (this.drawingList.length === 0) {
      return this.layerCtx.getImageData(0, top, this.width, Math.max(1, height));
    }
    const out = canvas(this.width, this.height);
    const ctx = context(out);
    ctx.drawImage(this.layer, 0, 0);
    for (const drawing of this.drawingList) this.drawOneDrawing(ctx, drawing);
    return ctx.getImageData(0, top, this.width, Math.max(1, height));
  }

  /** Painting over the site: no chequer under the layer, and the parts outside sections hatched. */
  setOverSite(overSite: boolean, blocked: readonly { top: number; height: number }[] = []): void {
    this.overSite = overSite;
    this.blocked = blocked;
    this.requestRender();
  }

  /** The layer alone as PNG (for keeping the painting), and whether anything is on it. */
  layerBlob(): Promise<Blob | null> {
    return new Promise((resolve) => this.layer.toBlob(resolve, 'image/png'));
  }

  /** The painting as pixels over its background (for its main colours). */
  pixels(): ImageData {
    const out = canvas(this.width, this.height);
    const ctx = context(out);
    this.drawBackground(ctx, false);
    ctx.drawImage(this.layer, 0, 0);
    for (const drawing of this.drawingList) this.drawOneDrawing(ctx, drawing);
    return ctx.getImageData(0, 0, this.width, this.height);
  }
}
