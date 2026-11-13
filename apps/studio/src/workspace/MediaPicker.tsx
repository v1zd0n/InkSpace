import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  mediaDetails,
  type WorkspaceEntry,
} from '../../../../services/api/src/workspace/contracts';
import { listWorkspace, saveWorkspace } from './api';
import type { ChosenImage } from '../blog/ImageDialog';
import { uploadMedia } from '../api/blog';

export function MediaPicker({
  projectId,
  onChoose,
}: {
  projectId: string;
  onChoose(image: ChosenImage): void;
}) {
  const { t } = useTranslation('workspace');
  const [items, setItems] = useState<WorkspaceEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <div>
      <button
        type="button"
        className="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError(false);
          void listWorkspace(projectId, 'media')
            .then((data) => setItems(data.items))
            .catch(() => setError(true))
            .finally(() => setBusy(false));
        }}
      >
        {t('reuse')}
      </button>
      {busy && <p role="status">{t('loading')}</p>}
      {error && <p role="alert">{t('error')}</p>}
      {items && (
        <div className="workspace-items">
          {items.map((item) => {
            const data = mediaDetails.parse(item.data);
            return (
              <button
                type="button"
                className="workspace-item"
                key={item.id}
                onClick={() => {
                  onChoose({ src: data.url, alt: data.alt, decorative: false });
                  setItems(null);
                }}
              >
                <img src={data.url} alt="" />
                <span>{item.name}</span>
              </button>
            );
          })}
          {!items.length && <p>{t('empty')}</p>}
        </div>
      )}
    </div>
  );
}

export function SaveArtworkButton({
  projectId,
  dataUrl,
  name,
}: {
  projectId: string;
  dataUrl: string;
  name: string;
}) {
  const { t } = useTranslation('workspace');
  const [state, setState] = useState<'ready' | 'busy' | 'saved' | 'failed'>('ready');
  return (
    <span>
      <button
        type="button"
        className="button button--small"
        disabled={state === 'busy' || state === 'saved'}
        onClick={() => {
          setState('busy');
          void (async () => {
            const response = await fetch(dataUrl);
            const blob = await response.blob();
            const media = await uploadMedia(
              projectId,
              new File([blob], `${name}.png`, { type: blob.type || 'image/png' }),
            );
            await saveWorkspace(projectId, {
              kind: 'media',
              name: name.slice(0, 120),
              data: { url: media.url, alt: name.slice(0, 250), folder: '' },
            });
            setState('saved');
          })().catch(() => setState('failed'));
        }}
      >
        {t(state === 'saved' ? 'saved' : 'save')}
      </button>
      {state === 'busy' && <span role="status">{t('loading')}</span>}
      {state === 'failed' && <span role="alert">{t('error')}</span>}
    </span>
  );
}
