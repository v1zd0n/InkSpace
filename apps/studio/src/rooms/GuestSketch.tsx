import { announce } from '@ssb/a11y';
import {
  commit,
  emptySketch,
  moveShape,
  type PlacedShape,
  placeShape,
  redo,
  replaceShape,
  resizeShape,
  type ShapeKind,
  type Sketch,
  type SketchHistory,
  sketchSummary,
  startHistory,
  undo,
} from '@ssb/sketch';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '../components/ConfirmDialog';
import { historyShortcut } from '../editor/useHistory';
import { SiteBackdrop, type SiteLayout } from '../paint/site/SiteBackdrop';
import { focusAfterRemove } from '../sketch/SketchWorkspace';
import { ShapePalette } from '../sketch/ShapePalette';
import { newSketchId, shapeKeyChange, SketchBoard, type SketchTool } from '../sketch/SketchBoard';
import { describeSketch, shapeName, shapePlacement } from '../sketch/sketchTexts';
import { SketchToolbar } from '../sketch/SketchToolbar';
import { LiveSketchers } from './LiveSketchers';
import { roomCopy } from './roomCopy';
import { useRoom } from './roomSession';
import {
  mergeSketch,
  minePart,
  noPart,
  sameDrawing,
  useRoomSketch,
  whoDrew,
  withoutIds,
} from './sketchSync';

/** A guest draws, takes away and moves; gestures change the owner's page, so they are not here. */
const guestTools: readonly SketchTool[] = ['pen', 'eraser', 'select', 'hand'];
/** Room under the end of the page, to draw what comes after it. */
const roomBelow = 480;

/**
 * The sketch in a friend's room: the same sheet as in the editor, over the owner's page as it is
 * now, with the guest's own strokes and shapes (and their own undo) and everyone else's. Only the
 * owner turns it into blocks.
 */
export function GuestSketch() {
  const { t } = useTranslation();
  const room = useRoom((state) => state.room);
  const me = useRoom((state) => state.me);
  const [history, setHistory] = useState<SketchHistory>(() => startHistory(emptySketch()));
  const [tool, setTool] = useState<SketchTool>('pen');
  const [zoom, setZoom] = useState(1);
  const [tremor, setTremor] = useState(false);
  const [layout, setLayout] = useState<SiteLayout | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const notYoursGroup = useRef<string | null>(null);
  const shapeElements = useRef(new Map<string, HTMLButtonElement>());
  const paletteRef = useRef<HTMLDivElement>(null);
  const focusNext = useRef<string | 'palette' | null>(null);
  const descriptionId = useId();
  const keysHelpId = useId();
  const headingId = useId();
  const present = history.present;

  const together = useRoomSketch({
    present,
    mine: 'room',
    adopt: (part) =>
      setHistory((current) =>
        startHistory({ ...current.present, strokes: [...part.strokes], shapes: [...part.shapes] }),
      ),
    taken: (ids) =>
      setHistory((current) => ({ ...current, present: withoutIds(current.present, ids) })),
  });
  const others = together?.others ?? noPart;
  const shown = useMemo(() => mergeSketch(present, others), [present, others]);
  const copy = useMemo(() => (room ? roomCopy(room) : null), [room]);
  const sheet = useMemo(
    () => ({
      ...shown,
      height: Math.max(shown.height, Math.ceil((layout?.height ?? 0) + roomBelow)),
    }),
    [shown, layout],
  );
  const summary = useMemo(() => sketchSummary(shown), [shown]);
  const blockIds = useMemo(() => copy?.page.root.children.map((block) => block.id) ?? [], [copy]);
  const nameOf = (id: string) =>
    room?.members.find((member) => member.id === id)?.displayName ?? t('rooms.someone');

  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    if (target === 'palette') paletteRef.current?.querySelector('button')?.focus();
    else shapeElements.current.get(target)?.focus();
  }, [present]);

  const change = useCallback((next: Sketch, group?: string) => {
    setHistory((current) => commit(current, next, group));
  }, []);

  const step = useCallback(
    (direction: 'undo' | 'redo') => {
      const possible = direction === 'undo' ? history.past.length : history.future.length;
      if (!possible) {
        announce(t(direction === 'undo' ? 'sketch.nothingToUndo' : 'sketch.nothingToRedo'));
        return;
      }
      setHistory(direction === 'undo' ? undo(history) : redo(history));
      announce(t(direction === 'undo' ? 'sketch.undone' : 'sketch.redone'));
    },
    [history, t],
  );

  // Ctrl+Z undoes my drawing.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
      const action = historyShortcut(event);
      if (!action) return;
      event.preventDefault();
      step(action);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step]);

  const mineEmpty = present.strokes.length === 0 && present.shapes.length === 0;

  const addShape = (kind: ShapeKind) => {
    const shape = placeShape(sheet, kind, newSketchId('p'));
    focusNext.current = shape.id;
    change({ ...present, shapes: [...present.shapes, shape] });
    announce(t('sketch.added', { name: shapeName(t, kind) }));
  };

  const onShapeKey = (shape: PlacedShape, event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const keyChange = shapeKeyChange(event.key, event);
    const removing = event.key === 'Delete' || event.key === 'Backspace';
    const author = together?.ownerOf(shape.id);
    if (author) {
      if (keyChange || removing) {
        event.preventDefault();
        announce(t('rooms.sketch.notYours', { name: nameOf(author) }));
      }
      return;
    }
    if (keyChange) {
      event.preventDefault();
      const next = keyChange.resize
        ? resizeShape(shape, keyChange.dx, keyChange.dy, sheet)
        : moveShape(shape, keyChange.dx, keyChange.dy, sheet);
      change(replaceShape(present, next), `key-${shape.id}`);
      announce(shapePlacement(t, next));
    } else if (removing) {
      event.preventDefault();
      const order = summary.shapes.map((item) => item.id);
      focusNext.current = focusAfterRemove(order, shape.id) ?? 'palette';
      change({ ...present, shapes: present.shapes.filter((item) => item.id !== shape.id) });
      announce(t('sketch.removed', { name: shapeName(t, shape.kind) }));
    }
  };

  const byPeople = together ? whoDrew(t, together.counts, me, nameOf) : '';

  return (
    <section className="guest-sketch" aria-labelledby={headingId}>
      <h2 id={headingId}>{t('rooms.page.sketch')}</h2>
      <div className="guest-sketch__body">
        <div className="dock-tools guest-sketch__tools">
          <SketchToolbar
            tools={guestTools}
            tool={tool}
            onTool={setTool}
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            onUndo={() => step('undo')}
            onRedo={() => step('redo')}
            zoom={zoom}
            onZoom={setZoom}
            tremor={tremor}
            onTremor={setTremor}
            canClear={!mineEmpty}
            onClear={() => setConfirmClear(true)}
          />
          <div ref={paletteRef}>
            <ShapePalette onAdd={addShape} keysHelpId={keysHelpId} />
          </div>
        </div>
        <div className="sketch-desk guest-sketch__desk">
          {!copy && <p className="together-note">{t('rooms.page.noPage')}</p>}
          <SketchBoard
            sketch={sheet}
            summary={summary}
            tool={tool}
            tremor={tremor}
            zoom={zoom}
            descriptionId={descriptionId}
            keysHelpId={keysHelpId}
            onChange={(next, group) => {
              if (next === sheet) return;
              const mine = together ? minePart(next, together.othersIds) : next;
              if (together && sameDrawing(mine, present)) {
                if (group !== notYoursGroup.current) {
                  notYoursGroup.current = group ?? null;
                  announce(t('rooms.sketch.notYoursErase'));
                }
                return;
              }
              change({ ...mine, height: present.height }, group);
            }}
            onShapeKey={onShapeKey}
            shapeRef={(id, element) => {
              if (element) shapeElements.current.set(id, element);
              else shapeElements.current.delete(id);
            }}
            onKeyboardWay={() => paletteRef.current?.querySelector('button')?.focus()}
            onLive={together?.drawing}
            overlay={(scale) =>
              together && (
                <LiveSketchers
                  sketchers={together.sketchers}
                  scale={scale}
                  width={sheet.width}
                  height={sheet.height}
                />
              )
            }
            backdrop={
              copy
                ? (scale) => (
                    <SiteBackdrop
                      page={copy.page}
                      site={copy.site}
                      scale={scale}
                      blockIds={blockIds}
                      drawings
                      onLayout={setLayout}
                    />
                  )
                : undefined
            }
          />
          <div className="sketch-status">
            <p id={descriptionId} className="sketch-summary">
              {describeSketch(t, summary)}
              {byPeople && ` ${byPeople}`}
            </p>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={confirmClear}
        title={t('rooms.sketch.clearTitle')}
        description={t('rooms.sketch.clearText')}
        confirmLabel={t('sketch.clear.confirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          setConfirmClear(false);
          change({ ...present, strokes: [], shapes: [] });
          announce(t('rooms.sketch.cleared'));
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </section>
  );
}
