import type { DocMark, DocNode } from './body.js';

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * An address a post may link to or show: http(s), mailto and tel, or one on the same site
 * (`/…`, `#…`). Anything else (javascript:, data:, …) gives null.
 */
export function safeHref(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const href = value.trim();
  if (!href || href.length > 2048) return null;
  if (/^(?:https?:\/\/|mailto:|tel:)/i.test(href)) return href;
  if (/^\/(?!\/)/.test(href) || href.startsWith('#')) return href;
  return null;
}

/** Pictures: http(s) or a picture of the site itself (`/media/…`). */
function safeSrc(value: unknown): string | null {
  const src = safeHref(value);
  return src && /^(?:https?:\/\/|\/)/i.test(src) ? src : null;
}

function renderText(node: DocNode): string {
  let html = escapeHtml(node.text ?? '');
  // The marks wrap the text in the order they are listed: the first is the outermost.
  for (const mark of [...(node.marks ?? [])].reverse()) html = wrap(mark, html);
  return html;
}

function wrap(mark: DocMark, html: string): string {
  switch (mark.type) {
    case 'bold':
      return `<strong>${html}</strong>`;
    case 'italic':
      return `<em>${html}</em>`;
    case 'link': {
      const href = safeHref(mark.attrs?.href);
      if (!href) return html;
      const away = /^https?:\/\//i.test(href) ? ' rel="noopener"' : '';
      return `<a href="${escapeHtml(href)}"${away}>${html}</a>`;
    }
    default:
      return html;
  }
}

function renderNode(node: DocNode): string {
  const inner = () => (node.content ?? []).map(renderNode).join('');
  switch (node.type) {
    case 'text':
      return renderText(node);
    case 'hardBreak':
      return '<br>';
    case 'paragraph': {
      const html = inner();
      return html ? `<p>${html}</p>` : '';
    }
    case 'heading': {
      // The post's title is the page's h1; the text has levels 2 and 3 only.
      const level = node.attrs?.level === 3 || Number(node.attrs?.level) > 3 ? 3 : 2;
      return `<h${level}>${inner()}</h${level}>`;
    }
    case 'bulletList':
      return `<ul>${inner()}</ul>`;
    case 'orderedList': {
      const start = Number(node.attrs?.start);
      const from = Number.isInteger(start) && start > 1 ? ` start="${start}"` : '';
      return `<ol${from}>${inner()}</ol>`;
    }
    case 'listItem':
      return `<li>${inner()}</li>`;
    case 'blockquote':
      return `<blockquote>${inner()}</blockquote>`;
    case 'image': {
      const src = safeSrc(node.attrs?.src);
      if (!src) return '';
      const decorative = node.attrs?.decorative === true;
      const alt = decorative || typeof node.attrs?.alt !== 'string' ? '' : node.attrs.alt.trim();
      return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy">`;
    }
    default:
      // A node the site does not know: its text is kept, without its look.
      return inner();
  }
}

/**
 * A post's text as HTML for its page on the published site. Every text is escaped, and links
 * and pictures keep only safe addresses, so a post can never put a script on the site.
 */
export function renderPostBody(doc: DocNode): string {
  return (doc.content ?? []).map(renderNode).join('\n');
}
