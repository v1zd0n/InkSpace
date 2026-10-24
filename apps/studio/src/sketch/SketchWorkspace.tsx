import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import type { Block } from '@ssb/schema';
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
  type Sketch,
  type SketchHistory,
  sketchSummary,
  sketchToPage,
  startHistory,
  undo,
} from '@ssb/sketch';
import { Wand2 } from 'lucide-react';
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
import { mainContentId } from '../components/SkipLink';
import { historyShortcut } from '../editor/useHistory';
import { readStorage, safeLocalStorage, writeStorage } from '../utils/storage';
import { colourByGlyph } from './drawSketch';
import { ImproveWithAi } from './ImproveWithAi';
import { PhotoImport } from './PhotoImport';
import { recognizerWithSamples } from './recordedSamples';
import { ShapePalette } from './ShapePalette';
import { newSketchId, shapeKeyChange, SketchBoard, type SketchTool } from './SketchBoard';
import { applySketchPage, sketchBlockCount } from './sketchImport';
import { SketchLegend } from './SketchLegend';
import { sketchStorage } from './sketchStorage';
import { describeSketch, shapeName, shapePlacement } from './sketchTexts';
import { SketchToolbar } from './SketchToolbar';

const tremorKey = 'ssb.sketch.tremor';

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

interface Pending {
  blocks: Block[];
  count: number;
  ignored: number;
}

/**
 * The sketch mode of the editor (A10): the tools on the left, the sheet in the middle and the
 * way to the page on the right. Draw with mouse, touch or pen, or place ready-made shapes with
 * the keyboard; the sketch is kept in the browser. "Превърни в страница" asks first, then puts
 * the page it becomes in the editor as one step to undo and goes back to the blocks.
 */
export function SketchWorkspace({
  projectId,
  onBuilt,
}: {
  projectId: string;
  /** The page was built from the sketch: show it. */
  onBuilt(): void;
}) {
  const { t } = useTranslation();
  const [history, setHistory] = useState<SketchHistory | null>(null);
  const [tool, setTool] = useState<SketchTool>('pen');
  const [zoom, setZoom] = useState(1);
  const [tremor, setTremor] = useState(() => readStorage(safeLocalStorage(), tremorKey) === 'on');
  const [confirmClear, setConfirmClear] = useState(false);
  const [showGroups, setShowGroups] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState('');
  const shapeElements = useRef(new Map<string, HTMLButtonElement>());
  const paletteRef = useRef<HTMLDivElement>(null);
  const focusNext = useRef<string | 'palette' | null>(null);
  const descriptionId = useId();
  const keysHelpId = useId();
  const canvasHeadingId = useId();
  const toolsHeadingId = useId();
  const pageHeadingId = useId();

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
  const [savedSketch, setSavedSketch] = useState<Sketch | null>(null);
  useEffect(() => {
    if (!present) return;
    void sketchStorage.save(projectId, present).then(() => setSavedSketch(present));
  }, [present, projectId]);

  const summary = useMemo(() => (present ? sketchSummary(present) : null), [present]);
  // Debug view (A11): how the cleanup groups the strokes into symbols.
  const glyphs = useMemo(
    () => (present && showGroups ? preprocess(present, { tremor }) : null),
    [present, showGroups, tremor],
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
    setHistory((current) => current && commit(current, next, group));
  }, []);

  const step = useCallback(
    (direction: 'undo' | 'redo') => {
      if (!history) return;
      const possible = direction === 'undo' ? history.past.length : history.future.length;
      if (!possible) {
        announce(t(direction === 'undo' ? 'sketch.nothingToUndo' : 'sketch.nothingToRedo'));
        return;
      }
      announce(t(direction === 'undo' ? 'sketch.undone' : 'sketch.redone'));
      setHistory(direction === 'undo' ? undo(history) : redo(history));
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

  if (!history || !present || !summary) {
    return (
      <main id={mainContentId} tabIndex={-1} className="editor__workspace sketch-loading">
        <p role="status">{t('common.loading')}</p>
      </main>
    );
  }

  const empty = present.strokes.length === 0 && present.shapes.length === 0;

  /** Runs the whole pipeline on the sheet: what the page would be, without changing it yet. */
  const draft = () =>
    sketchToPage(present, { registry, recognizer: recognizerWithSamples(), tremor });

  /** Keeps the page to make and asks before it replaces the page. */
  const offer = (blocks: Block[], count: number, ignored: number) => {
    if (blocks.length === 0) {
      const message = t('sketch.convert.nothing');
      setNotice(message);
      announce(message);
      return;
    }
    setNotice('');
    setPending({ blocks, count, ignored });
  };

  const convert = () => {
    const result = draft();
    offer(result.blocks, result.candidates.length, result.ignored.length);
  };

  const build = (blocks: Block[]) => {
    if (!applySketchPage(blocks, t('sketch.convert.historyLabel'))) return;
    announce(t('sketch.convert.done', { count: sketchBlockCount(blocks) }));
    onBuilt();
  };

  const addShape = (kind: ShapeKind) => {
    const shape = placeShape(present, kind, newSketchId('p'));
    focusNext.current = shape.id;
    change({ ...present, shapes: [...present.shapes, shape] });
    announce(t('sketch.added', { name: shapeName(t, kind) }));
  };

  const onShapeKey = (shape: PlacedShape, event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const keyChange = shapeKeyChange(event.key, event);
    if (keyChange) {
      event.preventDefault();
      const next = keyChange.resize
        ? resizeShape(shape, keyChange.dx, keyChange.dy, present)
        : moveShape(shape, keyChange.dx, keyChange.dy, present);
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

  return (
    <div className="editor__workspace editor__workspace--sketch">
      <aside aria-labelledby={toolsHeadingId} className="editor-panel editor-panel--tools">
        <h2 id={toolsHeadingId} className="editor-panel__title">
          {t('sketch.panels.tools')}
        </h2>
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
          canClear={!empty}
          onClear={() => setConfirmClear(true)}
          showGroups={showGroups}
          onShowGroups={setShowGroups}
        />
      </aside>

      <main
        id={mainContentId}
        tabIndex={-1}
        aria-labelledby={canvasHeadingId}
        className="sketch-desk"
      >
        <h2 id={canvasHeadingId} className="visually-hidden">
          {t('sketch.canvasHeading')}
        </h2>
        <SketchBoard
          sketch={present}
          summary={summary}
          tool={tool}
          tremor={tremor}
          zoom={zoom}
          strokeColours={strokeColours}
          descriptionId={descriptionId}
          keysHelpId={keysHelpId}
          onChange={change}
          onShapeKey={onShapeKey}
          shapeRef={(id, element) => {
            if (element) shapeElements.current.set(id, element);
            else shapeElements.current.delete(id);
          }}
        />
        <div className="sketch-status">
          <p id={descriptionId} className="sketch-summary">
            {describeSketch(t, summary)}
            {glyphs && ` ${t('sketch.groups.summary', { count: glyphs.length })}`}
          </p>
          <p className="sketch-saved" data-saved={savedSketch === present}>
            {t(savedSketch === present ? 'sketch.saved' : 'sketch.saving')}
          </p>
        </div>
      </main>

      <aside aria-labelledby={pageHeadingId} className="editor-panel editor-panel--sketch-side">
        <h2 id={pageHeadingId} className="editor-panel__title">
          {t('sketch.panels.page')}
        </h2>
        <div className="sketch-convert">
          <button
            type="button"
            className="button button--primary button--large"
            disabled={empty}
            onClick={convert}
          >
            <Wand2 className="icon" aria-hidden="true" />
            {t('sketch.convert.button')}
          </button>
          <p className="sketch-convert__help">{notice || t('sketch.convert.help')}</p>
          <ImproveWithAi
            projectId={projectId}
            sketch={present}
            disabled={empty}
            makeDraft={() => draft().blocks}
            onUse={(blocks) => offer(blocks, drawnBlocks(blocks), 0)}
          />
        </div>
        <PhotoImport projectId={projectId} sheet={present} onPlace={(next) => change(next)} />
        <SketchLegend />
        <div ref={paletteRef}>
          <ShapePalette onAdd={addShape} keysHelpId={keysHelpId} />
        </div>
      </aside>

      <ConfirmDialog
        open={pending !== null}
        title={t('sketch.convert.confirmTitle')}
        description={[
          t('sketch.convert.confirmText', { count: pending?.count ?? 0 }),
          pending?.ignored ? t('sketch.convert.ignored', { count: pending.ignored }) : '',
        ]
          .filter(Boolean)
          .join(' ')}
        confirmLabel={t('sketch.convert.confirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          const blocks = pending?.blocks;
          setPending(null);
          if (blocks) build(blocks);
        }}
        onCancel={() => setPending(null)}
      />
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
    </div>
  );
}
