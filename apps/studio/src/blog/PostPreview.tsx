import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { formatDate } from '../utils/formatDate';
import { useModal } from './useModal';

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The post as a page of its own, for the preview: the title, the date and categories, then the
 * text (the editor's HTML, from the nodes it allows). Shown in a sandboxed frame without scripts,
 * like the page preview, so nothing in it can act on the studio.
 */
export function previewDocument(post: {
  title: string;
  html: string;
  date: string;
  categories: readonly string[];
  language: string;
}): string {
  return [
    '<!doctype html>',
    `<html lang="${escape(post.language)}"><head><meta charset="utf-8">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escape(post.title)}</title>`,
    '<style>',
    'body{margin:0;font:1.0625rem/1.65 system-ui,sans-serif;color:#1c1410;background:#fff}',
    'article{max-width:42rem;margin:0 auto;padding:2rem 1rem 4rem}',
    'h1{font-size:2rem;line-height:1.2;margin:0 0 .5rem}',
    '.meta{color:#574a43;margin:0 0 2rem}',
    'img{max-width:100%;height:auto;border-radius:.5rem}',
    'blockquote{margin:1.5rem 0;padding:.25rem 1rem;border-left:4px solid #d9481c;color:#3d322c}',
    'a{color:#a3360f}',
    '</style></head><body><article>',
    `<h1>${escape(post.title)}</h1>`,
    `<p class="meta">${escape([post.date, ...post.categories].filter(Boolean).join(' · '))}</p>`,
    post.html,
    '</article></body></html>',
  ].join('');
}

interface PostPreviewProps {
  title: string;
  html: string;
  date: string | null;
  categories: readonly string[];
  onClose(): void;
}

/** "Преглед": how the post will look on the site, in a dialog. */
export function PostPreview({ title, html, date, categories, onClose }: PostPreviewProps) {
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModal(ref, '.post-preview__close');

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="dialog post-preview"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="post-preview__bar">
        <h2 id={titleId} className="dialog__title">
          {t('blog.preview.title')}
        </h2>
        <button type="button" className="button post-preview__close" onClick={onClose}>
          {t('blog.preview.close')}
        </button>
      </div>
      <iframe
        className="post-preview__frame"
        title={t('blog.preview.frame', { title })}
        sandbox=""
        srcDoc={previewDocument({
          title,
          html,
          date: date ? formatDate(date, i18n.language) : t('blog.preview.notYet'),
          categories,
          language: i18n.language,
        })}
      />
    </dialog>
  );
}
