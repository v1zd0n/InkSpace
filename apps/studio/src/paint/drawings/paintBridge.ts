import type { Drawing } from '@ssb/paint';
import { create } from 'zustand';

import type { PaintEngine, PaintTool } from '../PaintEngine';
import type { GenerationProgress } from '../../editor/assistant/drawingParts';
import type { PaintCommand } from '../voice/paintCommands';
import { type StrokeData, strokeData } from './drawingSchema';

/**
 * What lets the assistant reach the painting: the paint mode's engine while it is open, the way to
 * open the paint mode from elsewhere in the editor, and the way to pick a tool (the drawing's
 * select tool once it is drawn). The engine lives in the paint mode's own state, so it signs in
 * here when it is made and out when it goes.
 */
interface PaintBridge {
  engine: PaintEngine | null;
  /** The drawings on the painting now (the chat's cards follow them). */
  drawings: readonly Drawing[];
  drawingInProgress: boolean;
  generationProgress: GenerationProgress | null;
  setGenerationProgress(progress: GenerationProgress | null): void;
  /** Picks a tool of the paint mode (null while the mode is closed). */
  chooseTool: ((tool: PaintTool) => void) | null;
  /** Opens the paint mode (the editor page sets it). */
  openPaint: (() => void) | null;
  /**
   * Runs a short paint command (said, or chosen on the hand's wheel) and gives the words that say
   * what changed; null while the paint mode is closed.
   */
  runPaintCommand: ((command: PaintCommand) => string) | null;
  setPaintCommands(run: ((command: PaintCommand) => string) | null): void;
  connect(engine: PaintEngine, chooseTool: (tool: PaintTool) => void): void;
  disconnect(engine: PaintEngine): void;
  setOpenPaint(openPaint: (() => void) | null): void;
  setDrawings(drawings: readonly Drawing[]): void;
  setDrawingInProgress(drawing: boolean): void;
}

export const usePaintBridge = create<PaintBridge>()((set, get) => ({
  engine: null,
  drawings: [],
  drawingInProgress: false,
  generationProgress: null,
  setGenerationProgress: (generationProgress) => set({ generationProgress }),
  chooseTool: null,
  openPaint: null,
  runPaintCommand: null,
  setPaintCommands: (runPaintCommand) => set({ runPaintCommand }),
  connect: (engine, chooseTool) => set({ engine, chooseTool, drawings: engine.drawings }),
  disconnect: (engine) => {
    if (get().engine === engine) set({ engine: null, chooseTool: null, drawingInProgress: false });
  },
  setOpenPaint: (openPaint) => set({ openPaint }),
  setDrawings: (drawings) => set({ drawings }),
  setDrawingInProgress: (drawingInProgress) => set({ drawingInProgress }),
}));

/** The next frame (the page has laid itself out by then); at once where there are no frames. */
const nextFrame = () =>
  new Promise<void>((resolve) =>
    typeof requestAnimationFrame === 'undefined'
      ? resolve()
      : requestAnimationFrame(() => resolve()),
  );

/**
 * The engine now, or once the paint mode has opened and its painting is ready (opening it if it
 * is closed), a frame later so the painting has its place on the screen.
 */
export async function whenPaintReady(): Promise<PaintEngine> {
  const { engine, openPaint } = usePaintBridge.getState();
  if (engine) return engine;
  openPaint?.();
  const ready = await new Promise<PaintEngine>((resolve) => {
    const stop = usePaintBridge.subscribe((state) => {
      if (!state.engine) return;
      stop();
      resolve(state.engine);
    });
  });
  await nextFrame();
  await nextFrame();
  return ready;
}

/** What the assistant is told about the painting: its size and the drawings on it. */
export interface CanvasContext {
  width: number;
  height: number;
  drawings: {
    id: string;
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    rotation?: number;
    style?: Drawing['style'];
    /** The strokes of the selected and the newest drawings, so the assistant can change them. */
    strokes?: StrokeData[];
    image?: Drawing['image'];
  }[];
  selected: string | null;
  image?: string;
}

/** A small view of the actual painting, including hand-painted pixels, for a vision model. */
export async function canvasSnapshot(): Promise<string | undefined> {
  const engine = usePaintBridge.getState().engine;
  if (!engine || typeof createImageBitmap === 'undefined') return undefined;
  try {
    const blob = await engine.toBlob('image/webp');
    if (!blob) return undefined;
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const image = canvas.toDataURL('image/jpeg', 0.75);
    return image.length <= 600_000 ? image : undefined;
  } catch {
    return undefined;
  }
}

/** How many of the newest drawings go with their strokes (besides the selected one). */
const redrawable = 3;

export function canvasContext(): CanvasContext | null {
  const engine = usePaintBridge.getState().engine;
  if (!engine) return null;
  return {
    width: engine.width,
    height: engine.height,
    drawings: engine.drawings.map(
      ({ id, name, box, strokes, style, rotation, image }, index, all) => ({
        id,
        name,
        x: Math.round(box.x),
        y: Math.round(box.y),
        width: Math.round(box.width),
        height: Math.round(box.height),
        rotation,
        style,
        ...(image && id === (engine.selectedDrawing?.id ?? all.at(-1)?.id)
          ? { image: { ...image, sourceDataUrl: undefined } }
          : {}),
        ...(index >= all.length - redrawable || id === engine.selectedDrawing?.id
          ? { strokes: strokes.map(strokeData) }
          : {}),
      }),
    ),
    selected: engine.selectedDrawing?.id ?? null,
  };
}
