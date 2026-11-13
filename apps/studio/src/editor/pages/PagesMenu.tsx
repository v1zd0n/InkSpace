import { announce } from '@ssb/a11y';
import { pagePath, pageSlug } from '@ssb/pages';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Copy,
  FileText,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';

import { ApiError, type PageSummary } from '../../api/client';
import { changePage, createPage, deletePage } from '../../api/pages';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useFocusWrap } from '../../components/useFocusWrap';
import { HelpLink } from '../../help/HelpLink';
import { paths } from '../../paths';
import { loadIntoEditor } from '../editorLoader';
import { useEditorStore } from '../editorStore';
import { autosaver } from '../save/autosave';

const noPages: readonly PageSummary[] = [];

/** The editor's address of a page, keeping the rest of the address (the mode). */
export function pageAddress(projectId: string, pageId: string, search: string): string {
  const params = new URLSearchParams(search);
  params.set('page', pageId);
  return `${paths.editor(projectId)}?${params.toString()}`;
}

/**
 * The address a page will have with a title: the home page keeps `/`; another page's own
 * address is not taken by itself.
 */
export function addressFor(
  title: string,
  pages: readonly PageSummary[],
  page: PageSummary | null,
): string {
  if (page?.slug === '') return '/';
  return pagePath(
    pageSlug(
      title,
      pages.filter((other) => other.id !== page?.id).map((other) => other.slug),
    ),
  );
}

/** Why a page could not be added, changed or deleted, in words. */
function problemKey(error: unknown) {
  const code = error instanceof ApiError ? error.code : '';
  if (code === 'too_many_pages' || code === 'home_page' || code === 'validation_failed') {
    return `editor.pages.errors.${code}` as const;
  }
  return 'editor.pages.errors.other' as const;
}

/** What the page dialog does: a new page, a copy of one, or a new name for one. */
export type PageJob =
  { kind: 'new' } | { kind: 'copy'; page: PageSummary } | { kind: 'rename'; page: PageSummary };

/**
 * A page's name: a new page, a copy, or a new name; the address it will have is shown as it is
 * typed. A new page or a copy opens; a renamed page is loaded again (every menu changed).
 */
function PageDialog({
  job,
  projectId,
  pages,
  currentId,
  opener,
  onClose,
}: {
  job: PageJob;
  projectId: string;
  pages: readonly PageSummary[];
  currentId: string;
  /** Where focus goes back when the dialog closes. */
  opener: HTMLElement | null;
  onClose(): void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(() =>
    job.kind === 'rename'
      ? job.page.title
      : job.kind === 'copy'
        ? t('editor.pages.copyName', { title: job.page.title }).slice(0, 120)
        : '',
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const fieldId = useId();
  useFocusWrap(dialogRef, true);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const close = () => {
    dialogRef.current?.close();
    if (opener?.isConnected) opener.focus();
    onClose();
  };

  const page = job.kind === 'rename' ? job.page : null;
  const address = title.trim() ? addressFor(title, pages, page) : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const name = title.trim();
    if (!name) {
      setError(t('editor.pages.errors.validation_failed'));
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      // What is not saved yet goes first: every page's menu changes.
      await autosaver.flush();
      if (job.kind === 'rename') {
        await changePage(projectId, job.page.id, { title: name });
        announce(t('editor.pages.renamed', { from: job.page.title, title: name }));
        close();
        await loadIntoEditor(projectId, currentId);
      } else {
        const created = await createPage(
          projectId,
          name,
          job.kind === 'copy' ? job.page.id : undefined,
        );
        announce(
          t(job.kind === 'copy' ? 'editor.pages.copied' : 'editor.pages.added', {
            title: created.page.title,
          }),
        );
        close();
        void navigate(pageAddress(projectId, created.page.id, search));
      }
    } catch (problem) {
      setError(t(problemKey(problem)));
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const words =
    job.kind === 'rename'
      ? { heading: 'editor.pages.renameTitle', submit: 'editor.pages.renameSave' }
      : job.kind === 'copy'
        ? { heading: 'editor.pages.copyTitle', submit: 'editor.pages.copyCreate' }
        : { heading: 'editor.pages.newTitle', submit: 'editor.pages.create' };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="dialog pages-dialog"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id={titleId} className="dialog__title">
        {t(words.heading as 'editor.pages.newTitle', {
          title: job.kind === 'new' ? '' : job.page.title,
        })}
      </h2>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <div className="field">
          <label htmlFor={fieldId} className="field__label">
            {t('editor.pages.name')}
          </label>
          <p id={`${fieldId}-hint`} className="field__hint">
            {address ? t('editor.pages.address', { address }) : t('editor.pages.nameHint')}
          </p>
          <input
            ref={inputRef}
            id={fieldId}
            className="field__input"
            value={title}
            maxLength={120}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={[`${fieldId}-hint`, error && `${fieldId}-error`]
              .filter(Boolean)
              .join(' ')}
            onChange={(event) => setTitle(event.target.value)}
          />
          {error && (
            <p id={`${fieldId}-error`} className="field__error" role="alert">
              {error}
            </p>
          )}
        </div>
        {job.kind !== 'rename' && (
          <p className="pages-dialog__note">{t('editor.pages.menuNote')}</p>
        )}
        <div className="dialog__actions">
          <button type="button" className="button" onClick={close}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button--primary" disabled={busy}>
            {t(words.submit as 'editor.pages.create')}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * The pages of the site, beside the editor's title: which page is open, the others to go to,
 * and for each a new name, a place higher or lower in the menu, a copy and deleting (not the home
 * page, which stays first). A disclosure: the button says the page and whether the list is open;
 * Escape closes it and focus comes back. Every change is said, and every page's menu follows.
 */
export function PagesMenu({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const pages = useEditorStore((state) => state.site?.pages ?? noPages);
  const current = useEditorStore((state) => state.page);
  const [open, setOpen] = useState(false);
  const [job, setJob] = useState<{ job: PageJob; opener: HTMLElement | null } | null>(null);
  const [removing, setRemoving] = useState<PageSummary | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const home = pages.find((page) => page.slug === '') ?? pages[0];

  // Escape or a click outside closes the list.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (document.querySelector('dialog[open]')) return;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const fail = (error: unknown) => {
    const words = t(problemKey(error));
    setProblem(words);
    announce(words);
  };

  const remove = async (page: PageSummary) => {
    setRemoving(null);
    try {
      await autosaver.flush();
      await deletePage(projectId, page.id);
      announce(t('editor.pages.deleted', { title: page.title }));
      setProblem(null);
      // Every menu changed: the page open now comes again, or the home page if it was this one.
      if (page.id === current?.id) {
        if (home) void navigate(pageAddress(projectId, home.id, search), { replace: true });
      } else {
        await loadIntoEditor(projectId, current?.id ?? null);
      }
    } catch (error) {
      fail(error);
    }
  };

  /** Moves a page one place up or down in the menu; focus stays on a button of the page. */
  const move = async (page: PageSummary, step: -1 | 1) => {
    const index = pages.findIndex((candidate) => candidate.id === page.id);
    try {
      await autosaver.flush();
      const next = await changePage(projectId, page.id, { position: index + step });
      const place = next.findIndex((candidate) => candidate.id === page.id) + 1;
      announce(t('editor.pages.moved', { title: page.title, place, count: next.length }));
      setProblem(null);
      await loadIntoEditor(projectId, current?.id ?? null);
      requestAnimationFrame(() => {
        const panel = panelRef.current;
        const same = panel?.querySelector<HTMLButtonElement>(
          `[data-page="${page.id}"][data-move="${step < 0 ? 'up' : 'down'}"]`,
        );
        const other = panel?.querySelector<HTMLButtonElement>(
          `[data-page="${page.id}"][data-move="${step < 0 ? 'down' : 'up'}"]`,
        );
        (same && !same.disabled ? same : other)?.focus();
      });
    } catch (error) {
      fail(error);
    }
  };

  // A dialog takes over from the list: it closes, and focus comes back to the pages button.
  const start = (next: PageJob) => {
    setOpen(false);
    setJob({ job: next, opener: buttonRef.current });
  };

  if (!current) return null;
  return (
    <div className="pages-menu">
      <button
        ref={buttonRef}
        type="button"
        className="pages-menu__button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <FileText className="icon" aria-hidden="true" />
        <span className="pages-menu__label">
          <span className="visually-hidden">{t('editor.pages.button')} </span>
          {current.title}
        </span>
        <span className="pages-menu__count">
          {t('editor.pages.count', { count: pages.length })}
        </span>
        <ChevronDown className="icon pages-menu__chevron" aria-hidden="true" />
      </button>
      <div ref={panelRef} id={panelId} className="pages-menu__panel" hidden={!open}>
        <h2 className="pages-menu__title">{t('editor.pages.title')}</h2>
        <ul className="pages-menu__list">
          {pages.map((page, index) => {
            const isHome = page.id === home?.id;
            const { title } = page;
            const labels = {
              rename: t('editor.pages.rename', { title }),
              up: t('editor.pages.up', { title }),
              down: t('editor.pages.down', { title }),
              copy: t('editor.pages.copy', { title }),
              delete: t('editor.pages.delete', { title }),
            };
            return (
              <li key={page.id} className="pages-menu__item">
                <Link
                  to={pageAddress(projectId, page.id, search)}
                  className="pages-menu__link"
                  aria-current={page.id === current.id ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  <span className="pages-menu__name">{page.title}</span>
                  <span className="pages-menu__path">{pagePath(page.slug)}</span>
                </Link>
                <span className="pages-menu__actions">
                  <button
                    type="button"
                    className="pages-menu__action"
                    aria-label={labels.rename}
                    title={labels.rename}
                    onClick={() => start({ kind: 'rename', page })}
                  >
                    <Pencil className="icon" aria-hidden="true" />
                  </button>
                  {!isHome && (
                    <>
                      <button
                        type="button"
                        className="pages-menu__action"
                        data-page={page.id}
                        data-move="up"
                        aria-label={labels.up}
                        title={labels.up}
                        disabled={index <= 1}
                        onClick={() => void move(page, -1)}
                      >
                        <ArrowUp className="icon" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="pages-menu__action"
                        data-page={page.id}
                        data-move="down"
                        aria-label={labels.down}
                        title={labels.down}
                        disabled={index >= pages.length - 1}
                        onClick={() => void move(page, 1)}
                      >
                        <ArrowDown className="icon" aria-hidden="true" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="pages-menu__action"
                    aria-label={labels.copy}
                    title={labels.copy}
                    onClick={() => start({ kind: 'copy', page })}
                  >
                    <Copy className="icon" aria-hidden="true" />
                  </button>
                  {!isHome && (
                    <button
                      type="button"
                      className="pages-menu__action pages-menu__delete"
                      aria-label={labels.delete}
                      title={labels.delete}
                      onClick={() => setRemoving(page)}
                    >
                      <Trash2 className="icon" aria-hidden="true" />
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        {problem && (
          <p className="field__error" role="alert">
            {problem}
          </p>
        )}
        <button
          type="button"
          className="button button--small pages-menu__add"
          onClick={() => start({ kind: 'new' })}
        >
          <Plus className="icon" aria-hidden="true" />
          {t('editor.pages.add')}
        </button>
        <p className="pages-menu__note">{t('editor.pages.menuNote')}</p>
        <p className="pages-menu__note">
          <HelpLink article="pages" />
        </p>
      </div>
      {job && (
        <PageDialog
          key={job.job.kind === 'new' ? 'new' : `${job.job.kind}-${job.job.page.id}`}
          job={job.job}
          projectId={projectId}
          pages={pages}
          currentId={current.id}
          opener={job.opener}
          onClose={() => setJob(null)}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        title={t('editor.pages.deleteTitle', { title: removing?.title ?? '' })}
        description={t('editor.pages.deleteText')}
        confirmLabel={t('editor.pages.deleteConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          if (removing) void remove(removing);
        }}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
