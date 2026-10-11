import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';
import { safeUrl } from '../html.js';

export type VideoSource =
  { kind: 'embed'; src: string; provider: 'youtube' | 'vimeo' } | { kind: 'file'; src: string };

const youtubeId = /^[\w-]{6,20}$/;

/**
 * Where a video plays from: YouTube and Vimeo addresses become their privacy-friendly players
 * (youtube-nocookie.com, Vimeo with "do not track"), a video file plays in the page itself.
 * Anything else is not a video the site can show.
 */
export function videoSource(address: string): VideoSource | null {
  const url = safeUrl(address.trim());
  if (!url) return null;
  // Host, path and query of an absolute address; a relative one (a file on the site) has no host.
  const match = /^(?:https?:)?\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i.exec(url);
  const host = (match?.[1] ?? '').toLowerCase().replace(/^www\.|^m\./, '');
  const pathname = match ? match[2] || '/' : (url.split(/[?#]/)[0] ?? '');
  const parts = pathname.split('/').filter(Boolean);
  if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'youtu.be') {
    const v = /[?&]v=([^&]*)/.exec(match?.[3] ?? '')?.[1];
    const id = host === 'youtu.be' ? (parts[0] ?? '') : (v ?? parts.at(-1) ?? '');
    return youtubeId.test(id)
      ? { kind: 'embed', provider: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}` }
      : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = parts.at(-1) ?? '';
    return /^\d{4,12}$/.test(id)
      ? { kind: 'embed', provider: 'vimeo', src: `https://player.vimeo.com/video/${id}?dnt=1` }
      : null;
  }
  if (/\.(mp4|webm|ogv)$/i.test(pathname)) return { kind: 'file', src: url };
  return null;
}

export default defineBlock({
  type: 'video',
  category: 'content',
  props: z.object({
    url: z.string().max(2048).describe('url').meta({ control: 'url' }),
    title: z.string().max(200).describe('title'),
    caption: z.string().max(300).optional().describe('caption'),
  }),
  defaults: { url: '', title: '' },
  allowedChildren: [],
  styles: ['borderRadius', 'maxWidth', 'hidden'],
  render: (block, ctx) => {
    const { title, caption } = block.props;
    const source = videoSource(block.props.url);
    const name = title.trim() || ctx.strings.videoPlaceholder;
    const figcaption = caption?.trim() ? `<figcaption>${ctx.esc(caption.trim())}</figcaption>` : '';
    let player: string;
    if (!source || ctx.mode === 'editor') {
      if (!source && ctx.mode === 'publish') return '';
      // The editor never loads players from other sites: a box with the title stands in.
      player = `<div class="t-video__placeholder">${ctx.esc(name)}</div>`;
    } else if (source.kind === 'embed') {
      player =
        `<div class="t-video__frame"><iframe src="${ctx.esc(source.src)}" title="${ctx.esc(name)}"` +
        ' loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe></div>';
    } else {
      player =
        `<video controls preload="metadata" src="${ctx.esc(source.src)}">` +
        `<a href="${ctx.esc(source.src)}">${ctx.esc(ctx.strings.videoLink)}</a></video>`;
    }
    return `<figure class="${ctx.cls(block)}"${ctx.attrs(block)}>${player}${figcaption}</figure>`;
  },
  css: [
    ':where(.t-video) { margin: 0; }',
    ':where(.t-video__frame) { position: relative; aspect-ratio: 16 / 9; }',
    ':where(.t-video__frame iframe) { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; border-radius: var(--radius-md); }',
    ':where(.t-video video) { width: 100%; border-radius: var(--radius-md); }',
    ':where(.t-video figcaption) { margin-top: var(--space-2); font-size: var(--text-sm); }',
    ':where(.t-video__placeholder) { display: grid; place-items: center; aspect-ratio: 16 / 9; padding: var(--space-4); border: 2px dashed currentColor; border-radius: var(--radius-md); text-align: center; }',
  ].join('\n'),
  a11y: [
    {
      id: 'video-title',
      check: (block) => (block.props.title.trim() ? null : { severity: 'error' }),
    },
    {
      id: 'video-url',
      check: (block) => (videoSource(block.props.url) ? null : { severity: 'warning' }),
    },
  ],
  sketch: [{ shape: 'rectangle', contains: 'triangle', score: 0.9 }],
  docs: {
    purpose: 'A video from YouTube or Vimeo, or a video file, with a title for screen readers.',
    whenToUse:
      'Give every video a title that says what it shows. Prefer videos with captions (WCAG 1.2.2).',
    example: { url: 'https://youtu.be/dQw4w9WgXcQ', title: 'Как печем хляб' },
  },
  labels: {
    bg: {
      name: 'Видео',
      description: 'Видео от YouTube, Vimeo или видеофайл.',
      props: {
        url: {
          label: 'Адрес на видеото',
          help: 'Адрес от YouTube или Vimeo, или на видеофайл (.mp4).',
        },
        title: {
          label: 'Заглавие на видеото',
          help: 'Какво показва видеото — екранните четци го казват. Изберете видео със субтитри, ако може.',
        },
        caption: { label: 'Надпис под видеото' },
      },
    },
    en: {
      name: 'Video',
      description: 'A video from YouTube or Vimeo, or a video file.',
      props: {
        url: {
          label: 'Video address',
          help: 'A YouTube or Vimeo address, or a video file (.mp4).',
        },
        title: {
          label: 'Video title',
          help: 'What the video shows; screen readers say it. Choose a video with captions if you can.',
        },
        caption: { label: 'Caption' },
      },
    },
  },
});
