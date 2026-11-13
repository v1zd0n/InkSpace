import type { Drawing } from '@ssb/paint';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useModal } from '../blog/useModal';
import { useAssistantStore } from '../editor/assistant/assistantStore';
import { usePaintBridge } from '../paint/drawings/paintBridge';
import { artworkMatches, artworkScope, type EditRegion, useArtworkScope } from './artworkScope';
const regionKeys = ['regionX', 'regionY', 'regionWidth', 'regionHeight'] as const;

export function ArtworkEditButton({ drawing }: { drawing: Drawing }) {
  const { t } = useTranslation('workspace');
  const [open, setOpen] = useState(false);
  if (!drawing.image) return null;
  return (
    <>
      <button type="button" className="button button--small" onClick={() => setOpen(true)}>
        {t('editArtwork')}
      </button>
      {open && <ArtworkEditDialog drawing={drawing} close={() => setOpen(false)} />}
    </>
  );
}

function ArtworkEditDialog({ drawing, close }: { drawing: Drawing; close(): void }) {
  const { t } = useTranslation('workspace');
  const ref = useRef<HTMLDialogElement>(null);
  useModal(ref, 'textarea');
  const [original] = useState(drawing);
  const [region, setRegion] = useState<EditRegion>([0, 0, 100, 100]);
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState(false);
  const start = useRef<[number, number] | null>(null);
  return (
    <dialog
      ref={ref}
      className="dialog artwork-edit"
      aria-labelledby="artwork-edit-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id="artwork-edit-title">{t('editArtwork')}</h2>
      <p>{t('regionHint')}</p>
      <div
        className="artwork-edit__image"
        role="img"
        aria-label={t('regionPreview')}
        onPointerDown={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          start.current = [
            ((event.clientX - box.left) / box.width) * 100,
            ((event.clientY - box.top) / box.height) * 100,
          ];
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!start.current) return;
          const box = event.currentTarget.getBoundingClientRect();
          const x = Math.max(0, Math.min(100, ((event.clientX - box.left) / box.width) * 100));
          const y = Math.max(0, Math.min(100, ((event.clientY - box.top) / box.height) * 100));
          const left = Math.floor(Math.min(x, start.current[0])),
            top = Math.floor(Math.min(y, start.current[1]));
          setRegion([
            left,
            top,
            Math.min(100 - left, Math.max(1, Math.ceil(Math.abs(x - start.current[0])))),
            Math.min(100 - top, Math.max(1, Math.ceil(Math.abs(y - start.current[1])))),
          ]);
        }}
        onPointerUp={() => {
          start.current = null;
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
      >
        <img src={original.image!.dataUrl} alt="" draggable={false} />
        <span
          style={{
            left: `${region[0]}%`,
            top: `${region[1]}%`,
            width: `${region[2]}%`,
            height: `${region[3]}%`,
          }}
        />
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const scope = artworkScope(original, region);
          if (!artworkMatches(usePaintBridge.getState().drawings, scope)) {
            setError(true);
            return;
          }
          useArtworkScope.getState().setTarget(scope);
          useAssistantStore.getState().setOpen(true);
          useAssistantStore.getState().ask(prompt.trim());
          close();
        }}
      >
        <fieldset className="artwork-edit__coordinates">
          <legend>{t('regionCoordinates')}</legend>
          {regionKeys.map((key, index) => (
            <label key={key}>
              {t(key)}
              <input
                type="number"
                required
                min={index < 2 ? 0 : 1}
                max={index < 2 ? 99 : 100 - region[index - 2]!}
                value={region[index]}
                onChange={(event) => {
                  const next: EditRegion = [...region];
                  next[index] = Math.max(
                    index < 2 ? 0 : 1,
                    Math.min(
                      index < 2 ? 99 : 100 - region[index - 2]!,
                      Math.round(Number(event.target.value)),
                    ),
                  );
                  if (index < 2) next[index + 2] = Math.min(next[index + 2]!, 100 - next[index]!);
                  setRegion(next);
                }}
              />
            </label>
          ))}
        </fieldset>
        <label className="field__label">
          {t('prompt')}
          <textarea
            className="field__input"
            required
            maxLength={8000}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
          />
        </label>
        {error && <p role="alert">{t('invalidTarget')}</p>}
        <div className="dialog__actions">
          <button className="button button--primary" disabled={!prompt.trim()}>
            {t('send')}
          </button>
          <button type="button" className="button" onClick={close}>
            {t('cancel')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
