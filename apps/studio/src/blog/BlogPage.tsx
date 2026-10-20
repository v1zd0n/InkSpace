import { announce } from '@ssb/a11y';
import type { TFunction } from 'i18next';
import { FilePlus2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

import { createPost, deletePost, listPosts, type PostSummary } from '../api/blog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { ProjectNav } from '../layout/ProjectNav';
import { useApiData } from '../manage/useApiData';
import { paths } from '../paths';
import { useProjectData } from '../projects/loaders';
import { formatDateTime } from '../utils/formatDate';
import { asPostBody, emptyDoc } from './posts';

const filters = ['all', 'draft', 'scheduled', 'published'] as const;
type Filter = (typeof filters)[number];

/** The state of a post in words, with its date: "Насрочена за 1 март 2027 г. в 10:00". */
export function postState(
  post: Pick<PostSummary, 'status' | 'publishAt' | 'publishedAt'>,
  t: TFunction,
  language: string,
): string {
  if (post.status === 'scheduled' && post.publishAt) {
    return t('blog.state.scheduledFor', { date: formatDateTime(post.publishAt, language) });
  }
  if (post.status === 'published' && post.publishedAt) {
    return t('blog.state.publishedOn', { date: formatDateTime(post.publishedAt, language) });
  }
  return t(`blog.status.${post.status}`);
}

/**
 * The blog of a project (A25): every post with its state, categories and last change, filters by
 * state, a new post, and deleting one after asking. A table read by screen readers with its
 * caption, column headers and each post's title as the row header.
 */
export function BlogPage() {
  const { t, i18n } = useTranslation();
  const { project } = useProjectData();
  useDocumentTitle(t('blog.documentTitle', { name: project.name }));
  const navigate = useNavigate();
  const posts = useApiData(`posts:${project.id}`, () => listPosts(project.id));
  const [filter, setFilter] = useState<Filter>('all');
  const [deleting, setDeleting] = useState<PostSummary | null>(null);
  const [creating, setCreating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const filterName = useId();
  const tableRef = useRef<HTMLTableElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  /** After a deletion: the post whose title takes the focus ('' for "Нова публикация"). */
  const focusNext = useRef<string | null>(null);

  // The deleted row took the focus with it; it goes to the post in its place instead.
  useEffect(() => {
    const id = focusNext.current;
    if (id === null) return;
    focusNext.current = null;
    const link = [...(tableRef.current?.querySelectorAll<HTMLElement>('a[data-post]') ?? [])].find(
      (item) => item.dataset.post === id,
    );
    (link ?? newRef.current)?.focus();
  });

  const all = posts.data ?? [];
  const shown = filter === 'all' ? all : all.filter((post) => post.status === filter);
  const count = (status: Filter) =>
    status === 'all' ? all.length : all.filter((post) => post.status === status).length;

  const startPost = async () => {
    setCreating(true);
    setProblem(null);
    try {
      const post = await createPost(project.id, {
        title: t('blog.newTitle'),
        body: asPostBody(emptyDoc()),
        categories: [],
      });
      announce(t('blog.created'));
      await navigate(paths.post(project.id, post.id));
    } catch {
      setProblem(t('blog.problems.create'));
      announce(t('blog.problems.create'));
      setCreating(false);
    }
  };

  const remove = async (post: PostSummary) => {
    setDeleting(null);
    try {
      await deletePost(project.id, post.id);
      const index = shown.findIndex((item) => item.id === post.id);
      const rest = shown.filter((item) => item.id !== post.id);
      focusNext.current = rest[Math.min(index, rest.length - 1)]?.id ?? '';
      posts.set(all.filter((item) => item.id !== post.id));
      announce(t('blog.deleted', { title: post.title }));
    } catch {
      setProblem(t('blog.problems.delete'));
      announce(t('blog.problems.delete'));
    }
  };

  return (
    <div className="blog-page">
      <div className="page-header">
        <div className="page-header__text">
          <PageHeading>{t('blog.title', { name: project.name })}</PageHeading>
          <p className="page-header__lead">{t('blog.intro')}</p>
        </div>
        <button
          ref={newRef}
          type="button"
          className="button button--primary"
          aria-disabled={creating || undefined}
          onClick={() => {
            if (!creating) void startPost();
          }}
        >
          <FilePlus2 className="icon" aria-hidden="true" />
          {t('blog.new')}
        </button>
      </div>
      <ProjectNav projectId={project.id} />

      {problem && (
        <p className="manage-error" role="alert">
          {problem}
        </p>
      )}

      {posts.status === 'loading' && <p role="status">{t('common.loading')}</p>}
      {posts.status === 'failed' && (
        <p className="manage-error" role="alert">
          {t('blog.problems.load')}{' '}
          <button
            type="button"
            className="button button--small"
            onClick={() => void posts.reload()}
          >
            {t('blog.retry')}
          </button>
        </p>
      )}

      {posts.status === 'ready' && all.length === 0 && <p>{t('blog.empty')}</p>}

      {posts.status === 'ready' && all.length > 0 && (
        <>
          <fieldset className="segmented blog-page__filter">
            <legend className="visually-hidden">{t('blog.filter')}</legend>
            {filters.map((option) => (
              <label key={option} className="segmented__option">
                <input
                  type="radio"
                  name={filterName}
                  value={option}
                  checked={filter === option}
                  onChange={() => {
                    setFilter(option);
                    announce(t('blog.shown', { count: count(option) }));
                  }}
                  className="segmented__input"
                />
                <span className="segmented__label">
                  {t(`blog.filters.${option}`, { count: count(option) })}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="manage-table-wrap">
            <table ref={tableRef} className="manage-table blog-table">
              <caption className="visually-hidden">{t('blog.caption')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('blog.columns.title')}</th>
                  <th scope="col">{t('blog.columns.state')}</th>
                  <th scope="col">{t('blog.columns.categories')}</th>
                  <th scope="col">{t('blog.columns.changed')}</th>
                  <th scope="col">
                    <span className="visually-hidden">{t('blog.columns.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((post) => (
                  <tr key={post.id}>
                    <th scope="row">
                      <Link to={paths.post(project.id, post.id)} data-post={post.id}>
                        {post.title}
                      </Link>
                    </th>
                    <td>
                      <span className={`post-state post-state--${post.status}`}>
                        {postState(post, t, i18n.language)}
                      </span>
                    </td>
                    <td>{post.categories.length ? post.categories.join(', ') : '–'}</td>
                    <td>{formatDateTime(post.updatedAt, i18n.language)}</td>
                    <td>
                      <button
                        type="button"
                        className="button button--small"
                        aria-label={t('blog.delete', { title: post.title })}
                        onClick={() => setDeleting(post)}
                      >
                        {t('blog.deleteShort')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length === 0 && <p>{t('blog.noneShown')}</p>}
        </>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title={t('blog.deleteTitle', { title: deleting?.title ?? '' })}
        description={t('blog.deleteText')}
        confirmLabel={t('blog.deleteConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          if (deleting) void remove(deleting);
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
