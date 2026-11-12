import { announce } from '@ssb/a11y';
import { pagePath, pageSlug } from '@ssb/pages';
import { ChevronDown, FileText, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';

import { ApiError, type PageSummary } from '../../api/client';
import { createPage, deletePage } from '../../api/pages';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useFocusWrap } from '../../components/useFocusWrap';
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

/** Why a page could not be added or deleted, in words. */
function problemKey(error: unknown) {
  const code = error instanceof ApiError ? error.code : '';
  if (code === 'too_many_pages' || code === 'home_page' || code === 'validation_failed') {
    return `editor.pages.errors.${code}` as const;
  }
  return 'editor.pages.errors.other' as const;
}

/** A new page: its title, the address it will have, then the page opens. */
function NewPageDialog({
  open,
  projectId,
  pages,
  onClose,
}: {
  open: boolean;
  projectId: string;
  pages: readonly PageSummary[];
  onClose(): void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const fieldId = useId();
  useFocusWrap(dialogRef, open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      if (openerRef.current?.isConnected) openerRef.current.focus();
      openerRef.current = null;
    }
  }, [open]);

  const close = () => {
    setTitle('');
    setError(null);
    onClose();
  };

  const address = title.trim()
    ? pagePath(
        pageSlug(
          title,
          pages.map((page) => page.slug),
        ),
      )
    : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError(t('editor.pages.errors.validation_failed'));
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      // What is not saved yet goes first: adding a page changes every page's menu.
      await autosaver.flush();
      const created = await createPage(projectId, title.trim());
      announce(t('editor.pages.added', { title: created.page.title }));
      setTitle('');
      setError(null);
      onClose();
      void navigate(pageAddress(projectId, created.page.id, search));
    } catch (problem) {
      setError(t(problemKey(problem)));
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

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
        {t('editor.pages.newTitle')}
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
        <p className="pages-dialog__note">{t('editor.pages.menuNote')}</p>
        <div className="dialog__actions">
          <button type="button" className="button" onClick={close}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button--primary" disabled={busy}>
            {t('editor.pages.create')}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * The pages of the site, beside the editor's title: which page is open, the others to go to,
 * adding a page (joined to the others by the site's menu) and deleting one. A disclosure: the
 * button says the page and whether the list is open; Escape closes it and focus comes back.
 */
export function PagesMenu({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const pages = useEditorStore((state) => state.site?.pages ?? noPages);
  const current = useEditorStore((state) => state.page);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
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
      const words = t(problemKey(error));
      setProblem(words);
      announce(words);
    }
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
          {pages.map((page) => (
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
              {page.id !== home?.id && (
                <button
                  type="button"
                  className="pages-menu__delete"
                  aria-label={t('editor.pages.delete', { title: page.title })}
                  title={t('editor.pages.delete', { title: page.title })}
                  onClick={() => setRemoving(page)}
                >
                  <Trash2 className="icon" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {problem && (
          <p className="field__error" role="alert">
            {problem}
          </p>
        )}
        <button
          type="button"
          className="button button--small pages-menu__add"
          onClick={() => setAdding(true)}
        >
          <Plus className="icon" aria-hidden="true" />
          {t('editor.pages.add')}
        </button>
        <p className="pages-menu__note">{t('editor.pages.menuNote')}</p>
      </div>
      <NewPageDialog
        open={adding}
        projectId={projectId}
        pages={pages}
        onClose={() => setAdding(false)}
      />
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
