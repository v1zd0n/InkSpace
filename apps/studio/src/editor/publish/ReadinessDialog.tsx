import { CircleAlert, Lightbulb } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useFocusWrap } from '../../components/useFocusWrap';
import { HelpLink } from '../../help/HelpLink';
import type { ReadinessProblem } from './readiness';

/**
 * "Готов ли е сайтът?": what the check before publishing found, the important first, each in
 * words with a way to the page and the block ("Към…"). A native modal dialog: focus moves to
 * "Отказ" (publishing anyway is a choice), stays inside, Escape cancels.
 */
export function ReadinessDialog({
  problems,
  onGo,
  onPublish,
  onCancel,
}: {
  /** Null: closed. */
  problems: readonly ReadinessProblem[] | null;
  onGo(problem: ReadinessProblem): void;
  onPublish(): void;
  onCancel(): void;
}) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const summaryId = useId();
  const open = problems !== null;
  useFocusWrap(dialogRef, open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const must = problems?.filter((problem) => problem.level === 'must').length ?? 0;

  const words = (problem: ReadinessProblem): string => {
    const page = problem.pageTitle ?? '';
    switch (problem.kind) {
      case 'block':
        return problem.message ?? '';
      case 'emptyPage':
        return t('editor.readiness.emptyPage', { page });
      case 'brokenLink':
        return t('editor.readiness.brokenLink', { page, href: problem.detail ?? '' });
      case 'noDescription':
        return t('editor.readiness.noDescription', { page });
      case 'contrast':
        return t('editor.readiness.contrast', {
          pair: t(`editor.theme.pairs.${problem.detail ?? 'text'}` as 'editor.theme.pairs.text'),
        });
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={summaryId}
      className="dialog readiness-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id={titleId} className="dialog__title">
        {t('editor.readiness.title')}
      </h2>
      <p id={summaryId}>{t('editor.readiness.summary', { count: problems?.length ?? 0, must })}</p>
      <p className="readiness-dialog__help">
        <HelpLink article="publish" />
      </p>
      <ul className="readiness-dialog__list">
        {problems?.map((problem, index) => (
          <li key={index} className="readiness-dialog__item" data-level={problem.level}>
            {problem.level === 'must' ? (
              <CircleAlert className="icon" aria-hidden="true" />
            ) : (
              <Lightbulb className="icon" aria-hidden="true" />
            )}
            <div className="readiness-dialog__words">
              <p className="readiness-dialog__level">
                {t(problem.level === 'must' ? 'editor.readiness.must' : 'editor.readiness.should')}
                {problem.pageTitle && ` · ${problem.pageTitle}`}
              </p>
              <p className="readiness-dialog__text">{words(problem)}</p>
            </div>
            {problem.pageId ? (
              <button type="button" className="button button--small" onClick={() => onGo(problem)}>
                {t('editor.readiness.go', { page: problem.pageTitle ?? '' })}
              </button>
            ) : (
              <p className="readiness-dialog__where">{t('editor.readiness.inTheme')}</p>
            )}
          </li>
        ))}
      </ul>
      <div className="dialog__actions">
        <button type="button" className="button" onClick={onPublish}>
          {t('editor.readiness.publishAnyway')}
        </button>
        <button ref={cancelRef} type="button" className="button button--primary" onClick={onCancel}>
          {t('editor.readiness.fixFirst')}
        </button>
      </div>
    </dialog>
  );
}
