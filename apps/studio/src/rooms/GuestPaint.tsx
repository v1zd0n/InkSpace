import { announce } from '@ssb/a11y';
import { type Point, summarize } from '@ssb/paint';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '../components/ConfirmDialog';
import { historyShortcut } from '../editor/useHistory';
import type { WheelChoice } from '../paint/live/colourWheel';
import { deskColours } from '../paint/live/liveDriver';
import { LiveMore, LivePanel } from '../paint/live/LivePanel';
import { useLiveTools } from '../paint/live/useLiveTools';
import { usePaintCommands } from '../paint/voice/usePaintCommands';
import { liveTools, PaintEngine, type PaintOptions, type PaintState } from '../paint/PaintEngine';
import { fontFamilies, type FontChoice } from '../paint/paintFonts';
import { type FloatingAction, PaintStage } from '../paint/PaintStage';
import { describeMarks } from '../paint/paintTexts';
import { PaintTools } from '../paint/PaintTools';
import { SiteBackdrop, type SiteLayout } from '../paint/site/SiteBackdrop';
import { siteCanvasWidth } from '../paint/site/siteDrawing';
import { TextDialog } from '../paint/TextDialog';
import { LiveSketchers } from './LiveSketchers';
import { usePaintRoom } from './paintSync';
import { roomCopy } from './roomCopy';
import { useRoom } from './roomSession';

const startOptions: PaintOptions = {
  tool: 'brush',
  brush: 'brush',
  line: 'straight',
  shape: 'circle',
  filled: false,
  paint: { color: '#1d6fb8', size: 12, opacity: 1 },
  symmetry: false,
  font: fontFamilies.hand,
};

/**
 * The shared painting over the owner's page, with the editor's tools and a PNG download.
 */
export function GuestPaint({ readOnly = false }: { readOnly?: boolean }) {
  const { t } = useTranslation();
  const room = useRoom((state) => state.room);
  const copy = useMemo(() => (room ? roomCopy(room) : null), [room]);
  const [options, setOptions] = useState(startOptions);
  const [fontChoice, setFontChoice] = useState<FontChoice>('hand');
  const [state, setState] = useState<PaintState | null>(null);
  const [floating, setFloating] = useState(false);
  const [textPoint, setTextPoint] = useState<Point | null>(null);
  const [zoom, setZoom] = useState(1);
  const [confirmClear, setConfirmClear] = useState(false);
  // Painted on once the page under it is measured (at once without a page).
  const [measured, setMeasured] = useState(false);
  const clipboard = useRef<Blob | null>(null);
  const headingId = useId();
  const descriptionId = useId();
  const keysId = useId();

  const [engine] = useState<PaintEngine | null>(() => {
    try {
      return new PaintEngine(
        siteCanvasWidth,
        useRoom.getState().room?.height ?? 2000,
        'transparent',
        startOptions,
        {
          change: setState,
          pick: (color) => {
            setOptions((current) => ({
              ...current,
              tool: 'brush',
              paint: { ...current.paint, color },
            }));
            announce(t('paint.picked', { color }));
          },
          askText: setTextPoint,
          floating: setFloating,
        },
      );
    } catch {
      return null;
    }
  });
  useEffect(() => {
    engine?.setOverSite(Boolean(copy));
  }, [engine, copy]);
  useEffect(() => () => engine?.destroy(), [engine]);
  useEffect(() => {
    engine?.setOptions(options);
  }, [engine, options]);

  const onLayout = useCallback(
    (layout: SiteLayout) => {
      if (!engine) return;
      const height = Math.max(1, Math.ceil(layout.height));
      if (engine.height !== height) engine.resize(siteCanvasWidth, height);
      setMeasured(true);
    },
    [engine],
  );
  const ready = measured || !copy;
  const together = usePaintRoom({ engine, ready, mine: 'room' });

  const videoRef = useRef<HTMLVideoElement>(null);
  const handRef = useRef<HTMLCanvasElement>(null);
  const siteColors = useMemo(() => {
    const colors = copy?.site.tokens.colors as Record<string, unknown> | undefined;
    return colors
      ? Object.values(colors).filter(
          (value): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value),
        )
      : [];
  }, [copy]);
  // The hand's wheel of colours: the site's first, then the desk's; a choice is a paint command.
  const choose = useRef<(choice: WheelChoice) => void>(() => undefined);
  const live = useLiveTools(engine, options.tool, videoRef, handRef, {
    enabled: !readOnly,
    colours: [...siteColors, ...deskColours],
    onChoice: (choice) => choose.current(choice),
  });
  const commands = usePaintCommands(options, setOptions, live);
  useEffect(() => {
    choose.current = commands.choose;
  }, [commands.choose]);
  const liveInUse =
    liveTools.has(options.tool) || live.camera !== 'off' || live.microphone !== 'off';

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

  useEffect(() => {
    if (readOnly) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const action = historyShortcut(event);
      if (!action) return;
      event.preventDefault();
      step(action);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readOnly, step]);

  const pieceAction = async (action: FloatingAction) => {
    if (!engine) return;
    if (action === 'copy' || action === 'cut') {
      clipboard.current = await engine.floatingBlob();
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
  };

  const blockIds = useMemo(() => copy?.page.root.children.map((block) => block.id) ?? [], [copy]);
  const summary = useMemo(() => summarize(state?.actions ?? []), [state]);

  if (!engine) return <p role="status">{t('paint.noCanvas')}</p>;
  const width = state?.width ?? engine.width;
  const height = state?.height ?? engine.height;

  const download = async () => {
    const blob = await engine.toBlob('image/png', false);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(room?.title ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'risunka'}.png`;
    link.click();
    URL.revokeObjectURL(url);
    announce(t('paint.side.downloaded'));
  };

  return (
    <section className="guest-sketch" aria-labelledby={headingId}>
      <h2 id={headingId}>{t('rooms.page.paint')}</h2>
      <div className="guest-sketch__body">
        <div className="dock-tools guest-sketch__tools">
          {!readOnly && (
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
              live={
                liveInUse && (
                  <>
                    <LivePanel tool={options.tool} live={live}>
                      <div className="paint-live__camera" hidden={live.camera !== 'on'}>
                        <video
                          ref={videoRef}
                          className="paint-live__video"
                          aria-hidden="true"
                          muted
                          playsInline
                        />
                        <canvas ref={handRef} className="paint-live__hand" aria-hidden="true" />
                      </div>
                    </LivePanel>
                    <LiveMore tool={options.tool} live={live} />
                  </>
                )
              }
            />
          )}
          {!readOnly && (
            <details className="paint-keys">
              <summary>{t('paint.keys.title')}</summary>
              <p id={keysId}>{t('paint.keys.help')}</p>
            </details>
          )}
          <button type="button" className="button" onClick={() => void download()}>
            {t('rooms.page.download')}
          </button>
        </div>
        <div className="paint-desk guest-sketch__desk">
          {!copy && <p className="together-note">{t('rooms.page.noPage')}</p>}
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
            fit="width"
            busy={!ready || together?.loading}
            readOnly={readOnly}
            backdrop={
              copy
                ? (scale) => (
                    <SiteBackdrop
                      page={copy.page}
                      site={copy.site}
                      scale={scale}
                      blockIds={blockIds}
                      onLayout={onLayout}
                    />
                  )
                : undefined
            }
            overlay={
              together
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
          />
          <div className="sketch-status">
            <p id={descriptionId} className="sketch-summary">
              {describeMarks(t, summary) ?? t('paint.site.noMarks')}
            </p>
          </div>
        </div>
      </div>
      <TextDialog
        open={!readOnly && textPoint !== null}
        onClose={() => setTextPoint(null)}
        onWrite={(text) => {
          if (textPoint && engine.writeText(textPoint, text)) {
            announce(t('paint.text.written', { text: text.trim() }));
          }
          setTextPoint(null);
        }}
      />
      <ConfirmDialog
        open={!readOnly && confirmClear}
        title={t('rooms.paint.clearTitle')}
        description={t('rooms.paint.clearText')}
        confirmLabel={t('paint.clear.confirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          setConfirmClear(false);
          engine.clear();
          announce(t('paint.clear.done'));
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </section>
  );
}
