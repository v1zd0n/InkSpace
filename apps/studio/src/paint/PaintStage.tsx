import { boxBetween, fitScale, moveCursor, type Point, regionOf } from '@ssb/paint';
import { Check, Copy, Plus, Scissors, Trash2, X } from 'lucide-react';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { useElementSize } from '../editor/preview/previewScale';
import { RoomCaptions } from '../rooms/RoomCaptions';
import type { PaintEngine } from './PaintEngine';

export type FloatingAction = 'place' | 'cancel' | 'copy' | 'cut' | 'delete';

/** The point of the painting under a pointer event on the canvas. */
export function paintingPoint(
  event: { clientX: number; clientY: number },
  rect: { left: number; top: number; width: number; height: number },
  size: { width: number; height: number },
): Point {
  return {
    x: ((event.clientX - rect.left) / rect.width) * size.width,
    y: ((event.clientY - rect.top) / rect.height) * size.height,
  };
}

/** Tools where the keyboard marks a start and an end with two presses of Enter. */
const twoPresses = new Set(['line', 'shape', 'select']);

interface PaintStageProps {
  engine: PaintEngine;
  width: number;
  height: number;
  zoom: number;
  floating: boolean;
  descriptionId: string;
  keysId: string;
  onFloatingAction(action: FloatingAction): void;
  /** Something to tell screen reader users (positions, starts and ends with the keyboard). */
  onAnnounce(message: string): void;
  /** `width`: the painting fills the width and scrolls down (a whole page of the site). */
  fit?: 'whole' | 'width';
  /** What lies under the painting, at the scale it is shown at (the site itself). */
  backdrop?: (scale: number) => ReactNode;
  /** What lies over it and is only seen (the pointers of the others of a room). */
  overlay?: (scale: number) => ReactNode;
  /** Where a point is, in words, when the painting knows better than its nine regions. */
  placeOf?: (point: Point) => string | null;
  /** The painting is not ready to be painted on yet. */
  busy?: boolean;
  readOnly?: boolean;
  /** Makes the painting taller ("+" at its end); none where it cannot grow (over the site). */
  onExtend?: (() => void) | undefined;
  /** Label for extending the site with a section instead of a standalone picture. */
  extendLabel?: string | undefined;
  /** A save or page update is in progress. */
  extendBusy?: boolean | undefined;
  /** The painting is as tall as it may be. */
  extendLimit?: boolean;
}

/** How much the painting is shown at: whole in the view, or as wide as the view. */
export function stageScale(
  available: { width: number; height: number },
  painting: { width: number; height: number },
  margin: number,
  fit: 'whole' | 'width',
): number {
  if (fit === 'whole') return fitScale(available, painting, margin);
  if (available.width <= 0) return 1;
  return Math.max(0.05, Math.min(1, (available.width - margin * 2) / painting.width));
}

/**
 * The painting on the desk. Mouse, touch and pen paint through Pointer Events (every coalesced
 * point, with the pen's pressure). The keyboard paints too: the arrow keys move a cursor (Shift a
 * big step, Alt one pixel), Space lifts and lowers the pen of the brush and the eraser, Enter
 * acts where the cursor is – once for the bucket, the burst, the text and the eyedropper, twice
 * (start, end) for lines, shapes and selections.
 */
export function PaintStage({
  engine,
  width,
  height,
  zoom,
  floating,
  descriptionId,
  keysId,
  onFloatingAction,
  onAnnounce,
  fit = 'whole',
  backdrop,
  overlay,
  placeOf,
  busy = false,
  readOnly = false,
  onExtend,
  extendLabel,
  extendBusy = false,
  extendLimit = false,
}: PaintStageProps) {
  const { t } = useTranslation();
  const areaRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const available = useElementSize(areaRef);
  // Less room around the painting on a phone, where every pixel counts.
  const margin = available.width < 600 ? 12 : 40;
  const scale = stageScale(available, { width, height }, margin, fit) * zoom;
  const pointerId = useRef<number | null>(null);
  // Where the keyboard's cursor is (the engine draws it; the button sits on it).
  const [cursorAt, setCursorAt] = useState<Point>({ x: width / 2, y: height / 2 });
  const cursorX = Math.min(cursorAt.x, width);
  const cursorY = Math.min(cursorAt.y, height);
  const showCursor = (point: Point) => {
    setCursorAt(point);
    engine.setCursor(point);
  };

  useEffect(() => {
    engine.attach(canvasRef.current);
    return () => engine.attach(null);
  }, [engine]);

  useEffect(() => {
    engine.setDisplayScale(scale);
  }, [engine, scale]);

  const where = (point: Point) => {
    const { row, column } = regionOf(point, { width, height });
    return t('paint.keys.position', {
      x: Math.round(point.x),
      y: Math.round(point.y),
      where: placeOf?.(point) ?? t(`paint.region.${row}-${column}`),
    });
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointerId.current !== null || event.button > 0) return;
    pointerId.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    engine.setCursor(null);
    const pressure = event.pointerType === 'pen' ? event.pressure : 0.5;
    engine.press(
      paintingPoint(event, event.currentTarget.getBoundingClientRect(), { width, height }),
      pressure,
    );
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.pointerId !== pointerId.current) {
      // Not pressed: the voice tool still follows the pointer.
      if (pointerId.current === null && event.pointerType === 'mouse') {
        engine.hover(
          paintingPoint(event, event.currentTarget.getBoundingClientRect(), { width, height }),
        );
      }
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const each of events.length ? events : [event.nativeEvent]) {
      const pressure = each.pointerType === 'pen' ? each.pressure : 0.5;
      engine.move(paintingPoint(each, rect, { width, height }), pressure);
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.pointerId !== pointerId.current) return;
    pointerId.current = null;
    engine.release(
      paintingPoint(event, event.currentTarget.getBoundingClientRect(), { width, height }),
    );
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const { tool } = engine.options;
    const cursor = engine.cursor ?? { x: cursorX, y: cursorY };
    if (engine.hasFloating) {
      const step = event.altKey ? 1 : 10;
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const move = moves[event.key];
      if (move) {
        event.preventDefault();
        const box = engine.nudgeFloating(move[0], move[1], event.shiftKey);
        if (box) {
          onAnnounce(
            t('paint.keys.piece', {
              x: Math.round(box.x),
              y: Math.round(box.y),
              width: Math.round(box.width),
              height: Math.round(box.height),
            }),
          );
        }
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        onFloatingAction('place');
      } else if (event.key === 'Escape') {
        event.preventDefault();
        onFloatingAction('cancel');
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        onFloatingAction('delete');
      }
      return;
    }

    const next = moveCursor(cursor, event.key, event, { width, height });
    if (next) {
      event.preventDefault();
      if (engine.penDown) engine.move(next);
      showCursor(next);
      onAnnounce(where(next));
      return;
    }
    if (event.key === ' ' && (tool === 'brush' || tool === 'eraser' || tool === 'particles')) {
      event.preventDefault();
      if (engine.raisePen(cursor)) {
        onAnnounce(t('paint.keys.penUp'));
      } else {
        engine.lowerPen(cursor);
        onAnnounce(t('paint.keys.penDown'));
      }
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      showCursor(cursor);
      if (twoPresses.has(tool)) {
        const start = engine.anchor;
        if (!start) {
          engine.setAnchor(cursor);
          onAnnounce(t('paint.keys.start', { where: where(cursor) }));
        } else {
          engine.setAnchor(null);
          const done =
            tool === 'select'
              ? engine.lift(boxBetween(start, cursor))
              : engine.drawTwoPoint(start, cursor);
          const doneKey =
            tool === 'select'
              ? 'paint.keys.done.select'
              : tool === 'shape'
                ? 'paint.keys.done.shape'
                : 'paint.keys.done.line';
          onAnnounce(t(done ? doneKey : 'paint.keys.tooSmall'));
        }
      } else if (!['brush', 'eraser', 'particles', 'hand', 'voice'].includes(tool)) {
        engine.press(cursor);
        engine.release(cursor);
      }
      return;
    }
    if (event.key === 'Escape' && (engine.anchor || engine.penDown)) {
      event.preventDefault();
      engine.raisePen(cursor);
      engine.setAnchor(null);
      onAnnounce(t('paint.keys.cancelled'));
    }
  };

  return (
    <div className="paint-viewport">
      <div className={`paint-stage paint-stage--${fit}`} ref={areaRef}>
        {floating && !readOnly && (
          <div role="toolbar" aria-label={t('paint.piece.label')} className="paint-piece">
            <p className="paint-piece__help">{t('paint.piece.help')}</p>
            <button
              type="button"
              className="button button--small button--primary"
              onClick={() => onFloatingAction('place')}
            >
              <Check className="icon" aria-hidden="true" />
              {t('paint.piece.place')}
            </button>
            <button
              type="button"
              className="button button--small"
              onClick={() => onFloatingAction('copy')}
            >
              <Copy className="icon" aria-hidden="true" />
              {t('paint.piece.copy')}
            </button>
            <button
              type="button"
              className="button button--small"
              onClick={() => onFloatingAction('cut')}
            >
              <Scissors className="icon" aria-hidden="true" />
              {t('paint.piece.cut')}
            </button>
            <button
              type="button"
              className="button button--small"
              onClick={() => onFloatingAction('delete')}
            >
              <Trash2 className="icon" aria-hidden="true" />
              {t('paint.piece.delete')}
            </button>
            <button
              type="button"
              className="button button--small button--ghost"
              onClick={() => onFloatingAction('cancel')}
            >
              <X className="icon" aria-hidden="true" />
              {t('paint.piece.cancel')}
            </button>
          </div>
        )}
        <div
          className="paint-stage__surface"
          inert={busy || readOnly}
          aria-busy={busy || undefined}
        >
          {backdrop?.(scale)}
          <canvas
            ref={canvasRef}
            className="paint-stage__canvas"
            data-tool={engine.options.tool}
            style={{ width: `${width * scale}px`, height: `${height * scale}px` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              pointerId.current = null;
              engine.cancelGesture();
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse' && pointerId.current === null) engine.hover(null);
            }}
          />
          {overlay?.(scale)}
          {/* The keyboard's way onto the painting: a real control sitting on the cursor. */}
          <button
            type="button"
            className="paint-cursor"
            style={{ left: `${cursorX * scale}px`, top: `${cursorY * scale}px` }}
            aria-describedby={`${descriptionId} ${keysId}`}
            onKeyDown={onKeyDown}
            onFocus={() => showCursor({ x: cursorX, y: cursorY })}
            onBlur={() => {
              engine.raisePen(engine.cursor ?? undefined);
              engine.setAnchor(null);
              engine.setCursor(null);
            }}
          >
            <span className="visually-hidden">{t('paint.cursor')}</span>
          </button>
        </div>
        {onExtend && (
          <div className="extend-below" style={{ width: `${width * scale}px` }}>
            <button
              type="button"
              className="extend-below__button"
              disabled={extendLimit || extendBusy || busy}
              onClick={onExtend}
            >
              <Plus className="icon" aria-hidden="true" />
              <span>
                {extendLimit ? t('paint.extend.limit') : (extendLabel ?? t('paint.extend.button'))}
              </span>
            </button>
          </div>
        )}
      </div>
      <RoomCaptions />
    </div>
  );
}
