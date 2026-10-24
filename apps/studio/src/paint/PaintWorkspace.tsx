import { announce } from '@ssb/a11y';
import { newBlock, registry } from '@ssb/blocks';
import { canvasPresets, type Point, summarize } from '@ssb/paint';
import { type Block, findBlock, type Operation } from '@ssb/schema';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '../components/ConfirmDialog';
import { mainContentId } from '../components/SkipLink';
import { blockName } from '../editor/blockLabels';
import { useEditorStore } from '../editor/editorStore';
import { insertPlace } from '../editor/library/insertPlace';
import { historyShortcut } from '../editor/useHistory';
import { LivePanel } from './live/LivePanel';
import { useLiveTools } from './live/useLiveTools';
import { liveTools, PaintEngine, type PaintOptions, type PaintState } from './PaintEngine';
import { fontFamilies, type FontChoice } from './paintFonts';
import {
  entryOf,
  newPaintingId,
  type Painting,
  type PaintingEntry,
  paintingStorage,
} from './paintingStorage';
import { PaintSide } from './PaintSide';
import { type FloatingAction, PaintStage } from './PaintStage';
import { describePainting } from './paintTexts';
import { PaintTools } from './PaintTools';
import { type PlaceChoice, PlaceDialog } from './PlaceDialog';
import { TextDialog } from './TextDialog';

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

/**
 * The paint mode of the editor: paint pictures for the site with a full toolbar – seven
 * brushes, five lines, nine shapes, a burst, a bucket, text, selection, an eyedropper and an
 * eraser – with the mouse, a finger, a pen or the keyboard, then put them on the page as
 * pictures with a description. The project's paintings are kept in this browser.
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
  const clipboard = useRef<Blob | null>(null);
  const versionRef = useRef(0);
  const siteColors = useSiteColors();
  const page = useEditorStore((editor) => editor.page);
  const selectedId = useEditorStore((editor) => editor.selectedBlockId);
  const descriptionId = useId();
  const keysId = useId();
  const toolsHeadingId = useId();
  const sideHeadingId = useId();
  const canvasHeadingId = useId();

  const [engine] = useState<PaintEngine | null>(() => {
    try {
      return new PaintEngine(defaultPreset.width, defaultPreset.height, '#ffffff', initialOptions, {
        change: (next) => {
          setState(next);
          setVersion((count) => count + 1);
        },
        pick: (color) => {
          setOptions((current) => ({ ...current, paint: { ...current.paint, color } }));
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

  useEffect(() => () => engine?.destroy(), [engine]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const live = useLiveTools(engine, options.tool, videoRef);
  const liveInUse =
    liveTools.has(options.tool) || live.camera !== 'off' || live.microphone !== 'off';

  // Open the project's latest painting, or start one.
  useEffect(() => {
    if (!engine) return;
    let cancelled = false;
    void (async () => {
      const list = await paintingStorage.list(projectId);
      const latest = list[0] ? await paintingStorage.load(projectId, list[0].id) : null;
      if (cancelled) return;
      if (latest) {
        const image = latest.image ? await pictureOf(latest.image) : null;
        if (cancelled) return;
        engine.setBackground(latest.background);
        engine.load(image, latest.actions, latest.width, latest.height);
        setMeta(entryOf(latest));
      } else {
        const first = freshPainting(t('paint.side.firstName'));
        engine.load(null, [], first.width, first.height);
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

  /** Keeps the painting in the browser now. */
  const saveNow = useCallback(async () => {
    if (!engine || !meta) return;
    const painting: Painting = {
      ...meta,
      width: engine.width,
      height: engine.height,
      image: engine.actions.length ? await engine.layerBlob() : null,
      actions: [...engine.actions],
      updatedAt: Date.now(),
    };
    const keptAt = versionRef.current;
    await paintingStorage.save(projectId, painting);
    setPaintings(await paintingStorage.list(projectId));
    setSavedVersion(keptAt);
  }, [engine, meta, projectId]);

  // Saved a moment after every change, so a closed tab loses nothing.
  useEffect(() => {
    versionRef.current = version;
    if (!meta || version === 0) return;
    const timer = window.setTimeout(() => void saveNow(), 700);
    return () => window.clearTimeout(timer);
  }, [version, meta, saveNow]);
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
  const description = meta
    ? describePainting(t, summary, { width, height, background: meta.background })
    : '';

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
      <main id={mainContentId} tabIndex={-1} className="editor__workspace paint-missing">
        <p role="status">{t('paint.noCanvas')}</p>
      </main>
    );
  }

  const switchTo = async (next: () => Promise<void> | void) => {
    await saveNow();
    await next();
  };

  const openPainting = (id: string) =>
    void switchTo(async () => {
      const painting = await paintingStorage.load(projectId, id);
      if (!painting) return;
      const image = painting.image ? await pictureOf(painting.image) : null;
      engine.setBackground(painting.background);
      engine.load(image, painting.actions, painting.width, painting.height);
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
    setVersion((count) => count + 1);
    setPlaceOpen(false);
    announce(
      t(choice.target === 'selected' && target ? 'paint.place.updated' : 'paint.place.added'),
    );
  };

  const download = async () => {
    const blob = await engine.toBlob('image/png', meta?.background !== 'transparent');
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(meta?.name || 'risunka').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'risunka'}.png`;
    link.click();
    URL.revokeObjectURL(url);
    announce(t('paint.side.downloaded'));
  };

  // The site and the painting in words: what the suggested description starts from.
  const placeContext = [siteName, description].filter(Boolean).join('\n');

  return (
    <div className="editor__workspace editor__workspace--paint">
      <aside aria-labelledby={toolsHeadingId} className="editor-panel editor-panel--tools">
        <h2 id={toolsHeadingId} className="editor-panel__title">
          {t('sketch.panels.tools')}
        </h2>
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
          canClear={(state?.actions.length ?? 0) > 0}
          onClear={() => setConfirmClear(true)}
          live={
            liveInUse && (
              <LivePanel tool={options.tool} live={live}>
                {/* The camera's picture: a mirror for the eyes only (the panel says what it sees). */}
                <video
                  ref={videoRef}
                  className="paint-live__video"
                  hidden={live.camera !== 'on'}
                  aria-hidden="true"
                  muted
                  playsInline
                />
              </LivePanel>
            )
          }
        />
        <details className="paint-keys">
          <summary>{t('paint.keys.title')}</summary>
          <p id={keysId}>{t('paint.keys.help')}</p>
        </details>
      </aside>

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
        />
        <div className="sketch-status">
          <p id={descriptionId} className="sketch-summary">
            {description}
          </p>
          <p className="sketch-saved" data-saved={saved}>
            {t(saved ? 'sketch.saved' : 'sketch.saving')}
          </p>
        </div>
      </main>

      <aside aria-labelledby={sideHeadingId} className="editor-panel editor-panel--paint-side">
        <h2 id={sideHeadingId} className="editor-panel__title">
          {t('paint.side.title')}
        </h2>
        {meta && (
          <PaintSide
            name={meta.name}
            onName={(name) => {
              setMeta({ ...meta, name });
              setVersion((count) => count + 1);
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
              setVersion((count) => count + 1);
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
      </aside>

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
        title={t('paint.clear.title')}
        description={t('paint.clear.text')}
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
    </div>
  );
}
