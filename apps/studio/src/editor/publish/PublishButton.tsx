import { CircleAlert, CircleCheck, ExternalLink, Rocket } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ShareSite } from '../../components/ShareSite';
import { useFocusWrap } from '../../components/useFocusWrap';
import { useEditorStore } from '../editorStore';
import { paths } from '../../paths';
import { type PublishOutcome, usePublish } from './usePublish';
import { DrawnIcon } from '../../art/DrawnIcon';

/** Why publishing waited for the changes to be saved first, in words. */
function unsavedReason(status: string): 'offline' | 'conflict' | 'other' {
  return status === 'offline' || status === 'conflict' ? status : 'other';
}

/**
 * The result of publishing in a modal dialog: the address of the site, or why it did not go
 * online and what to do. Focus moves in, stays inside and returns to the Publish button.
 */
function PublishDialog({
  projectId,
  outcome,
  onClose,
  onRetry,
}: {
  projectId: string;
  outcome: PublishOutcome | null;
  onClose(): void;
  onRetry(): void;
}) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const textId = useId();
  const open = outcome !== null;
  useFocusWrap(dialogRef, open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      if (openerRef.current?.isConnected) openerRef.current.focus();
      openerRef.current = null;
    }
  }, [open]);

  const done = outcome?.kind === 'published';
  const siteName = useEditorStore((state) => state.site?.settings.name ?? '');
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={textId}
      className="dialog publish-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {outcome && (
        <>
          <h2 id={titleId} className="dialog__title publish-dialog__title">
            {done ? (
              <CircleCheck className="icon publish-dialog__icon--done" aria-hidden="true" />
            ) : (
              <CircleAlert className="icon publish-dialog__icon--failed" aria-hidden="true" />
            )}
            {t(done ? 'editor.publishing.doneTitle' : 'editor.publishing.failedTitle')}
          </h2>
          <p id={textId}>
            {outcome.kind === 'published'
              ? t('editor.publishing.doneText')
              : outcome.kind === 'unsaved'
                ? t(`editor.publishing.unsaved.${unsavedReason(outcome.status)}`)
                : t('editor.publishing.failedText')}
          </p>
          {outcome.kind === 'published' && (
            <p className="publish-dialog__address">
              <a href={outcome.result.url} target="_blank" rel="noreferrer" data-autofocus>
                {outcome.result.url}
                <ExternalLink className="icon" aria-hidden="true" />
                <span className="visually-hidden"> {t('editor.publishing.newTab')}</span>
              </a>
            </p>
          )}
          {outcome.kind === 'published' && <ShareSite url={outcome.result.url} name={siteName} />}
          <div className="dialog__actions">
            {done ? (
              <Link to={paths.manage(projectId)} className="button">
                {t('editor.publishing.toManage')}
              </Link>
            ) : (
              <button type="button" className="button" onClick={onRetry} data-autofocus>
                {t('editor.publishing.retry')}
              </button>
            )}
            <button type="button" className="button button--primary" onClick={onClose}>
              {t('editor.publishing.close')}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}

/**
 * "Публикувай" in the editor's top bar. While it works it stays focusable (aria-disabled), so
 * focus is not lost; the result comes in a dialog.
 */
export function PublishButton({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const { busy, outcome, publish, dismiss } = usePublish(projectId);

  return (
    <>
      <button
        type="button"
        className="button button--primary"
        data-tour="publish"
        aria-disabled={busy || undefined}
        onClick={() => {
          if (!busy) void publish();
        }}
      >
        <DrawnIcon name="editor-publish" icon={Rocket} />
        {busy ? t('editor.publishing.working') : t('editor.publish')}
      </button>
      <PublishDialog
        projectId={projectId}
        outcome={outcome}
        onClose={dismiss}
        onRetry={() => {
          dismiss();
          void publish();
        }}
      />
    </>
  );
}
