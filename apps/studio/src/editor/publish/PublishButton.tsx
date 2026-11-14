import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import { CircleAlert, CircleCheck, ExternalLink, Rocket } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';

import type { SiteCheck } from '../../api/client';
import { getPage } from '../../api/pages';
import { runSiteCheck } from '../../api/projects';
import { afterPublishDelay, summaryOf } from '../../manage/panels/SiteCheck';

import { ShareSite } from '../../components/ShareSite';
import { useFocusWrap } from '../../components/useFocusWrap';
import { useEditorStore } from '../editorStore';
import { paths } from '../../paths';
import { pageAddress } from '../pages/PagesMenu';
import { type ReadinessProblem, siteReadiness } from './readiness';
import { ReadinessDialog } from './ReadinessDialog';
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
/**
 * Right after publishing, the site that went online is checked; the dialog says what was found
 * and leads to the report. The check never holds publishing up: a failure only hides the line.
 */
function PublishedCheck({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const [report, setReport] = useState<SiteCheck | 'running' | null>('running');

  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    runSiteCheck(projectId).then(
      (found) => {
        if (!current) return;
        setReport(found);
        // A new message cuts one not yet said: "Сайтът е публикуван…" is said first.
        timer = setTimeout(
          () => announce(summaryOf(t, found)),
          Math.max(0, started + afterPublishDelay - Date.now()),
        );
      },
      () => current && setReport(null),
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [projectId, t]);

  if (report === null) return null;
  return (
    <p className="publish-dialog__check">
      {report === 'running' ? (
        t('manage.check.running')
      ) : (
        <>
          {summaryOf(t, report)}{' '}
          {report.problems.length > 0 && (
            <Link to={paths.managePanel(projectId, 'publishing')}>
              {t('manage.check.toReport')}
            </Link>
          )}
        </>
      )}
    </p>
  );
}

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
          {outcome.kind === 'published' && (
            // Every publication gets its own check.
            <PublishedCheck key={outcome.result.publishedAt} projectId={projectId} />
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
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const { busy, outcome, publish, dismiss } = usePublish(projectId);
  const [checking, setChecking] = useState(false);
  const [problems, setProblems] = useState<ReadinessProblem[] | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  /** First the check ("Готов ли е сайтът?"); with nothing found, it publishes at once. */
  const start = async () => {
    if (busy || checking) return;
    setChecking(true);
    announce(t('editor.readiness.checking'));
    try {
      const { site, page } = useEditorStore.getState();
      const pages = await Promise.all(
        (site?.pages ?? []).map(async (entry) =>
          // The open page as it is now, with changes not saved yet.
          entry.id === page?.id && page ? page : (await getPage(projectId, entry.id)).page,
        ),
      );
      const found = site
        ? siteReadiness(site.tokens, pages, registry, i18n.language === 'en' ? 'en' : 'bg')
        : [];
      if (found.length === 0) {
        announce(t('editor.readiness.allGood'));
        void publish();
      } else {
        setProblems(found);
      }
    } catch {
      // The check could not load the pages: publishing still goes, as before.
      void publish();
    } finally {
      setChecking(false);
    }
  };

  /** "Към…": the page in the blocks, with the block selected. */
  const go = async (problem: ReadinessProblem) => {
    setProblems(null);
    if (!problem.pageId) return;
    const params = new URLSearchParams(search);
    params.set('mode', 'blocks');
    await navigate(pageAddress(projectId, problem.pageId, `?${params.toString()}`));
    if (problem.blockId) useEditorStore.getState().selectBlock(problem.blockId);
    announce(t('editor.readiness.opened', { page: problem.pageTitle ?? '' }));
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="button button--primary"
        data-tour="publish"
        aria-disabled={busy || checking || undefined}
        onClick={() => void start()}
      >
        <DrawnIcon name="editor-publish" icon={Rocket} />
        {busy
          ? t('editor.publishing.working')
          : checking
            ? t('editor.readiness.checking')
            : t('editor.publish')}
      </button>
      <ReadinessDialog
        problems={problems}
        onGo={(problem) => void go(problem)}
        onPublish={() => {
          setProblems(null);
          void publish();
        }}
        onCancel={() => {
          setProblems(null);
          buttonRef.current?.focus();
        }}
      />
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
