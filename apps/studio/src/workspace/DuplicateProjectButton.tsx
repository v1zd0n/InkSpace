import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useModal } from '../blog/useModal';
import { paths } from '../paths';
import { duplicateProject } from './api';

export function DuplicateProjectButton({ projectId, name }: { projectId: string; name: string }) {
  const { t } = useTranslation('workspace');
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="button button--small"
        onClick={() => setOpen(true)}
        aria-label={`${t('duplicateProject')}: ${name}`}
      >
        {t('duplicate')}
      </button>
      {open &&
        createPortal(
          <CopyDialog projectId={projectId} initialName={name} close={() => setOpen(false)} />,
          document.body,
        )}
    </>
  );
}
function CopyDialog({
  projectId,
  initialName,
  close,
}: {
  projectId: string;
  initialName: string;
  close(): void;
}) {
  const { t } = useTranslation('workspace');
  const navigate = useNavigate();
  const ref = useRef<HTMLDialogElement>(null);
  useModal(ref, 'input');
  const [name, setName] = useState(`${initialName} — ${t('copySuffix')}`.slice(0, 80));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="copy-project-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <h2 id="copy-project-title">{t('duplicateProject')}</h2>
      <p>{t('copyHint')}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setError(false);
          void duplicateProject(projectId, name)
            .then((copy) => navigate(paths.editor(copy.id)))
            .catch(() => {
              setError(true);
              setBusy(false);
            });
        }}
      >
        <label className="field__label">
          {t('copyName')}
          <input
            className="field__input"
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {error && <p role="alert">{t('error')}</p>}
        {busy && <p role="status">{t('loading')}</p>}
        <button className="button button--primary" disabled={busy || !name.trim()}>
          {t('duplicate')}
        </button>
        <button type="button" className="button" disabled={busy} onClick={close}>
          {t('cancel')}
        </button>
      </form>
    </dialog>
  );
}
