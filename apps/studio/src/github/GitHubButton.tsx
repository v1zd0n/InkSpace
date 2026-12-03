import { announce } from '@ssb/a11y';
import { FolderGit2, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { useFocusWrap } from '../components/useFocusWrap';
import { useProjectData } from '../projects/loaders';
import { GitHubRepository } from './GitHubRepository';
import { useGitHub } from './githubStore';
import { useGitHubSync } from './useGitHubSync';

/**
 * "GitHub" in the editor's top bar: makes the site's repository, and then says where its changes
 * are. Opens by itself when GitHub sends the person back (`?github=…`). Not for viewers.
 */
export function GitHubButton({ projectId }: { projectId: string }) {
  const { project } = useProjectData();
  if (project.role === 'viewer') return null;
  return <GitHubControl projectId={projectId} name={project.name} updatedAt={project.updatedAt} />;
}

function GitHubControl({
  projectId,
  name,
  updatedAt,
}: {
  projectId: string;
  name: string;
  updatedAt: string;
}) {
  const { t } = useTranslation();
  const repository = useGitHub((state) => state.repository);
  const state = useGitHub((value) => value.state);
  const open = useGitHub((value) => value.open);
  const [search, setSearch] = useSearchParams();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useGitHubSync(projectId, updatedAt);
  useFocusWrap(dialogRef, open);

  const back = search.get('github');
  useEffect(() => {
    if (!back) return;
    useGitHub.setState({ open: true });
    if (back === 'failed') announce(t('manage.github.errors.linkFailed'));
  }, [back, t]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('h2')?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      buttonRef.current?.focus();
    }
  }, [open]);
  useEffect(() => () => useGitHub.setState({ open: false }), []);

  const close = () => {
    useGitHub.setState({ open: false });
    if (!back) return;
    setSearch(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('github');
        return next;
      },
      { replace: true },
    );
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="pages-menu__button github-button"
        data-state={repository ? state : 'none'}
        aria-haspopup="dialog"
        onClick={() => useGitHub.setState({ open: true })}
      >
        <FolderGit2 className="icon" aria-hidden="true" />
        <span>{t(repository ? 'manage.github.button' : 'manage.github.buttonNew')}</span>
        {repository && (
          <span className="pages-menu__count github-button__state">
            {t(`manage.github.states.${state}`)}
          </span>
        )}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="dialog github-dialog"
        data-focus-fallback
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        {open && (
          <>
            <div className="github-dialog__head">
              <h2 id={titleId} className="dialog__title" tabIndex={-1} data-focus-fallback-target>
                {t('manage.github.title')}
              </h2>
              <button
                type="button"
                className="button button--ghost github-dialog__close"
                onClick={close}
              >
                <X className="icon" aria-hidden="true" />
                <span className="visually-hidden">{t('manage.github.close')}</span>
              </button>
            </div>
            <GitHubRepository projectId={projectId} projectName={name} />
          </>
        )}
      </dialog>
    </>
  );
}
