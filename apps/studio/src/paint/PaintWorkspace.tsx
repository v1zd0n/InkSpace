import { announce } from '@ssb/a11y';
import { newBlock, registry } from '@ssb/blocks';
import { canvasPresets, maxSide, type Point, summarize } from '@ssb/paint';
import { type Block, findBlock, type Operation } from '@ssb/schema';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '../components/ConfirmDialog';
import { mainContentId } from '../components/SkipLink';
import { blockName } from '../editor/blockLabels';
import { useDockSlot } from '../editor/dock/Dock';
import { useEditorStore } from '../editor/editorStore';
import { insertPlace } from '../editor/library/insertPlace';
import { autosaver } from '../editor/save/autosave';
import { historyShortcut } from '../editor/useHistory';
import { readStorage, safeLocalStorage, writeStorage } from '../utils/storage';
import { LiveMore, LivePanel } from './live/LivePanel';
import { LiveSection } from './live/LiveSection';
import type { WheelChoice } from './live/colourWheel';
import { useLiveTools } from './live/useLiveTools';
import { PaintEngine, type PaintOptions, type PaintState } from './PaintEngine';
import { fontFamilies, type FontChoice } from './paintFonts';
import {
  entryOf,
  newPaintingId,
  type Painting,
  type PaintingEntry,
  paintingStorage,
} from './paintingStorage';
import { DrawingsList } from './drawings/DrawingsList';
import { usePaintBridge } from './drawings/paintBridge';
import { PaintSide } from './PaintSide';
import { type FloatingAction, PaintStage } from './PaintStage';
import { describeMarks, describePainting } from './paintTexts';
import { PaintTools } from './PaintTools';
import { type PlaceChoice, PlaceDialog } from './PlaceDialog';
import { SiteBackdrop } from './site/SiteBackdrop';
import { drawableSections, sectionTitle } from './site/siteDrawing';
import { SiteSide } from './site/SiteSide';
import { useSiteSurface } from './site/useSiteSurface';
import { TextDialog } from './TextDialog';
import { deskColours } from './live/liveDriver';
import { usePaintCommands } from './voice/usePaintCommands';
import { LiveSketchers } from '../rooms/LiveSketchers';
import { usePaintRoom } from '../rooms/paintSync';

/** What the painting lies on: the site itself, or a picture of its own. */
type Surface = 'site' | 'picture';
const surfaces: readonly Surface[] = ['site', 'picture'];

/** The surface last painted on in a project, kept in this browser. */
const surfaceKey = (projectId: string) => `ssb.paint.surface.${projectId}`;

const defaultPreset = canvasPresets[1];

const initialOptions: PaintOptions = {
  tool: 'brush',
  brush: 'brush',
  line: 'straight',
  shape: 'circle',
  filled: false,
  paint: { color: '#2a2522', size: 12, opacity: 1 },
  symmetry: false,
  font: fontFamilies.hand,
};

/** A painting that has just been started. */
function freshPainting(name: string): Omit<Painting, 'image' | 'actions'> {
  return {
    id: newPaintingId(),
    name,
    width: defaultPreset.width,
    height: defaultPreset.height,
    background: '#ffffff',
    updatedAt: Date.now(),
  };
}

/** The colours of the site's theme, for the swatches beside the picker. */
function useSiteColors(): string[] {
  const tokens = useEditorStore((state) => state.site?.tokens);
  return useMemo(() => {
    const colors = tokens?.colors as Record<string, unknown> | undefined;
    return colors
      ? Object.values(colors).filter(
          (value): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value),
        )
      : [];
  }, [tokens]);
}

/** A picture block by what it shows (its description), else by its name. */
function pictureName(block: Block, language: string): string {
  const alt = typeof block.props.alt === 'string' ? block.props.alt.trim() : '';
  return alt ? (alt.length > 60 ? `${alt.slice(0, 59)}…` : alt) : blockName(block, language);
}

/** Pictures a browser can paste or open: drawn into the painting as a floating piece. */
async function pictureOf(file: Blob): Promise<ImageBitmap | null> {
  if (typeof createImageBitmap === 'undefined') return null;
  try {
    return await createImageBitmap(file);
  } catch {
    return null;
  }
}

/** How much "+" under a picture adds to its height, in its pixels. */
export const extendStep = 400;

/** The height of a picture after "+": taller by a step, not past the largest side. */
export function extendedHeight(height: number): number {
  return Math.min(maxSide, height + extendStep);
}

/**
 * The paint mode of the editor, with a full toolbar – seven brushes, five lines, nine shapes, a
 * burst, a bucket, text, selection, an eyedropper and an eraser – for the mouse, a finger, a pen
 * or the keyboard. It paints straight over the site (each section keeps the part of the drawing
 * over it), or paints pictures of their own that go on the page with a description; those are
 * kept in this browser.
 */
export function PaintWorkspace({ projectId, siteName }: { projectId: string; siteName: string }) {
  const { t, i18n } = useTranslation();
  const [options, setOptions] = useState(initialOptions);
  const [fontChoice, setFontChoice] = useState<FontChoice>('hand');
  const [state, setState] = useState<PaintState | null>(null);
  const [version, setVersion] = useState(0);
  const [floating, setFloating] = useState(false);
  const [textPoint, setTextPoint] = useState<Point | null>(null);
  const [zoom, setZoom] = useState(1);
  const [meta, setMeta] = useState<Omit<Painting, 'image' | 'actions'> | null>(null);
  const [paintings, setPaintings] = useState<PaintingEntry[]>([]);
  // The change the painting was last kept at: everything up to it is in the browser.
  const [savedVersion, setSavedVersion] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [removing, setRemoving] = useState<PaintingEntry | null>(null);
  const [placeRound, setPlaceRound] = useState(0);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [addingSection, setAddingSection] = useState(false);
  // The surface painted on last time; else the site, when the page has sections to paint over.
  const [surface, setSurface] = useState<Surface>(() => {
    const current = useEditorStore.getState().page;
    const canSite = Boolean(current && drawableSections(current).length);
    const last = readStorage(safeLocalStorage(), surfaceKey(projectId));
    return canSite && last !== 'picture' ? 'site' : 'picture';
  });
  const surfaceRef = useRef(surface);
  const clipboard = useRef<Blob | null>(null);
  const versionRef = useRef(0);
  const bump = () => setVersion((count) => count + 1);
  const siteColors = useSiteColors();
  const page = useEditorStore((editor) => editor.page);
  const siteData = useEditorStore((editor) => editor.site);
  const selectedId = useEditorStore((editor) => editor.selectedBlockId);
  const descriptionId = useId();
  const keysId = useId();
  const surfaceId = useId();
  const slot = useDockSlot('paint');
  const liveSlot = useDockSlot('live');
  const canvasHeadingId = useId();

  const [engine] = useState<PaintEngine | null>(() => {
    try {
      return new PaintEngine(defaultPreset.width, defaultPreset.height, '#ffffff', initialOptions, {
        change: (next) => {
          setState(next);
          setVersion((count) => count + 1);
        },
        pick: (color) => {
          setOptions((current) => ({
            ...current,
            tool: 'brush',
            paint: { ...current.paint, color },
          }));
          announce(t('paint.picked', { color }));
        },
        askText: (point) => setTextPoint(point),
        floating: (active) => setFloating(active),
      });
    } catch {
      // No 2D canvas here (an old browser): the mode says so instead.
      return null;
    }
  });

  const onSite = surface === 'site';
  // Before the engine's own clean-up: leaving the mode keeps what was drawn on the site.
  const site = useSiteSurface({
    engine,
    active: onSite,
    projectId,
    changes: state?.changes ?? 0,
  });
  useEffect(() => {
    surfaceRef.current = surface;
  }, [surface]);
  const { save: saveSite, isDirty: isSiteDirty } = site;
  const keepRoomPainting = useCallback(async () => {
    if (!isSiteDirty()) return;
    if (!(await saveSite())) throw new Error('Could not save the room painting');
    await autosaver.flush();
  }, [isSiteDirty, saveSite]);
  const together = usePaintRoom({
    engine,
    ready: onSite && site.ready,
    mine: 'here',
    keep: keepRoomPainting,
  });

  useEffect(() => () => engine?.destroy(), [engine]);
  // The assistant reaches the painting through the bridge while the mode is open and its
  // painting is ready (over the site: once the page is laid under it).
  const paintReady = !onSite || site.ready;
  useEffect(() => {
    if (!engine || !paintReady) return;
    usePaintBridge
      .getState()
      .connect(engine, (tool) => setOptions((current) => ({ ...current, tool })));
    return () => usePaintBridge.getState().disconnect(engine);
  }, [engine, paintReady]);
  const drawings = state?.drawings;
  useEffect(() => {
    if (drawings) usePaintBridge.getState().setDrawings(drawings);
  }, [drawings]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const handRef = useRef<HTMLCanvasElement>(null);
  // The hand's wheel of colours: the site's first, then the desk's; a choice is a paint command.
  const choose = useRef<(choice: WheelChoice) => void>(() => undefined);
  const live = useLiveTools(engine, options.tool, videoRef, handRef, {
    colours: [...siteColors, ...deskColours],
    onChoice: (choice) => choose.current(choice),
    onSize: (size) => setOptions((current) => ({ ...current, paint: { ...current.paint, size } })),
    onColour: (color) =>
      setOptions((current) =>
        current.paint.color === color
          ? current
          : { ...current, paint: { ...current.paint, color } },
      ),
  });
  const commands = usePaintCommands(options, setOptions, live);
  useEffect(() => {
    choose.current = commands.choose;
  }, [commands.choose]);

  // Open the project's latest painting, or start one.
  useEffect(() => {
    if (!engine) return;
    let cancelled = false;
    void (async () => {
      const list = await paintingStorage.list(projectId);
      const latest = list[0] ? await paintingStorage.load(projectId, list[0].id) : null;
      if (cancelled) return;
      // Over the site the painting is the site's: the picture opens when it is switched to.
      const intoEngine = surfaceRef.current === 'picture';
      if (latest) {
        const image = latest.image && intoEngine ? await pictureOf(latest.image) : null;
        if (cancelled) return;
        if (intoEngine) {
          engine.setBackground(latest.background);
          engine.load(image, latest.actions, latest.width, latest.height, latest.drawings);
        }
        setMeta(entryOf(latest));
      } else {
        const first = freshPainting(t('paint.side.firstName'));
        if (intoEngine) engine.load(null, [], first.width, first.height);
        setMeta(first);
      }
      setPaintings(list);
    })();
    return () => {
      cancelled = true;
    };
  }, [engine, projectId, t]);

  useEffect(() => {
    engine?.setOptions(options);
  }, [engine, options]);

  /** Keeps the picture in the browser now (over the site, the site keeps the painting). */
  const saveNow = useCallback(async () => {
    if (!engine || !meta || surface !== 'picture') return;
    const painting: Painting = {
      ...meta,
      width: engine.width,
      height: engine.height,
      image: engine.actions.length ? await engine.layerBlob() : null,
      actions: [...engine.actions],
      drawings: [...engine.drawings],
      updatedAt: Date.now(),
    };
    const keptAt = versionRef.current;
    await paintingStorage.save(projectId, painting);
    setPaintings(await paintingStorage.list(projectId));
    setSavedVersion(keptAt);
  }, [engine, meta, projectId, surface]);

  // Saved a moment after every change, so a closed tab loses nothing.
  useEffect(() => {
    versionRef.current = version;
    if (!meta || version === 0 || surface !== 'picture') return;
    const timer = window.setTimeout(() => void saveNow(), 700);
    return () => window.clearTimeout(timer);
  }, [version, meta, saveNow, surface]);
  const saved = savedVersion >= version;

  const step = useCallback(
    (direction: 'undo' | 'redo') => {
      if (!engine) return;
      const done = direction === 'undo' ? engine.undo() : engine.redo();
      announce(
        t(
          done
            ? direction === 'undo'
              ? 'sketch.undone'
              : 'sketch.redone'
            : direction === 'undo'
              ? 'sketch.nothingToUndo'
              : 'sketch.nothingToRedo',
        ),
      );
    },
    [engine, t],
  );

  const paste = useCallback(
    async (file: Blob, message: string) => {
      const picture = await pictureOf(file);
      if (!engine || !picture) {
        announce(t('paint.pasteFailed'));
        return;
      }
      setOptions((current) => ({ ...current, tool: 'select' }));
      engine.pastePicture(picture, picture.width, picture.height);
      announce(message);
    },
    [engine, t],
  );

  const pieceAction = useCallback(
    async (action: FloatingAction) => {
      if (!engine) return;
      if (action === 'copy' || action === 'cut') {
        const blob = await engine.floatingBlob();
        clipboard.current = blob;
        try {
          if (blob && typeof ClipboardItem !== 'undefined') {
            await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
          }
        } catch {
          // The system clipboard may be closed to the page; the studio keeps its own copy.
        }
        if (action === 'cut') engine.deleteFloating();
        announce(t(action === 'cut' ? 'paint.piece.cutDone' : 'paint.piece.copyDone'));
        return;
      }
      const done =
        action === 'place'
          ? engine.commitFloating()
          : action === 'cancel'
            ? engine.cancelFloating()
            : engine.deleteFloating();
      if (done) announce(t(`paint.piece.${action}Done`));
    },
    [engine, t],
  );

  // The keys of the painting anywhere in its mode: undo and redo, copy, cut and paste.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const action = historyShortcut(event);
      if (action) {
        event.preventDefault();
        step(action);
        return;
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        engine?.hasFloating &&
        (event.code === 'KeyC' || event.code === 'KeyX')
      ) {
        event.preventDefault();
        void pieceAction(event.code === 'KeyC' ? 'copy' : 'cut');
      }
    };
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      const file = [...(event.clipboardData?.items ?? [])]
        .find((item) => item.type.startsWith('image/'))
        ?.getAsFile();
      const picture = file ?? clipboard.current;
      if (!picture) return;
      event.preventDefault();
      void paste(picture, t('paint.pasted'));
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [engine, paste, pieceAction, step, t]);

  const summary = useMemo(() => summarize(state?.actions ?? []), [state]);
  const width = state?.width ?? defaultPreset.width;
  const height = state?.height ?? defaultPreset.height;
  const sections = useMemo(() => (page ? drawableSections(page) : []), [page]);
  const sectionIds = useMemo(() => sections.map((section) => section.id), [sections]);
  const drawnSections = sections.filter((section) => section.props.drawing).length;
  const drawnThings = state?.drawings.length
    ? t('paint.drawings.list', {
        list: state.drawings.map((drawing) => drawing.name).join(', '),
      })
    : '';
  const description = onSite
    ? [
        t('paint.site.describe', { count: sections.length }),
        drawnSections ? t('paint.site.describeDrawn', { count: drawnSections }) : '',
        describeMarks(t, summary) ?? t('paint.site.noMarks'),
        drawnThings,
      ]
        .filter(Boolean)
        .join(' ')
    : meta
      ? [describePainting(t, summary, { width, height, background: meta.background }), drawnThings]
          .filter(Boolean)
          .join(' ')
      : '';

  /** Which section of the page a point of the painting is in, in words. */
  const placeOf = useCallback(
    (point: Point) => {
      const band = site.sectionAt(point.y);
      if (!band) return t('paint.site.whereOutside');
      const index = sections.findIndex((section) => section.id === band.id);
      const name = sections[index] ? sectionTitle(sections[index]) : null;
      return name
        ? t('paint.site.where', { name })
        : t('paint.site.whereNumber', { count: index + 1 });
    },
    [site, sections, t],
  );

  // The picture block the painting goes into: the one it went into before, else the selected one.
  const target = useMemo(() => {
    if (!page) return null;
    for (const id of [meta?.placed?.blockId, selectedId]) {
      const found = id ? findBlock(page, id) : undefined;
      if (found?.block.type === 'image') return found.block;
    }
    return null;
  }, [page, meta, selectedId]);

  // The painting as a file for the site: transparent where it has no background.
  const transparent = meta?.background === 'transparent';
  const pictureForSite = useCallback(
    () =>
      engine?.toBlob(transparent ? 'image/png' : 'image/webp', !transparent) ??
      Promise.resolve(null),
    [engine, transparent],
  );

  if (!engine) {
    return (
      <main id={mainContentId} tabIndex={-1} className="paint-missing">
        <p role="status">{t('paint.noCanvas')}</p>
      </main>
    );
  }

  const switchTo = async (next: () => Promise<void> | void) => {
    await saveNow();
    await next();
  };

  /** Over the site, or a picture of its own: what was drawn on the one left is kept first. */
  const changeSurface = async (next: Surface) => {
    if (next === surface) return;
    writeStorage(safeLocalStorage(), surfaceKey(projectId), next);
    if (next === 'site') {
      await saveNow();
      setSurface('site');
      announce(t('paint.site.toSite'));
      return;
    }
    if (site.dirty && !(await site.save())) return;
    setSurface('picture');
    const painting = meta ? await paintingStorage.load(projectId, meta.id) : null;
    const image = painting?.image ? await pictureOf(painting.image) : null;
    const shape = painting ?? meta ?? freshPainting(t('paint.side.firstName'));
    engine.setBackground(shape.background);
    engine.load(image, painting?.actions ?? [], shape.width, shape.height, painting?.drawings);
    if (!meta) setMeta(shape);
    announce(t('paint.site.toPicture', { name: shape.name || t('paint.side.untitled') }));
  };

  const openPainting = (id: string) =>
    void switchTo(async () => {
      const painting = await paintingStorage.load(projectId, id);
      if (!painting) return;
      const image = painting.image ? await pictureOf(painting.image) : null;
      engine.setBackground(painting.background);
      engine.load(image, painting.actions, painting.width, painting.height, painting.drawings);
      setMeta(entryOf(painting));
      announce(t('paint.side.opened', { name: painting.name || t('paint.side.untitled') }));
    });

  // The list shows the painting that is open even before it was first kept.
  const shown =
    !meta || paintings.some((item) => item.id === meta.id) ? paintings : [meta, ...paintings];

  const newPainting = () =>
    void switchTo(() => {
      const fresh = freshPainting(t('paint.side.newName', { count: shown.length + 1 }));
      engine.setBackground(fresh.background);
      engine.load(null, [], fresh.width, fresh.height);
      setMeta(fresh);
      announce(t('paint.side.started'));
    });

  const extendSite = async () => {
    if (!site.ready || addingSection) return;
    setAddingSection(true);
    try {
      // Upload the current bands before changing their measured layout. A failed upload leaves
      // the painting and the page in place, ready to retry.
      if (site.dirty && !(await site.save())) return;
      const editor = useEditorStore.getState();
      const current = editor.page;
      if (!current) return;
      const footer = current.root.children.findIndex((child) => child.type === 'footer');
      const section = newBlock('section', { props: { height: 'tall' } });
      editor.apply(
        [
          {
            type: 'insert',
            parentId: current.root.id,
            index: footer < 0 ? current.root.children.length : footer,
            block: section,
          },
        ],
        t('paint.extend.siteHistory'),
      );
      // SiteBackdrop reveals a newly selected block after it has been measured in the iframe.
      editor.selectBlock(section.id);
      announce(t('paint.extend.siteDone'));
    } catch {
      announce(t('paint.extend.siteFailed'));
    } finally {
      setAddingSection(false);
    }
  };

  const place = (choice: PlaceChoice) => {
    const { page: current, apply, selectBlock } = useEditorStore.getState();
    if (!current || !meta) return;
    const props = { src: choice.url, alt: choice.alt, decorative: choice.decorative };
    let ops: Operation[];
    let blockId: string;
    if (choice.target === 'selected' && target) {
      blockId = target.id;
      ops = [{ type: 'updateProps', id: blockId, patch: props }];
    } else {
      const block = newBlock('image', { props });
      const at = insertPlace(current, registry, 'image', selectedId);
      if (!at) {
        announce(t('paint.place.nowhere'));
        return;
      }
      blockId = block.id;
      ops = [{ type: 'insert', parentId: at.parentId, index: at.index, block }];
    }
    apply(ops, t('paint.place.historyLabel'));
    selectBlock(blockId);
    setMeta({ ...meta, placed: { url: choice.url, blockId } });
    bump();
    setPlaceOpen(false);
    announce(
      t(choice.target === 'selected' && target ? 'paint.place.updated' : 'paint.place.added'),
    );
  };

  const download = async () => {
    const blob = await engine.toBlob('image/png', !onSite && meta?.background !== 'transparent');
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const name = onSite ? `${siteName} ${page?.title ?? ''}` : meta?.name;
    link.download = `${(name || 'risunka').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'risunka'}.png`;
    link.click();
    URL.revokeObjectURL(url);
    announce(t('paint.side.downloaded'));
  };

  // The site and the painting in words: what the suggested description starts from.
  const placeContext = [siteName, description].filter(Boolean).join('\n');

  const tools = (
    <div className="dock-tools">
      <fieldset className="paint-surface">
        <legend className="visually-hidden">{t('paint.site.surface')}</legend>
        {surfaces.map((choice) => (
          <label key={choice} className="paint-surface__choice">
            <input
              type="radio"
              name={`${surfaceId}-surface`}
              value={choice}
              checked={surface === choice}
              disabled={choice === 'site' && sections.length === 0}
              onChange={() => void changeSurface(choice)}
            />
            <span>{t(choice === 'site' ? 'paint.site.onSite' : 'paint.site.onPicture')}</span>
          </label>
        ))}
        {sections.length === 0 && <p className="paint-side__help">{t('paint.site.noSections')}</p>}
      </fieldset>
      {onSite && (
        <SiteSide
          ready={site.ready}
          dirty={site.dirty}
          saveState={site.saveState}
          outside={site.outside}
          onSave={() => void site.save()}
          onDownload={() => void download()}
        />
      )}
      <PaintTools
        options={options}
        onOptions={(change) => setOptions((current) => ({ ...current, ...change }))}
        fontChoice={fontChoice}
        onFontChoice={(choice) => {
          setFontChoice(choice);
          setOptions((current) => ({ ...current, font: fontFamilies[choice] }));
        }}
        siteColors={siteColors}
        canUndo={state?.canUndo ?? false}
        canRedo={state?.canRedo ?? false}
        onUndo={() => step('undo')}
        onRedo={() => step('redo')}
        zoom={zoom}
        onZoom={setZoom}
        canClear={engine.hasPaint}
        onClear={() => setConfirmClear(true)}
      />
      <DrawingsList
        engine={engine}
        drawings={state?.drawings ?? []}
        selectedId={state?.selectedDrawing ?? null}
      />
      <details className="paint-keys">
        <summary>{t('paint.keys.title')}</summary>
        <p id={keysId}>{t('paint.keys.help')}</p>
      </details>
      {!onSite && meta && (
        <PaintSide
          name={meta.name}
          onName={(name) => {
            setMeta({ ...meta, name });
            bump();
          }}
          width={width}
          height={height}
          onSize={(nextWidth, nextHeight) => {
            engine.resize(nextWidth, nextHeight);
            setMeta({ ...meta, width: nextWidth, height: nextHeight });
            announce(t('paint.side.resized', { width: nextWidth, height: nextHeight }));
          }}
          background={meta.background}
          onBackground={(background) => {
            engine.setBackground(background);
            setMeta({ ...meta, background });
            bump();
          }}
          placedUrl={meta.placed?.url ?? null}
          canPlace={(state?.actions.length ?? 0) > 0}
          onPlace={() => {
            engine.commitFloating();
            setPlaceRound((round) => round + 1);
            setPlaceOpen(true);
          }}
          onImport={(file) => void paste(file, t('paint.imported'))}
          onDownload={() => void download()}
          paintings={shown}
          currentId={meta.id}
          onOpen={openPainting}
          onNew={newPainting}
          onRemove={(id) => setRemoving(paintings.find((item) => item.id === id) ?? null)}
        />
      )}
    </div>
  );

  // Painting with the hand, the voice and the swarm: the "Ръка и глас" section beside the site.
  const liveSection = (
    <LiveSection
      options={options}
      onOptions={(change) => setOptions((current) => ({ ...current, ...change }))}
      onColourSaid={(colour) => commands.run({ kind: 'colour', colour })}
      live={live}
      camera={
        <LivePanel tool={options.tool} live={live}>
          {/* The camera's picture: a mirror for the eyes only (the panel says what it sees). */}
          <div className="paint-live__camera" hidden={live.camera !== 'on'}>
            <video
              ref={videoRef}
              className="paint-live__video"
              aria-hidden="true"
              muted
              playsInline
            />
            {/* The hand the camera sees, drawn over its picture. */}
            <canvas ref={handRef} className="paint-live__hand" aria-hidden="true" />
          </div>
        </LivePanel>
      }
      more={<LiveMore tool={options.tool} live={live} />}
    />
  );

  return (
    <>
      {/* The tools go into the "Рисунка" section beside the site, the live ones into theirs. */}
      {slot && createPortal(tools, slot)}
      {liveSlot && createPortal(liveSection, liveSlot)}

      <main
        id={mainContentId}
        tabIndex={-1}
        aria-labelledby={canvasHeadingId}
        className="paint-desk"
      >
        <h2 id={canvasHeadingId} className="visually-hidden">
          {t('paint.surface')}
        </h2>
        <PaintStage
          engine={engine}
          width={width}
          height={height}
          zoom={zoom}
          floating={floating}
          descriptionId={descriptionId}
          keysId={keysId}
          onFloatingAction={(action) => void pieceAction(action)}
          onAnnounce={announce}
          fit={onSite ? 'width' : 'whole'}
          busy={onSite && (!site.ready || together?.loading)}
          placeOf={onSite ? placeOf : undefined}
          // A picture of its own grows downwards with "+" at its end; over the site the painting
          // is as tall as the site.
          onExtend={
            onSite
              ? () => void extendSite()
              : meta && engine
                ? () => {
                    const next = extendedHeight(height);
                    engine.resize(width, next);
                    setMeta({ ...meta, width, height: next });
                    announce(t('paint.extend.done', { height: next }));
                  }
                : undefined
          }
          extendLabel={onSite ? t('paint.extend.siteButton') : undefined}
          extendBusy={addingSection}
          extendLimit={!onSite && height >= maxSide}
          overlay={
            together && onSite
              ? (scale) => (
                  <LiveSketchers
                    sketchers={together.pointers}
                    scale={scale}
                    width={width}
                    height={height}
                  />
                )
              : undefined
          }
          backdrop={
            onSite && page && siteData
              ? (scale) => (
                  <SiteBackdrop
                    page={page}
                    site={siteData}
                    scale={scale}
                    blockIds={sectionIds}
                    revealId={selectedId}
                    onLayout={site.onLayout}
                  />
                )
              : undefined
          }
        />
        <div className="sketch-status">
          <p id={descriptionId} className="sketch-summary">
            {description}
          </p>
          {!onSite && (
            <p className="sketch-saved" data-saved={saved}>
              {t(saved ? 'sketch.saved' : 'sketch.saving')}
            </p>
          )}
        </div>
      </main>

      <TextDialog
        open={textPoint !== null}
        onClose={() => setTextPoint(null)}
        onWrite={(text) => {
          if (textPoint && engine.writeText(textPoint, text))
            announce(t('paint.text.written', { text: text.trim() }));
          setTextPoint(null);
        }}
      />
      <PlaceDialog
        key={placeRound}
        open={placeOpen}
        projectId={projectId}
        selectedImage={target ? pictureName(target, i18n.language) : null}
        context={placeContext}
        picture={pictureForSite}
        onPlace={place}
        onClose={() => setPlaceOpen(false)}
      />
      <ConfirmDialog
        open={confirmClear}
        title={t(together && onSite ? 'rooms.paint.clearTitle' : 'paint.clear.title')}
        description={t(together && onSite ? 'rooms.paint.clearText' : 'paint.clear.text')}
        confirmLabel={t('paint.clear.confirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          setConfirmClear(false);
          engine.clear();
          announce(t('paint.clear.done'));
        }}
        onCancel={() => setConfirmClear(false)}
      />
      <ConfirmDialog
        open={removing !== null}
        title={t('paint.side.removeTitle')}
        description={t('paint.side.removeText', {
          name: removing?.name || t('paint.side.untitled'),
        })}
        confirmLabel={t('paint.side.removeConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          const gone = removing;
          setRemoving(null);
          if (!gone) return;
          void (async () => {
            await paintingStorage.remove(projectId, gone.id);
            const rest = await paintingStorage.list(projectId);
            setPaintings(rest);
            announce(t('paint.side.removed', { name: gone.name || t('paint.side.untitled') }));
            if (gone.id === meta?.id) {
              const fresh = freshPainting(t('paint.side.newName', { count: rest.length + 1 }));
              engine.setBackground(fresh.background);
              engine.load(null, [], fresh.width, fresh.height);
              setMeta(fresh);
            }
          })();
        }}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}
