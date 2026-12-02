import type { Block, DesignTokens, Page } from '@ssb/schema';

/** The parts of a home page that the little picture of a project card draws, top to bottom. */
export const previewKinds = [
  'navigation',
  'hero',
  'text',
  'columns',
  'picture',
  'form',
  'footer',
] as const;
export type PreviewKind = (typeof previewKinds)[number];

/** What a project card needs to draw its site: the theme's colours and the home page's parts. */
export interface ProjectPreview {
  colours: { background: string; text: string; primary: string };
  blocks: PreviewKind[];
}

/** At most this many parts: a card's picture is small. */
const MAX_PARTS = 6;

function* descendants(block: Block): Generator<Block> {
  for (const child of block.children) {
    yield child;
    yield* descendants(child);
  }
}

/** What one top-level block of a page looks like from afar. */
function kindOf(block: Block, first: boolean): PreviewKind {
  if (block.type === 'navigation') return 'navigation';
  if (block.type === 'footer' || block.type === 'spacer-footer') return 'footer';
  const types = new Set([block.type, ...[...descendants(block)].map((child) => child.type)]);
  if (types.has('contact-form')) return 'form';
  const bigTitle = [block, ...descendants(block)].some(
    (child) => child.type === 'heading' && child.props.level === 1,
  );
  if (first && (bigTitle || types.has('button'))) return 'hero';
  if (
    ['gallery', 'image', 'video', 'illustration', 'scene', 'sticker'].some((type) =>
      types.has(type),
    )
  ) {
    return 'picture';
  }
  if (['columns', 'column', 'card', 'feature', 'stats'].some((type) => types.has(type))) {
    return 'columns';
  }
  return 'text';
}

/**
 * The little picture of a site on its project card: the colours of its theme and what its home
 * page is made of (menu, a big banner, text, columns, pictures, a form, the footer). Spacers,
 * dividers and empty sections are left out.
 */
export function projectPreview(tokens: DesignTokens, home: Page | null): ProjectPreview {
  const { background, text, primary } = tokens.colors;
  const blocks: PreviewKind[] = [];
  let first = true;
  for (const block of home?.root.children ?? []) {
    if (blocks.length === MAX_PARTS) break;
    if (block.type === 'spacer' || block.type === 'divider') continue;
    const empty =
      (block.type === 'section' || block.type === 'columns') && block.children.length === 0;
    if (empty) continue;
    const kind = kindOf(block, first);
    if (kind !== 'navigation') first = false;
    blocks.push(kind);
  }
  return { colours: { background, text, primary }, blocks };
}
