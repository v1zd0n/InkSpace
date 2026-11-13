import { announce } from '@ssb/a11y';
import { Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { ApiError } from '../../api/client';
import { deleteProject } from '../../api/projects';
import { useFocusWrap } from '../../components/useFocusWrap';
import { paths } from '../../paths';
import { PanelPart } from '../parts';

/** Whether the typed name is the site's (spaces around and letter case do not matter). */
export function nameMatches(typed: string, name: string): boolean {
  return typed.trim().toLocaleLowerCase('bg') === name.trim().toLocaleLowerCase('bg');
}

/**
 * Deleting the whole site, for good: a modal dialog asks to type the site's name first (the
 * button works only when it matches), so it never happens by a slip. Then the projects open.
 */
export function DeleteSite({ projectId, name }: { projectId: string; name: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const textId = useId();
  const fieldId = useId();
  useFocusWrap(dialogRef, open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      openerRef.current?.focus();
    }
  }, [open]);

  const close = () => {
    setTyped('');
    setProblem(null);
    setOpen(false);
  };

  const matches = nameMatches(typed, name);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!matches) return;
    setBusy(true);
    try {
      await deleteProject(projectId);
      announce(t('manage.deleteSite.done', { name }));
      setOpen(false);
      void navigate(paths.projects, { replace: true });
    } catch (error) {
      setProblem(
        t(
          error instanceof ApiError && error.status === 403
            ? 'manage.deleteSite.notOwner'
            : 'manage.deleteSite.failed',
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <PanelPart title={t('manage.deleteSite.title')}>
      <p className="manage-note">{t('manage.deleteSite.help')}</p>
      <button
        ref={openerRef}
        type="button"
        className="button button--danger"
        onClick={() => setOpen(true)}
      >
        <Trash2 className="icon" aria-hidden="true" />
        {t('manage.deleteSite.open')}
      </button>
      <dialog
        ref={dialogRef}
        role="alertdialog"
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="dialog"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        <h2 id={titleId} className="dialog__title">
          {t('manage.deleteSite.dialogTitle', { name })}
        </h2>
        <p id={textId}>{t('manage.deleteSite.text')}</p>
        <form onSubmit={(event) => void submit(event)} noValidate>
          <div className="field">
            <label htmlFor={fieldId} className="field__label">
              {t('manage.deleteSite.typeName', { name })}
            </label>
            <input
              ref={inputRef}
              id={fieldId}
              className="field__input"
              value={typed}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={`${fieldId}-state`}
              onChange={(event) => setTyped(event.target.value)}
            />
            <p id={`${fieldId}-state`} className="field__hint">
              {t(matches ? 'manage.deleteSite.matches' : 'manage.deleteSite.notYet')}
            </p>
          </div>
          {problem && (
            <p className="field__error" role="alert">
              {problem}
            </p>
          )}
          <div className="dialog__actions">
            <button type="button" className="button" onClick={close}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="button button--danger" disabled={!matches || busy}>
              {t('manage.deleteSite.confirm')}
            </button>
          </div>
        </form>
      </dialog>
    </PanelPart>
  );
}
