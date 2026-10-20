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
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Wand2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { historyShortcut } from '../editor/useHistory';
import { ProjectNav } from '../layout/ProjectNav';
import { paths } from '../paths';
import { useProjectData } from '../projects/loaders';
import { readStorage, safeLocalStorage, writeStorage } from '../utils/storage';
import { ImproveWithAi } from './ImproveWithAi';
import { PhotoImport } from './PhotoImport';
import { ShapePalette } from './ShapePalette';
import { SketchLegend } from './SketchLegend';
import { recognizerWithSamples } from './recordedSamples';
import { newSketchId, shapeKeyChange, SketchBoard, type SketchTool } from './SketchBoard';
import { useSketchImport } from './sketchImport';
import { sketchStorage } from './sketchStorage';
import { colourByGlyph } from './drawSketch';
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

/**
 * The drawing canvas of a project (A10): draw with mouse, touch or pen, or place ready-made
 * shapes with the keyboard. The sketch is kept in the browser; A14 turns it into a page.
 */
export function SketchPage() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  useDocumentTitle(t('sketch.documentTitle', { name: project.name }));
  const [history, setHistory] = useState<SketchHistory | null>(null);
  const [tool, setTool] = useState<SketchTool>('pen');
  const [zoom, setZoom] = useState(1);
  const [tremor, setTremor] = useState(() => readStorage(safeLocalStorage(), tremorKey) === 'on');
  const [confirmClear, setConfirmClear] = useState(false);
  const [showGroups, setShowGroups] = useState(false);
  const [converted, setConverted] = useState<{ blocks: number; ignored: number } | null>(null);
  const [notice, setNotice] = useState('');
  const navigate = useNavigate();
  const shapeElements = useRef(new Map<string, HTMLButtonElement>());
  const paletteRef = useRef<HTMLDivElement>(null);
  const focusNext = useRef<string | 'palette' | null>(null);
  const descriptionId = useId();
  const keysHelpId = useId();
  const canvasHeadingId = useId();

  useEffect(() => {
    let cancelled = false;
    void sketchStorage.load(project.id).then((sketch) => {
      if (!cancelled) setHistory(startHistory(sketch));
    });
    return () => {
      cancelled = true;
    };
  }, [project.id]);

  // Saved right after every change (IndexedDB keeps the writes in order), so closing the tab
  // a moment later loses nothing.
  const present = history?.present;
  const [savedSketch, setSavedSketch] = useState<Sketch | null>(null);
  useEffect(() => {
    if (!present) return;
    void sketchStorage.save(project.id, present).then(() => setSavedSketch(present));
  }, [present, project.id]);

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
      <div className="sketch-page">
        <PageHeading>{t('sketch.title', { name: project.name })}</PageHeading>
        <p role="status">{t('common.loading')}</p>
      </div>
    );
  }

  /** Runs the whole pipeline on the sheet: what the page would be, without changing it yet. */
  const draft = () =>
    sketchToPage(present, { registry, recognizer: recognizerWithSamples(), tremor });

  /**
   * Keeps the page to make and asks before it replaces the page in the editor. `count`: the
   * blocks the drawing became (not the columns and spacing the layout adds around them).
   */
  const offer = (blocks: Block[], count: number, ignored: number) => {
    if (blocks.length === 0) {
      const message = t('sketch.convert.nothing');
      setNotice(message);
      announce(message);
      return;
    }
    setNotice('');
    useSketchImport.getState().queue(project.id, blocks);
    setConverted({ blocks: count, ignored });
  };

  const convert = () => {
    const result = draft();
    offer(result.blocks, result.candidates.length, result.ignored.length);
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
    <div className="sketch-page">
      <div className="page-header">
        <div className="page-header__text">
          <PageHeading>{t('sketch.title', { name: project.name })}</PageHeading>
          <p className="page-header__lead">{t('sketch.intro')}</p>
        </div>
      </div>
      <ProjectNav projectId={project.id} />

      <div className="sketch-workspace">
        <section aria-labelledby={canvasHeadingId} className="sketch-main">
          <h2 id={canvasHeadingId} className="visually-hidden">
            {t('sketch.canvasHeading')}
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
            canClear={present.strokes.length > 0 || present.shapes.length > 0}
            onClear={() => setConfirmClear(true)}
            showGroups={showGroups}
            onShowGroups={setShowGroups}
          />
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
          <div className="sketch-convert">
            <button
              type="button"
              className="button button--primary button--large"
              disabled={present.strokes.length === 0 && present.shapes.length === 0}
              onClick={convert}
            >
              <Wand2 className="icon" aria-hidden="true" />
              {t('sketch.convert.button')}
            </button>
            <p className="sketch-convert__help">{notice || t('sketch.convert.help')}</p>
            <ImproveWithAi
              projectId={project.id}
              sketch={present}
              disabled={present.strokes.length === 0 && present.shapes.length === 0}
              makeDraft={() => draft().blocks}
              onUse={(blocks) => offer(blocks, drawnBlocks(blocks), 0)}
            />
          </div>
          <div className="sketch-status">
            <p id={descriptionId} className="sketch-summary">
              {describeSketch(t, summary)}
              {glyphs && ` ${t('sketch.groups.summary', { count: glyphs.length })}`}
            </p>
            <p className="sketch-saved" data-saved={savedSketch === present}>
              {t(savedSketch === present ? 'sketch.saved' : 'sketch.saving')}
            </p>
          </div>
        </section>
        <div className="sketch-side">
          <PhotoImport projectId={project.id} sheet={present} onPlace={(next) => change(next)} />
          <SketchLegend />
          <div ref={paletteRef}>
            <ShapePalette onAdd={addShape} keysHelpId={keysHelpId} />
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={converted !== null}
        title={t('sketch.convert.confirmTitle')}
        description={[
          t('sketch.convert.confirmText', { count: converted?.blocks ?? 0 }),
          converted?.ignored ? t('sketch.convert.ignored', { count: converted.ignored }) : '',
        ]
          .filter(Boolean)
          .join(' ')}
        confirmLabel={t('sketch.convert.confirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          setConverted(null);
          void navigate(paths.editor(project.id));
        }}
        onCancel={() => {
          setConverted(null);
          useSketchImport.getState().take(project.id);
        }}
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
