import { registry, renderDocument, siteFontIds } from '@ssb/blocks';
import {
  createPage,
  previewWidths,
  tokensSchema,
  type Block,
  type SiteSettings,
  type DesignTokens,
} from '@ssb/schema';

import { previewFontCss } from '../preview/previewFonts';
import type { SiteProposal } from './siteParts';

export function proposalTokens(current: DesignTokens, patch: SiteProposal['tokens']): DesignTokens {
  return tokensSchema.parse({
    colors: { ...current.colors, ...patch.colors },
    fonts: { ...current.fonts, ...patch.fonts },
    spacing: { ...current.spacing, ...patch.spacing },
    radii: { ...current.radii, ...patch.radii },
  });
}

/** Use the rendered glyph bounds: a heading element can fit while its text is cut off. */
function clippedHeadings(doc: Document): string[] {
  const width = doc.documentElement.clientWidth;
  const clipped = [];
  for (const block of doc.querySelectorAll<HTMLElement>('[data-block-type="heading"]')) {
    const heading = block.querySelector<HTMLElement>('.t-heading__title') ?? block;
    const column = heading.closest('.t-scene__plaque') ?? heading;
    const { left, right } = column.getBoundingClientRect();
    const range = doc.createRange();
    range.selectNodeContents(heading);
    if (
      [...range.getClientRects()].some(
        (rect) => rect.left < Math.max(0, left) - 3 || rect.right > Math.min(width, right) + 3,
      )
    ) {
      const id = block.dataset.blockId;
      if (id) clipped.push(id);
    }
  }
  return clipped;
}

async function measure(html: string, width: number): Promise<string[] | null> {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  Object.assign(frame.style, {
    position: 'fixed',
    insetInlineStart: '-10000px',
    width: `${width}px`,
    height: '800px',
    border: '0',
  });
  const ready = new Promise<Document | null>((resolve) => {
    const timeout = setTimeout(() => resolve(null), 3000);
    frame.onload = () => {
      clearTimeout(timeout);
      resolve(frame.contentDocument);
    };
  });
  frame.srcdoc = html;
  document.body.append(frame);
  try {
    const doc = await ready;
    if (!doc?.documentElement.clientWidth) return null;
    if (doc.fonts) {
      let timeout: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        doc.fonts.ready,
        new Promise<void>((resolve) => {
          timeout = setTimeout(resolve, 750);
        }),
      ]);
      clearTimeout(timeout);
    }
    return clippedHeadings(doc);
  } finally {
    frame.remove();
  }
}

export interface SiteLayoutReview {
  proposal: SiteProposal;
  status: 'checked' | 'fixed' | 'clipped' | 'unknown';
}

export async function reviewSiteLayout(
  proposal: SiteProposal,
  current: DesignTokens,
  settings: SiteSettings,
): Promise<SiteLayoutReview> {
  const tokens = proposalTokens(current, proposal.tokens);
  const pageOf = (page: SiteProposal['pages'][number]) =>
    createPage({ id: 'check', title: page.title, children: page.blocks });
  const fonts = await previewFontCss(
    siteFontIds(tokens, proposal.pages.map(pageOf), registry),
  ).catch(() => '');
  const scan = (page: SiteProposal['pages'][number]) => {
    const html = renderDocument(pageOf(page), {
      registry,
      tokens,
      settings,
      mode: 'editor',
      head: `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src 'self' data:; img-src data:"><style>${fonts}</style>`,
    });
    return Promise.all([measure(html, previewWidths.base), measure(html, previewWidths.mobile)]);
  };
  let status: SiteLayoutReview['status'] = 'checked';
  const pages = [];
  for (const page of proposal.pages) {
    const [wide, narrow] = await scan(page);
    if (!wide || !narrow) return { proposal, status: 'unknown' };
    if (!wide.length && !narrow.length) {
      pages.push(page);
      continue;
    }
    const fit = (block: Block): Block => {
      const desktop = wide.includes(block.id);
      const mobile = narrow.includes(block.id);
      return {
        ...block,
        style: {
          ...block.style,
          ...(desktop ? { base: { ...block.style.base, fontSize: 'xl' } } : {}),
          ...(mobile ? { mobile: { ...block.style.mobile, fontSize: 'lg' } } : {}),
        },
        children: block.children.map(fit),
      };
    };
    const adjusted = { ...page, blocks: page.blocks.map(fit) };
    const checked = await scan(adjusted);
    if (checked.some((issues) => issues?.length)) return { proposal, status: 'clipped' };
    if (checked.some((issues) => !issues)) return { proposal, status: 'unknown' };
    pages.push(adjusted);
    status = 'fixed';
  }
  return { proposal: { ...proposal, pages }, status };
}
