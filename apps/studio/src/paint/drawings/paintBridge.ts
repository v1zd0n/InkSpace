import type { Drawing } from '@ssb/paint';
import { create } from 'zustand';

import type { PaintEngine, PaintTool } from '../PaintEngine';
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
  /** Picks a tool of the paint mode (null while the mode is closed). */
  chooseTool: ((tool: PaintTool) => void) | null;
  /** Opens the paint mode (the editor page sets it). */
  openPaint: (() => void) | null;
  connect(engine: PaintEngine, chooseTool: (tool: PaintTool) => void): void;
  disconnect(engine: PaintEngine): void;
  setOpenPaint(openPaint: (() => void) | null): void;
  setDrawings(drawings: readonly Drawing[]): void;
}

export const usePaintBridge = create<PaintBridge>()((set, get) => ({
  engine: null,
  drawings: [],
  chooseTool: null,
  openPaint: null,
  connect: (engine, chooseTool) => set({ engine, chooseTool, drawings: engine.drawings }),
  disconnect: (engine) => {
    if (get().engine === engine) set({ engine: null, chooseTool: null });
  },
  setOpenPaint: (openPaint) => set({ openPaint }),
  setDrawings: (drawings) => set({ drawings }),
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
    /** The strokes of the selected and the newest drawings, so the assistant can change them. */
    strokes?: StrokeData[];
  }[];
  selected: string | null;
}

/** How many of the newest drawings go with their strokes (besides the selected one). */
const redrawable = 3;

export function canvasContext(): CanvasContext | null {
  const engine = usePaintBridge.getState().engine;
  if (!engine) return null;
  return {
    width: engine.width,
    height: engine.height,
    drawings: engine.drawings.map(({ id, name, box, strokes }, index, all) => ({
      id,
      name,
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: Math.round(box.width),
      height: Math.round(box.height),
      ...(index >= all.length - redrawable || id === engine.selectedDrawing?.id
        ? { strokes: strokes.map(strokeData) }
        : {}),
    })),
    selected: engine.selectedDrawing?.id ?? null,
  };
}
