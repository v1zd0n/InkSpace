import { announce } from '@ssb/a11y';
import { LayoutTemplate } from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { saveTemplate } from '../../api/templates';
import { useFocusWrap } from '../../components/useFocusWrap';
import { paths } from '../../paths';
import { PanelPart } from '../parts';

/**
 * "Запази като шаблон…": a modal dialog asks for the template's name (the site's by default) and
 * keeps a frozen copy of the site; new sites start from it in "Нов сайт" → "Моите шаблони".
 */
export function SaveTemplate({ projectId, name }: { projectId: string; name: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(name);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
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
      inputRef.current?.select();
    } else if (!open && dialog.open) {
      dialog.close();
      openerRef.current?.focus();
    }
  }, [open]);

  const close = () => {
    setProblem(null);
    setOpen(false);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const templateName = typed.trim();
    if (!templateName) {
      setProblem(t('manage.template.nameMissing'));
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const template = await saveTemplate(projectId, templateName);
      setSaved(template.name);
      announce(t('manage.template.done', { name: template.name }));
      close();
    } catch {
      setProblem(t('manage.template.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PanelPart title={t('manage.template.title')}>
      <p className="manage-note">{t('manage.template.help')}</p>
      <button
        ref={openerRef}
        type="button"
        className="button"
        onClick={() => {
          setTyped(name);
          setOpen(true);
        }}
      >
        <LayoutTemplate className="icon" aria-hidden="true" />
        {t('manage.template.open')}
      </button>
      {saved && (
        <p className="manage-saved">
          {t('manage.template.done', { name: saved })}{' '}
          <Link to={paths.newSite}>{t('manage.template.toNew')}</Link>
        </p>
      )}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="dialog"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        <h2 id={titleId} className="dialog__title">
          {t('manage.template.dialogTitle')}
        </h2>
        <p id={textId}>{t('manage.template.text')}</p>
        <form onSubmit={(event) => void submit(event)} noValidate>
          <div className="field">
            <label htmlFor={fieldId} className="field__label">
              {t('manage.template.name')}
            </label>
            <input
              ref={inputRef}
              id={fieldId}
              className="field__input"
              value={typed}
              maxLength={80}
              autoComplete="off"
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? `${fieldId}-problem` : undefined}
              onChange={(event) => setTyped(event.target.value)}
            />
          </div>
          {problem && (
            <p id={`${fieldId}-problem`} className="field__error" role="alert">
              {problem}
            </p>
          )}
          <div className="dialog__actions">
            <button type="button" className="button" onClick={close}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="button button--primary" disabled={busy}>
              {t('manage.template.save')}
            </button>
          </div>
        </form>
      </dialog>
    </PanelPart>
  );
}
