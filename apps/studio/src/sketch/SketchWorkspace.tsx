import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import { type Block, findBlock, type Operation } from '@ssb/schema';
import {
  commit,
  moveShape,
  type PlacedShape,
  placeShape,
  preprocess,
  redo,
  resizeShape,
  replaceShape,
  type ShapeKind,
  type Box,
  type Sketch,
  type Stroke,
  type SketchHistory,
  sketchSummary,
  sketchToPage,
  startHistory,
  undo,
} from '@ssb/sketch';
import { Plus, Wand2 } from 'lucide-react';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '../components/ConfirmDialog';
import { mainContentId } from '../components/SkipLink';
import { useDockSlot } from '../editor/dock/Dock';
import { type HistoryEntry, useEditorStore } from '../editor/editorStore';
import { historyShortcut } from '../editor/useHistory';
import { SiteBackdrop, type SiteLayout } from '../paint/site/SiteBackdrop';
import { readStorage, safeLocalStorage, writeStorage } from '../utils/storage';
import { blockName, blockTypeName } from '../editor/blockLabels';
import { confirmOperation } from '../editor/review/uncertain';
import { colourByGlyph } from './drawSketch';
import {
  biggerHeading,
  type Gesture,
  type GestureBox,
  moveOperation,
  readGesture,
} from './gestures';
import { GestureHelp } from './GestureHelp';
import { GestureMark } from './GestureMark';
import { ImproveWithAi } from './ImproveWithAi';
import { MorphGhost, ReadingLabels } from './LiveSketch';
import { drawnBox, liveReading } from './liveReading';
import { PhotoImport } from './PhotoImport';
import { recognizerWithSamples } from './recordedSamples';
import { ShapePalette } from './ShapePalette';
import { newSketchId, shapeKeyChange, SketchBoard, type SketchTool } from './SketchBoard';
import { sketchBlockCount } from './sketchImport';
import { SketchLegend } from './SketchLegend';
import { drawnExtent, type PlacedBox, shapeAnchor, sketchPlacement } from './sketchPlacement';
import { sketchStorage } from './sketchStorage';
import { describeSketch, shapeName, shapePlacement } from './sketchTexts';
import { SketchToolbar } from './SketchToolbar';
import { moreRoom, sheetHeight } from './sheetRoom';
import { DrawnIcon } from '../art/DrawnIcon';
import { LiveSketchers } from '../rooms/LiveSketchers';
import { useRoom } from '../rooms/roomSession';
import {
  mergeSketch,
  minePart,
  noPart,
  sameDrawing,
  type SketchPart,
  useRoomSketch,
  whoDrew,
  withoutIds,
  withPart,
} from '../rooms/sketchSync';

const tremorKey = 'ssb.sketch.tremor';
const liveKey = 'ssb.sketch.live';
/** How long the pen rests before the drawing turns into blocks by itself. */
export const liveDelayMs = 1200;

/** Turns the drawing into blocks once the pen has rested a while (`trigger` is the drawing). */
function AutoConvert({
  armed,
  trigger,
  onConvert,
}: {
  armed: boolean;
  trigger: unknown;
  onConvert(): void;
}) {
  const fire = useEffectEvent(onConvert);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => fire(), liveDelayMs);
    return () => window.clearTimeout(timer);
  }, [armed, trigger]);
  return null;
}

/** Boxes the layout adds around what was drawn: not counted as blocks of the drawing. */
const layoutTypes = new Set(['columns', 'column', 'spacer']);

/** How many blocks a page made from a drawing has, without the layout's own boxes. */
export function drawnBlocks(blocks: readonly Block[]): number {
  return blocks.reduce(
    (sum, block) => sum + (layoutTypes.has(block.type) ? 0 : 1) + drawnBlocks(block.children),
    0,
  );
}

/** The shape that takes focus after `removed` is deleted: the next one, else the one before. */
export function focusAfterRemove(order: readonly string[], removed: string): string | null {
  const index = order.indexOf(removed);
  if (index === -1) return null;
  return order[index + 1] ?? order[index - 1] ?? null;
}

/** Space between the block above and a ready-made shape put under it. */
const shapeGap = 24;

/**
 * The sketch mode of the editor (A10): the tools on the left, the site in the middle with the
 * sheet over it, and the way to the page on the right. Draw blocks straight onto the site with
 * mouse, touch or pen, or place ready-made shapes with the keyboard; the sketch is kept in the
 * browser. "Превърни в блокове" puts the blocks it becomes on the page where they were drawn –
 * into the section they were drawn in, or between the sections – as one step to undo, and the
 * sheet is clear again.
 */
export function SketchWorkspace({ projectId }: { projectId: string }) {
  const { t, i18n } = useTranslation();
  const [history, setHistory] = useState<SketchHistory | null>(null);
  const [live, setLive] = useState(() => readStorage(safeLocalStorage(), liveKey) === 'on');
  // Room asked for under the drawing ("Още място отдолу"), on top of what grows by itself.
  const [extraRoom, setExtraRoom] = useState(0);
  // The drawing turning into its block: where the lines were, and the block it became.
  const [morph, setMorph] = useState<{ from: Box; label: string; targetId: string } | null>(null);
  const endMorph = useCallback(() => setMorph(null), []);
  // The last stroke of the gesture tool, shown a moment with what it did.
  const [gestureMark, setGestureMark] = useState<{
    id: number;
    points: [number, number][];
    label: string;
    done: boolean;
  } | null>(null);
  const endGestureMark = useCallback(() => setGestureMark(null), []);
  // The page step a gesture made, while it is the last thing done here (undo takes it back).
  const gestureStep = useRef<{ entry: HistoryEntry; undone: boolean } | null>(null);
  const [tool, setTool] = useState<SketchTool>('pen');
  const [zoom, setZoom] = useState(1);
  const [tremor, setTremor] = useState(() => readStorage(safeLocalStorage(), tremorKey) === 'on');
  const [confirmClear, setConfirmClear] = useState(false);
  const [showGroups, setShowGroups] = useState(false);
  const [notice, setNotice] = useState('');
  const [layout, setLayout] = useState<SiteLayout | null>(null);
  const page = useEditorStore((editor) => editor.page);
  const site = useEditorStore((editor) => editor.site);
  const selectedId = useEditorStore((editor) => editor.selectedBlockId);
  // The sketch as it was right after it became blocks, with that step of the page: undoing the
  // one undoes the other, so the lines come back exactly when the blocks go (in a room, the
  // others' lines too, which the owner took – they come back as the owner's).
  const converted = useRef<{ sketch: Sketch; entry: HistoryEntry; others: SketchPart } | null>(
    null,
  );
  // The last stroke of the eraser (or drag) that touched only someone else's drawing.
  const notYoursGroup = useRef<string | null>(null);
  const shapeElements = useRef(new Map<string, HTMLButtonElement>());
  const paletteRef = useRef<HTMLDivElement>(null);
  const focusNext = useRef<string | 'palette' | null>(null);
  const descriptionId = useId();
  const keysHelpId = useId();
  const canvasHeadingId = useId();
  const slot = useDockSlot('sketch');

  useEffect(() => {
    let cancelled = false;
    void sketchStorage.load(projectId).then((sketch) => {
      if (!cancelled) setHistory(startHistory(sketch));
    });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Saved right after every change (IndexedDB keeps the writes in order), so closing the tab
  // a moment later loses nothing.
  const present = history?.present;
  // In a room: my drawing goes to the others, and theirs is shown with it.
  const together = useRoomSketch({
    present,
    mine: 'here',
    taken: (ids) =>
      setHistory((current) => current && { ...current, present: withoutIds(current.present, ids) }),
  });
  const others = together?.others ?? noPart;
  const shown = useMemo(() => present && mergeSketch(present, others), [present, others]);
  const roomMembers = useRoom((state) => state.room?.members);
  const personName = (id: string) =>
    roomMembers?.find((member) => member.id === id)?.displayName ?? t('rooms.someone');
  const [savedSketch, setSavedSketch] = useState<Sketch | null>(null);
  useEffect(() => {
    if (!present) return;
    void sketchStorage.save(projectId, present).then(() => setSavedSketch(present));
  }, [present, projectId]);

  // The blocks of the page and the ones in them: where the sketch lands is measured by them.
  const blockIds = useMemo(
    () =>
      page
        ? page.root.children.flatMap((block) => [
            block.id,
            ...block.children.map((child) => child.id),
          ])
        : [],
    [page],
  );
  // The sheet lies over the whole page and goes on below it: it grows by itself as people draw
  // further down, and by more when asked.
  const sheet = useMemo(
    () => shown && { ...shown, height: sheetHeight(shown, layout?.height ?? 0, extraRoom) },
    [shown, layout, extraRoom],
  );
  const addRoom = () => {
    setExtraRoom((room) => room + moreRoom);
    announce(t('sketch.moreRoom.done', { height: (sheet?.height ?? 0) + moreRoom }));
  };

  const summary = useMemo(() => (shown ? sketchSummary(shown) : null), [shown]);
  const recognizer = useMemo(() => recognizerWithSamples(), []);
  // What the drawing is read as while it is drawn.
  const readings = useMemo(
    () => (sheet ? liveReading(sheet, { registry, recognizer, tremor }) : []),
    [sheet, recognizer, tremor],
  );
  const readingWords = readings
    .map((reading) => `${blockTypeName(reading.type, i18n.language)}${reading.sure ? '' : '?'}`)
    .join(', ');
  // Said once the pen rests, for what was drawn by hand (the ready-made shapes say themselves).
  const drawnByHand = (shown?.strokes.length ?? 0) > 0;
  useEffect(() => {
    if (!readingWords || !drawnByHand) return;
    const timer = window.setTimeout(
      () => announce(t('sketch.live.reading', { list: readingWords })),
      900,
    );
    return () => window.clearTimeout(timer);
  }, [readingWords, drawnByHand, t]);
  // Debug view (A11): how the cleanup groups the strokes into symbols.
  const glyphs = useMemo(
    () => (shown && showGroups ? preprocess(shown, { tremor }) : null),
    [shown, showGroups, tremor],
  );
  const strokeColours = useMemo(() => (glyphs ? colourByGlyph(glyphs) : undefined), [glyphs]);

  // Focus moves to a new shape, or onwards after a removed one, once it is on the page.
  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    if (target === 'palette') paletteRef.current?.querySelector('button')?.focus();
    else shapeElements.current.get(target)?.focus();
  }, [present]);

  const change = useCallback((next: Sketch, group?: string) => {
    gestureStep.current = null;
    setHistory((current) => current && commit(current, next, group));
  }, []);

  const step = useCallback(
    (direction: 'undo' | 'redo') => {
      if (!history) return;
      // A gesture was the last thing done: undo and redo are the page's.
      const made = gestureStep.current;
      const editor = useEditorStore.getState();
      if (
        made &&
        direction === 'undo' &&
        !made.undone &&
        editor.history.past.at(-1) === made.entry
      ) {
        editor.undo();
        made.undone = true;
        announce(t('editor.history.undone', { label: made.entry.label }));
        return;
      }
      if (
        made &&
        direction === 'redo' &&
        made.undone &&
        editor.history.future.at(-1) === made.entry
      ) {
        editor.redo();
        made.undone = false;
        announce(t('editor.history.redone', { label: made.entry.label }));
        return;
      }
      const possible = direction === 'undo' ? history.past.length : history.future.length;
      if (!possible) {
        announce(t(direction === 'undo' ? 'sketch.nothingToUndo' : 'sketch.nothingToRedo'));
        return;
      }
      let next = direction === 'undo' ? undo(history) : redo(history);
      // Back before the sketch became blocks (or forward to it again): the blocks follow, as
      // long as that step is still the page's last one.
      const mark = converted.current;
      if (mark && direction === 'undo' && history.present === mark.sketch) {
        if (editor.history.past.at(-1) === mark.entry) editor.undo();
        next = { ...next, present: withPart(next.present, mark.others) };
      } else if (mark && direction === 'redo' && next.present === mark.sketch) {
        if (editor.history.future.at(-1) === mark.entry) editor.redo();
      }
      announce(t(direction === 'undo' ? 'sketch.undone' : 'sketch.redone'));
      setHistory(next);
    },
    [history, t],
  );

  // Ctrl+Z here undoes the drawing, not the page (the editor's own shortcut is off meanwhile).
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

  if (!history || !present || !shown || !summary || !sheet) {
    return (
      <main id={mainContentId} tabIndex={-1} className="sketch-loading">
        <p role="status">{t('common.loading')}</p>
      </main>
    );
  }

  const empty = shown.strokes.length === 0 && shown.shapes.length === 0;

  /** Runs the whole pipeline on the sheet: what the drawing becomes, without changing anything. */
  const draft = () => sketchToPage(sheet, { registry, recognizer, tremor });

  /** Puts the blocks on the page where they were drawn, and clears the sheet. */
  const place = (blocks: Block[], ignored: number): string | null => {
    const extent = drawnExtent(shown);
    const editor = useEditorStore.getState();
    if (blocks.length === 0 || !extent || !editor.page) {
      const message = t('sketch.convert.nothing');
      setNotice(message);
      announce(message);
      return null;
    }
    const boxes = new Map<string, PlacedBox>(
      (layout?.bands ?? []).map((band) => [band.id, { top: band.top, height: band.height }]),
    );
    const placed = sketchPlacement(editor.page, registry, blocks, extent, boxes);
    editor.apply(placed.ops, t('sketch.convert.historyLabel'));
    const entry = useEditorStore.getState().history.past.at(-1);
    const cleared = { ...present, strokes: [], shapes: [] };
    change(cleared);
    // Everyone's drawing became blocks: the owner takes the others' lines away too.
    const taken = together?.takeOthers() ?? noPart;
    if (entry) converted.current = { sketch: cleared, entry, others: taken };
    if (placed.ids[0]) useEditorStore.getState().selectBlock(placed.ids[0]);
    setNotice('');
    const count = sketchBlockCount(blocks);
    announce(
      [
        t(placed.hostId ? 'sketch.convert.doneInSection' : 'sketch.convert.done', { count }),
        ignored ? t('sketch.convert.ignored', { count: ignored }) : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    return placed.ids[0] ?? null;
  };

  const convert = () => {
    const from = drawnBox(shown);
    const label = readingWords;
    const result = draft();
    const targetId = place(result.blocks, result.ignored.length);
    if (from && targetId) setMorph({ from, label, targetId });
  };

  /** Does what a stroke of the gesture tool asks for, and says it. */
  const onGesture = (stroke: Stroke) => {
    const editor = useEditorStore.getState();
    const points = stroke.points.map(([x, y]) => [x, y] as [number, number]);
    const boxes = new Map<string, GestureBox>(
      (layout?.bands ?? []).flatMap((band) =>
        band.left !== undefined && band.width !== undefined
          ? [[band.id, { top: band.top, height: band.height, left: band.left, width: band.width }]]
          : [],
      ),
    );
    const gesture: Gesture | null = editor.page
      ? readGesture(points, boxes, editor.page, recognizer)
      : null;
    const target = gesture && editor.page ? findBlock(editor.page, gesture.id)?.block : undefined;
    const name = target ? blockName(target, i18n.language) : '';
    let label = t('sketch.gestures.none');
    let done = false;
    const applyStep = (ops: Operation[], history: string) => {
      editor.apply(ops, history);
      const entry = useEditorStore.getState().history.past.at(-1);
      gestureStep.current = entry ? { entry, undone: false } : null;
      done = true;
    };
    if (gesture?.kind === 'select') {
      editor.selectBlock(gesture.id);
      label = t('sketch.gestures.selected', { name });
      done = true;
    } else if (gesture?.kind === 'remove') {
      applyStep([{ type: 'remove', id: gesture.id }], t('sketch.gestures.historyRemove', { name }));
      label = t('sketch.gestures.removed', { name });
    } else if (gesture?.kind === 'bigger' && editor.page) {
      const op = biggerHeading(editor.page, gesture.id);
      if (op) {
        applyStep([op], t('sketch.gestures.historyBigger', { name }));
        label = t('sketch.gestures.bigger', { name });
      } else label = t('sketch.gestures.biggest');
    } else if (gesture?.kind === 'confirm') {
      applyStep([confirmOperation(gesture.id)], t('sketch.gestures.historyConfirm', { name }));
      label = t('sketch.gestures.confirmed', { name });
    } else if (gesture?.kind === 'move' && editor.page) {
      const op = moveOperation(editor.page, registry, gesture.id, gesture.to, boxes);
      if (op) {
        applyStep([op], t('sketch.gestures.historyMove', { name }));
        label = t('sketch.gestures.moved', { name });
      } else label = t('sketch.gestures.cannotMove', { name });
    }
    announce(label);
    setGestureMark((current) => ({ id: (current?.id ?? 0) + 1, points, label, done }));
  };

  const byPeople = together ? whoDrew(t, together.counts, useRoom.getState().me, personName) : '';

  const setLiveAndRemember = (on: boolean) => {
    setLive(on);
    writeStorage(safeLocalStorage(), liveKey, on ? 'on' : 'off');
    announce(t(on ? 'sketch.live.on' : 'sketch.live.off'));
  };

  // Where the new block is on the site, once the site has measured it.
  const morphBand = morph ? layout?.bands.find((band) => band.id === morph.targetId) : undefined;
  const morphTo =
    morphBand && morphBand.left !== undefined && morphBand.width !== undefined
      ? { x: morphBand.left, y: morphBand.top, width: morphBand.width, height: morphBand.height }
      : null;

  const addShape = (kind: ShapeKind) => {
    const editor = useEditorStore.getState();
    let shape = placeShape(sheet, kind, newSketchId('p'));
    // The first shape on the site goes under the selected block, or under the whole page.
    if (empty && editor.page && layout) {
      const boxes = new Map(layout.bands.map((band) => [band.id, band]));
      const top = shapeAnchor(editor.page, editor.selectedBlockId, boxes, layout.height);
      shape = moveShape(shape, 0, Math.round(top + shapeGap - shape.y), sheet);
    }
    focusNext.current = shape.id;
    change({ ...present, shapes: [...present.shapes, shape] });
    announce(t('sketch.added', { name: shapeName(t, kind) }));
  };

  const onShapeKey = (shape: PlacedShape, event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const keyChange = shapeKeyChange(event.key, event);
    // Someone else's shape in a room: only they move or remove it.
    const author = together?.ownerOf(shape.id);
    if (author) {
      if (keyChange || event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        announce(t('rooms.sketch.notYours', { name: personName(author) }));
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
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      const order = summary.shapes.map((item) => item.id);
      focusNext.current = focusAfterRemove(order, shape.id) ?? 'palette';
      change({ ...present, shapes: present.shapes.filter((item) => item.id !== shape.id) });
      announce(t('sketch.removed', { name: shapeName(t, shape.kind) }));
    }
  };

  const setTremorAndRemember = (on: boolean) => {
    setTremor(on);
    writeStorage(safeLocalStorage(), tremorKey, on ? 'on' : 'off');
  };

  const tools = (
    <div className="dock-tools">
      <div className="sketch-convert">
        <button
          type="button"
          className="button button--primary button--large"
          disabled={empty}
          onClick={convert}
        >
          <DrawnIcon name="sketch-convert" icon={Wand2} size="large" />
          {t('sketch.convert.button')}
        </button>
        {notice && <p className="sketch-convert__help">{notice}</p>}
      </div>
      <SketchToolbar
        tool={tool}
        onTool={setTool}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={() => step('undo')}
        onRedo={() => step('redo')}
        zoom={zoom}
        onZoom={setZoom}
        tremor={tremor}
        onTremor={setTremorAndRemember}
        live={live}
        onLive={setLiveAndRemember}
        canClear={!empty}
        onClear={() => setConfirmClear(true)}
        showGroups={showGroups}
        onShowGroups={setShowGroups}
      />
      <div ref={paletteRef}>
        <ShapePalette onAdd={addShape} keysHelpId={keysHelpId} />
      </div>
      <ImproveWithAi
        projectId={projectId}
        sketch={shown}
        disabled={empty}
        makeDraft={() => draft().blocks}
        onUse={(blocks) => place(blocks, 0)}
      />
      <PhotoImport projectId={projectId} sheet={present} onPlace={(next) => change(next)} />
      <SketchLegend />
      <GestureHelp />
    </div>
  );

  return (
    <>
      <AutoConvert
        armed={live && !empty && readings.length > 0}
        trigger={present}
        onConvert={convert}
      />
      {/* The tools go into the "Скица" section beside the site. */}
      {slot && createPortal(tools, slot)}

      <main
        id={mainContentId}
        tabIndex={-1}
        aria-labelledby={canvasHeadingId}
        className="sketch-desk"
        // Whether the page under the sheet has been measured (where the blocks will land).
        data-site={layout ? 'ready' : 'loading'}
      >
        <h2 id={canvasHeadingId} className="visually-hidden">
          {t('sketch.canvasHeading')}
        </h2>
        <SketchBoard
          after={
            // At the end of the sheet: more room below, for what comes after the page.
            <div className="extend-below extend-below--board">
              <button type="button" className="extend-below__button" onClick={addRoom}>
                <Plus className="icon" aria-hidden="true" />
                <span>{t('sketch.moreRoom.button')}</span>
              </button>
            </div>
          }
          sketch={sheet}
          summary={summary}
          tool={tool}
          tremor={tremor}
          zoom={zoom}
          strokeColours={strokeColours}
          descriptionId={descriptionId}
          keysHelpId={keysHelpId}
          // The board draws on the taller sheet; the sketch keeps its own size.
          onChange={(next, group) => {
            if (next === sheet) return;
            const mine = together ? minePart(next, together.othersIds) : next;
            // Only someone else's drawing was touched: it stays, and the eraser says why once.
            if (together && sameDrawing(mine, present)) {
              if (group !== notYoursGroup.current) {
                notYoursGroup.current = group ?? null;
                announce(t('rooms.sketch.notYoursErase'));
              }
              return;
            }
            change({ ...mine, height: present.height }, group);
          }}
          onLive={together?.drawing}
          onShapeKey={onShapeKey}
          shapeRef={(id, element) => {
            if (element) shapeElements.current.set(id, element);
            else shapeElements.current.delete(id);
          }}
          onKeyboardWay={() => paletteRef.current?.querySelector('button')?.focus()}
          onGesture={onGesture}
          overlay={(scale) => (
            <>
              <ReadingLabels readings={readings} scale={scale} />
              {together && (
                <LiveSketchers
                  sketchers={together.sketchers}
                  scale={scale}
                  width={sheet.width}
                  height={sheet.height}
                />
              )}
              {gestureMark && (
                <GestureMark
                  key={gestureMark.id}
                  points={gestureMark.points}
                  label={gestureMark.label}
                  done={gestureMark.done}
                  scale={scale}
                  width={sheet.width}
                  height={sheet.height}
                  onDone={endGestureMark}
                />
              )}
              {morph && (
                <MorphGhost
                  key={morph.targetId}
                  from={morph.from}
                  to={morphTo}
                  scale={scale}
                  label={morph.label}
                  onDone={endMorph}
                />
              )}
            </>
          )}
          backdrop={
            page && site
              ? (scale) => (
                  <SiteBackdrop
                    page={page}
                    site={site}
                    scale={scale}
                    blockIds={blockIds}
                    drawings
                    revealId={selectedId}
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
            {glyphs && ` ${t('sketch.groups.summary', { count: glyphs.length })}`}
          </p>
          <p className="sketch-saved" data-saved={savedSketch === present}>
            {t(savedSketch === present ? 'sketch.saved' : 'sketch.saving')}
          </p>
        </div>
      </main>

      <ConfirmDialog
        open={confirmClear}
        title={t('sketch.clear.title')}
        description={t('sketch.clear.text')}
        confirmLabel={t('sketch.clear.confirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          setConfirmClear(false);
          change({ ...present, strokes: [], shapes: [] });
          announce(t('sketch.cleared'));
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </>
  );
}
