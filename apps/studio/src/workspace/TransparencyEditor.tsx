import type { Drawing } from '@ssb/paint';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useModal } from '../blog/useModal';
import { usePaintBridge } from '../paint/drawings/paintBridge';
import { artworkMatches, artworkScope } from './artworkScope';
import { alphaBrush } from './alphaBrush';

export async function imagePixels(url: string): Promise<ImageData> {
  const image = new Image();
  image.src = url;
  await image.decode();
  if (image.naturalWidth > 2048 || image.naturalHeight > 2048) throw new Error('Image too large');
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
export function TransparencyButton({ drawing }: { drawing: Drawing }) {
  const { t } = useTranslation('workspace');
  const [open, setOpen] = useState(false);
  if (!drawing.image) return null;
  return (
    <>
      <button className="button button--small" type="button" onClick={() => setOpen(true)}>
        {t('alphaTitle')}
      </button>
      {open && <TransparencyEditor drawing={drawing} close={() => setOpen(false)} />}
    </>
  );
}
function TransparencyEditor({ drawing, close }: { drawing: Drawing; close(): void }) {
  const { t } = useTranslation('workspace');
  const dialog = useRef<HTMLDialogElement>(null);
  useModal(dialog, 'button');
  const canvas = useRef<HTMLCanvasElement>(null);
  const data = useRef<{
    current: ImageData;
    original: ImageData;
    initial: Uint8ClampedArray;
    undo: Uint8ClampedArray[];
    last: [number, number] | null;
  } | null>(null);
  const [baseline] = useState(() => artworkScope(drawing, [0, 0, 100, 100]));
  const [ready, setReady] = useState(false),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0);
  const [restore, setRestore] = useState(false),
    [size, setSize] = useState(20),
    [zoom, setZoom] = useState(100);
  const [point, setPoint] = useState<[number, number]>([0, 0]);
  const [dimensions, setDimensions] = useState([2048, 2048]);
  useEffect(() => {
    let active = true;
    void Promise.all([
      imagePixels(drawing.image!.dataUrl),
      imagePixels(drawing.image!.sourceDataUrl ?? drawing.image!.dataUrl),
    ])
      .then(([current, original]) => {
        if (!active) return;
        if (current.width !== original.width || current.height !== original.height)
          throw new Error('Dimensions differ');
        data.current = { current, original, initial: current.data.slice(), undo: [], last: null };
        setDimensions([current.width, current.height]);
        const sheet = canvas.current!;
        sheet.width = current.width;
        sheet.height = current.height;
        sheet.getContext('2d')!.putImageData(current, 0, 0);
        setReady(true);
      })
      .catch(() => {
        if (active) setError(t('error'));
      });
    return () => {
      active = false;
    };
  }, [drawing, t]);
  const redraw = () => {
    if (data.current) canvas.current!.getContext('2d')!.putImageData(data.current.current, 0, 0);
    setRevision((value) => value + 1);
  };
  const remember = () => {
    const state = data.current!;
    state.undo.push(state.current.data.slice());
    if (state.undo.length > 10) state.undo.shift();
  };
  const paint = (next: [number, number]) => {
    const state = data.current!;
    alphaBrush(
      state.current.data,
      state.original.data,
      state.current.width,
      state.current.height,
      state.last ?? next,
      next,
      size / 2,
      restore,
    );
    state.last = next;
    redraw();
  };
  return (
    <dialog
      ref={dialog}
      className="dialog alpha-editor"
      aria-labelledby="alpha-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id="alpha-title">{t('alphaTitle')}</h2>
      <p>{t(drawing.image!.sourceDataUrl ? 'alphaHint' : 'alphaLegacy')}</p>
      {error && <p role="alert">{error}</p>}
      <div className="workspace-tabs">
        <button
          type="button"
          className="button"
          aria-pressed={!restore}
          onClick={() => setRestore(false)}
        >
          {t('erase')}
        </button>
        <button
          type="button"
          className="button"
          aria-pressed={restore}
          onClick={() => setRestore(true)}
        >
          {t('restorePixels')}
        </button>
        <label>
          {t('brushSize')}
          <input
            type="range"
            min="1"
            max="200"
            value={size}
            onChange={(event) => setSize(Number(event.target.value))}
          />
          {size}
        </label>
        <label>
          {t('zoom')}
          <input
            type="range"
            min="25"
            max="300"
            step="25"
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
          />
          {zoom}%
        </label>
      </div>
      {/* eslint-disable jsx-a11y/no-noninteractive-tabindex -- The scrollable image region needs keyboard focus for arrow-key scrolling (WCAG 2.1.1). */}
      <div
        className="alpha-editor__viewport"
        tabIndex={0}
        role="region"
        aria-label={t('alphaCanvas')}
      >
        {/* eslint-enable jsx-a11y/no-noninteractive-tabindex */}
        <canvas
          ref={canvas}
          style={{ width: `${zoom}%`, maxWidth: 'none', touchAction: 'none' }}
          aria-label={t('alphaCanvas')}
          onPointerDown={(event) => {
            if (!ready) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            remember();
            data.current!.last = null;
            const box = event.currentTarget.getBoundingClientRect();
            paint([
              ((event.clientX - box.left) / box.width) * event.currentTarget.width,
              ((event.clientY - box.top) / box.height) * event.currentTarget.height,
            ]);
          }}
          onPointerMove={(event) => {
            if (!data.current?.last) return;
            const box = event.currentTarget.getBoundingClientRect();
            paint([
              ((event.clientX - box.left) / box.width) * event.currentTarget.width,
              ((event.clientY - box.top) / box.height) * event.currentTarget.height,
            ]);
          }}
          onPointerUp={() => {
            if (data.current) data.current.last = null;
          }}
          onPointerCancel={() => {
            if (data.current) data.current.last = null;
          }}
        />
      </div>
      <fieldset disabled={!ready}>
        <legend>{t('keyboardBrush')}</legend>
        <label>
          {t('pixelX')}
          <input
            type="number"
            min="0"
            max={dimensions[0]}
            value={point[0]}
            onChange={(event) => setPoint([Number(event.target.value), point[1]])}
          />
        </label>
        <label>
          {t('pixelY')}
          <input
            type="number"
            min="0"
            max={dimensions[1]}
            value={point[1]}
            onChange={(event) => setPoint([point[0], Number(event.target.value)])}
          />
        </label>
        <button
          type="button"
          className="button"
          onClick={() => {
            remember();
            data.current!.last = null;
            paint(point);
            data.current!.last = null;
          }}
        >
          {t('paintPoint')}
        </button>
      </fieldset>
      <label>
        {t('loadOriginal')}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={!ready}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const url = URL.createObjectURL(file);
            void imagePixels(url)
              .then((original) => {
                const state = data.current!;
                if (
                  original.width !== state.current.width ||
                  original.height !== state.current.height
                )
                  throw new Error('Dimensions differ');
                state.original = original;
                setError('');
              })
              .catch(() => setError(t('sameDimensions')))
              .finally(() => URL.revokeObjectURL(url));
          }}
        />
      </label>
      <div className="dialog__actions" data-revision={revision}>
        <button
          type="button"
          className="button"
          disabled={!ready}
          onClick={() => {
            const state = data.current!;
            const previous = state.undo.pop();
            if (previous) state.current.data.set(previous);
            redraw();
          }}
        >
          {t('undoAlpha')}
        </button>
        <button
          type="button"
          className="button"
          disabled={!ready}
          onClick={() => {
            remember();
            data.current!.current.data.set(data.current!.initial);
            redraw();
          }}
        >
          {t('resetAlpha')}
        </button>
        <button
          type="button"
          className="button button--primary"
          disabled={!ready}
          onClick={() => {
            void (async () => {
              const engine = usePaintBridge.getState().engine;
              if (!engine || !artworkMatches(engine.drawings, baseline))
                throw new Error('Stale image');
              const dataUrl = canvas.current!.toDataURL('image/png');
              if (dataUrl.length > 6_000_000) throw new Error('Image too large');
              const source = document.createElement('canvas');
              source.width = data.current!.original.width;
              source.height = data.current!.original.height;
              source.getContext('2d')!.putImageData(data.current!.original, 0, 0);
              const image = {
                ...drawing.image!,
                dataUrl,
                sourceDataUrl: source.toDataURL('image/png'),
                background: 'transparent' as const,
              };
              if (image.sourceDataUrl.length > 6_000_000) throw new Error('Image too large');
              await engine.prepareDrawingImage({ image });
              if (!dialog.current?.open) return;
              if (!artworkMatches(engine.drawings, baseline)) throw new Error('Stale image');
              engine.changeDrawing(drawing.id, (item) => ({ ...item, image }));
              close();
            })().catch(() => setError(t('error')));
          }}
        >
          {t('apply')}
        </button>
        <button type="button" className="button" onClick={close}>
          {t('cancel')}
        </button>
      </div>
    </dialog>
  );
}
