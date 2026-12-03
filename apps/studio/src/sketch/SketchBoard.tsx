import {
  eraseAt,
  moveShape,
  type PlacedShape,
  type PointerKind,
  resizeShape,
  type Sketch,
  type SketchSummary,
  type Stroke,
  type StrokePoint,
  viewScale,
} from '@ssb/sketch';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { useElementSize } from '../editor/preview/previewScale';
import { RoomCaptions } from '../rooms/RoomCaptions';
import { drawSketch, toSketchPoint } from './drawSketch';
import { moveStroke, strokeAt } from './sketchMove';
import { shapeLabel } from './sketchTexts';

export const sketchTools = ['pen', 'gesture', 'eraser', 'select', 'hand'] as const;
export type SketchTool = (typeof sketchTools)[number];

/** Arrow keys move a shape this far (sketch units); with Alt, one unit for fine work. */
export const keyStep = 10;

/** How the arrow keys change a shape: plain arrows move it, Shift + arrows resize it. */
export function shapeKeyChange(
  key: string,
  { shiftKey, altKey }: { shiftKey: boolean; altKey: boolean },
): { dx: number; dy: number; resize: boolean } | null {
  const step = altKey ? 1 : keyStep;
  const directions: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  const direction = directions[key];
  if (!direction) return null;
  return { dx: direction[0], dy: direction[1], resize: shiftKey };
}

export function pointerKind(type: string): PointerKind {
  return type === 'pen' || type === 'touch' ? type : 'mouse';
}

/** A point of a pointer event: sheet position, time since 1970, pressure (0.5 without a pen). */
export function samplePoint(
  event: Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerType' | 'pressure' | 'timeStamp'>,
  content: { left: number; top: number },
  scale: number,
): StrokePoint {
  const { x, y } = toSketchPoint(event.clientX, event.clientY, content, scale);
  const pressure = event.pointerType === 'pen' ? Math.min(Math.max(event.pressure, 0), 1) : 0.5;
  return [x, y, Math.round(performance.timeOrigin + event.timeStamp), pressure];
}

export function newSketchId(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Screen pixels around the eraser that still erase. */
const eraserRadius = 14;

interface SketchBoardProps {
  sketch: Sketch;
  summary: SketchSummary;
  tool: SketchTool;
  tremor: boolean;
  zoom: number;
  /** Debug view of the stroke groups (A11), or none. */
  strokeColours?: ReadonlyMap<string, string> | undefined;
  descriptionId: string;
  keysHelpId: string;
  onChange(next: Sketch, group?: string): void;
  onShapeKey(shape: PlacedShape, event: ReactKeyboardEvent<HTMLButtonElement>): void;
  shapeRef(id: string, element: HTMLButtonElement | null): void;
  /** What lies under the drawing at the scale it is shown at (the site itself), or a blank sheet. */
  backdrop?: ((scale: number) => ReactNode) | undefined;
  /** What lies over the drawing, at its scale (what the drawing is read as). */
  overlay?: ((scale: number) => ReactNode) | undefined;
  /** A stroke of the gesture tool, finished (it does not stay on the sheet). */
  onGesture?: ((stroke: Stroke) => void) | undefined;
  /** Takes keyboard users from the board to the ready-made shapes. */
  onKeyboardWay?: (() => void) | undefined;
  /** What comes after the sheet, at its end ("+" for more room below). */
  after?: ReactNode;
  /**
   * What is drawn right now, for the others of a room: the pen's stroke so far and where the
   * pointer is (null, null and `done`: the stroke ended or the pointer left the sheet).
   */
  onLive?:
    | ((stroke: Stroke | null, cursor: { x: number; y: number } | null, done?: boolean) => void)
    | undefined;
}

/**
 * The sheet: a scrolling board with the drawing on a canvas that covers only the visible part,
 * and every palette shape as a real button over it, so shapes can be reached with Tab and moved
 * with the arrow keys. Pen, eraser and hand work with mouse, touch and pen through Pointer
 * Events; the select tool drags shapes (and resizes them by their corner).
 */
export function SketchBoard({
  sketch,
  summary,
  tool,
  tremor,
  zoom,
  strokeColours,
  descriptionId,
  keysHelpId,
  onChange,
  onShapeKey,
  shapeRef,
  backdrop,
  overlay,
  onGesture,
  onKeyboardWay,
  after,
  onLive,
}: SketchBoardProps) {
  const { t } = useTranslation();
  const boardRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const visible = useElementSize(boardRef);
  const scale = viewScale(visible.width, sketch.width, zoom);
  const current = useRef<Stroke | null>(null);
  const gesture = useRef<{
    kind: 'pan' | 'move' | 'resize' | 'erase' | 'line';
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    shape?: PlacedShape;
    /** The line the move tool took hold of, as it was then. */
    stroke?: Stroke;
    group: string;
  } | null>(null);
  const frame = useRef(0);
  const [scroll, setScroll] = useState({ left: 0, top: 0 });

  // Latest values for the drawing callback, which runs outside React's render.
  const latest = useRef({ sketch, tremor, scale, visible, strokeColours });
  useLayoutEffect(() => {
    latest.current = { sketch, tremor, scale, visible, strokeColours };
  });

  const draw = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const board = boardRef.current;
      const sheet = sheetRef.current;
      const context = canvas?.getContext('2d');
      if (!canvas || !board || !sheet || !context) return;
      const {
        sketch: drawn,
        tremor: steady,
        scale: shown,
        visible: size,
        strokeColours: colours,
      } = latest.current;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(size.width * pixelRatio);
      const height = Math.round(size.height * pixelRatio);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      drawSketch(
        context,
        drawn,
        current.current,
        {
          scale: shown,
          // The sheet is centred when it is narrower than the board.
          scrollLeft: board.scrollLeft - sheet.offsetLeft,
          scrollTop: board.scrollTop - sheet.offsetTop,
          pixelRatio,
          tremor: steady,
          ...(colours && { strokeColours: colours }),
        },
        size,
      );
    });
  }, []);

  useEffect(() => {
    draw();
  }, [draw, sketch, tremor, scale, visible, scroll, strokeColours]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Zooming keeps the middle of the view in place (not the first measuring of the board).
  const previousZoom = useRef({ zoom, scale });
  useLayoutEffect(() => {
    const board = boardRef.current;
    const before = previousZoom.current;
    previousZoom.current = { zoom, scale };
    if (!board || before.zoom === zoom || before.scale <= 0) return;
    const ratio = scale / before.scale;
    const middleX = board.scrollLeft + board.clientWidth / 2;
    const middleY = board.scrollTop + board.clientHeight / 2;
    board.scrollLeft = middleX * ratio - board.clientWidth / 2;
    board.scrollTop = middleY * ratio - board.clientHeight / 2;
  }, [zoom, scale]);

  const content = () => sheetRef.current!.getBoundingClientRect();

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const board = boardRef.current;
    if (!board || event.target !== event.currentTarget) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const group = newSketchId('g');
    if (tool === 'hand') {
      gesture.current = {
        kind: 'pan',
        startX: event.clientX,
        startY: event.clientY,
        scrollLeft: board.scrollLeft,
        scrollTop: board.scrollTop,
        group,
      };
    } else if (tool === 'eraser') {
      gesture.current = { kind: 'erase', startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0, group };
      const point = toSketchPoint(event.clientX, event.clientY, content(), scale);
      onChange(eraseAt(sketch, point, eraserRadius / scale), group);
    } else if (tool === 'select') {
      // The move tool takes hold of a line drawn by hand (the shapes are buttons of their own).
      const point = toSketchPoint(event.clientX, event.clientY, content(), scale);
      const stroke = strokeAt(sketch, point, eraserRadius / scale);
      if (stroke) {
        gesture.current = {
          kind: 'line',
          startX: event.clientX,
          startY: event.clientY,
          scrollLeft: 0,
          scrollTop: 0,
          stroke,
          group,
        };
      }
    } else if (tool === 'pen' || tool === 'gesture') {
      const first = samplePoint(event.nativeEvent, content(), scale);
      current.current = {
        id: newSketchId('s'),
        pointer: pointerKind(event.pointerType),
        points: [first],
      };
      if (tool === 'pen') onLive?.(current.current, { x: first[0], y: first[1] });
      draw();
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const board = boardRef.current;
    if (!board) return;
    if (current.current) {
      const rect = content();
      // Coalesced events carry every point the pointer passed, not only one per frame.
      const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const sample of events.length ? events : [event.nativeEvent]) {
        current.current.points.push(samplePoint(sample, rect, scale));
      }
      const last = current.current.points.at(-1);
      if (tool === 'pen' && last) onLive?.(current.current, { x: last[0], y: last[1] });
      draw();
      return;
    }
    const active = gesture.current;
    if (!active && onLive)
      onLive(null, toSketchPoint(event.clientX, event.clientY, content(), scale));
    if (active?.kind === 'pan') {
      board.scrollLeft = active.scrollLeft - (event.clientX - active.startX);
      board.scrollTop = active.scrollTop - (event.clientY - active.startY);
    } else if (active?.kind === 'line' && active.stroke) {
      const dx = (event.clientX - active.startX) / scale;
      const dy = (event.clientY - active.startY) / scale;
      onChange(moveStroke(latest.current.sketch, active.stroke, dx, dy), active.group);
    } else if (active?.kind === 'erase') {
      const point = toSketchPoint(event.clientX, event.clientY, content(), scale);
      const next = eraseAt(latest.current.sketch, point, eraserRadius / scale);
      if (next !== latest.current.sketch) onChange(next, active.group);
    }
  };

  const finish = () => {
    const stroke = current.current;
    current.current = null;
    gesture.current = null;
    if (stroke && tool === 'gesture') onGesture?.(stroke);
    else if (stroke)
      onChange({ ...latest.current.sketch, strokes: [...latest.current.sketch.strokes, stroke] });
    if (stroke && tool === 'pen') onLive?.(null, null, true);
    draw();
  };

  // Select tool: drag a shape, or its corner to resize it.
  const onShapePointerDown = (event: ReactPointerEvent<HTMLButtonElement>, shape: PlacedShape) => {
    if (tool !== 'select' || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const corner = (event.target as HTMLElement).dataset.handle === 'resize';
    gesture.current = {
      kind: corner ? 'resize' : 'move',
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: 0,
      scrollTop: 0,
      shape,
      group: newSketchId('g'),
    };
  };

  const onShapePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const active = gesture.current;
    if (!active?.shape || (active.kind !== 'move' && active.kind !== 'resize')) return;
    const dx = (event.clientX - active.startX) / scale;
    const dy = (event.clientY - active.startY) / scale;
    const now = latest.current.sketch;
    const moved =
      active.kind === 'move'
        ? moveShape(active.shape, dx, dy, now)
        : resizeShape(active.shape, dx, dy, now);
    onChange(
      { ...now, shapes: now.shapes.map((item) => (item.id === moved.id ? moved : item)) },
      active.group,
    );
  };

  const regions = new Map(summary.shapes.map((shape) => [shape.id, shape]));
  const ordered = summary.shapes
    .map((item) => sketch.shapes.find((shape) => shape.id === item.id))
    .filter((shape): shape is PlacedShape => Boolean(shape));

  return (
    <div className="sketch-stage">
      <div
        ref={boardRef}
        role="group"
        aria-label={t('sketch.canvasLabel')}
        aria-describedby={descriptionId}
        className="sketch-board"
        data-tool={tool}
        onScroll={(event) =>
          setScroll({ left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop })
        }
      >
        {/* The board scrolls: its first stop for the keyboard says how to draw without a pointer. */}
        {onKeyboardWay && (
          <button type="button" className="sketch-board__keys" onClick={onKeyboardWay}>
            {t('sketch.keyboardWay')}
          </button>
        )}
        {/* Drawing with a pointer; the shapes and the palette are the keyboard way. */}
        <div
          ref={sheetRef}
          className={
            backdrop ? 'sketch-board__sheet sketch-board__sheet--site' : 'sketch-board__sheet'
          }
          style={{
            width: `${sketch.width * scale}px`,
            height: `${sketch.height * scale}px`,
            backgroundSize: `${40 * scale}px ${40 * scale}px`,
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
          onPointerLeave={() => onLive?.(null, null, true)}
        >
          {backdrop?.(scale)}
          {overlay?.(scale)}
          {ordered.map((shape) => {
            const region = regions.get(shape.id);
            return (
              <button
                key={shape.id}
                ref={(element) => shapeRef(shape.id, element)}
                type="button"
                className="sketch-shape"
                style={{
                  left: `${shape.x * scale}px`,
                  top: `${shape.y * scale}px`,
                  width: `${shape.width * scale}px`,
                  height: `${shape.height * scale}px`,
                }}
                aria-label={region ? shapeLabel(t, region) : undefined}
                aria-describedby={keysHelpId}
                onKeyDown={(event) => onShapeKey(shape, event)}
                onPointerDown={(event) => onShapePointerDown(event, shape)}
                onPointerMove={onShapePointerMove}
                onPointerUp={finish}
                onPointerCancel={finish}
              >
                <span className="sketch-shape__handle" data-handle="resize" aria-hidden="true" />
              </button>
            );
          })}
        </div>
        {after}
      </div>
      {/*
       * The drawing itself, over the visible part of the board (so it stays small at any zoom);
       * its text description is the summary under the board.
       */}
      <canvas
        ref={canvasRef}
        className="sketch-stage__canvas"
        aria-hidden="true"
        style={{ width: `${visible.width}px`, height: `${visible.height}px` }}
      />
      <RoomCaptions />
    </div>
  );
}
