import { type Block, type Page, walk } from '@ssb/schema';
import type { TFunction } from 'i18next';

import { blockTypeName } from '../blockLabels';

/** One thing a screen reader says, and the block it comes from. */
export interface Utterance {
  blockId: string;
  text: string;
  /** Something the visitor misses here (a picture without a description). */
  problem: boolean;
}

/** Props that are addresses or settings, not words a visitor hears. */
const silentProps = new Set(['src', 'href', 'anchor', 'icon', 'drawing', 'image', 'target']);

/** The words of a block's own props, in order. */
function wordsOf(block: Block): string {
  return (
    Object.entries(block.props)
      .filter(([key, value]) => typeof value === 'string' && value.trim() && !silentProps.has(key))
      .map(([, value]) => (value as string).replace(/\s+/g, ' ').trim())
      // Addresses, and settings such as "primary" or "left", are not heard.
      .filter((value) => !/^(https?:|mailto:|tel:|\/|#)/.test(value) && !/^[a-z0-9-]+$/.test(value))
      .join('. ')
  );
}

/**
 * What a screen reader says on the page, in reading order: every block that holds words or a
 * picture, as a visitor hears it ("Заглавие, ниво 1: …", "Снимка: …"). Decorative pictures are
 * passed over like a screen reader passes them; a picture without a description is said as such
 * and counted as a problem.
 */
export function readingOrder(page: Page, language: string, t: TFunction): Utterance[] {
  const said: Utterance[] = [];
  walk(page.root, (block) => {
    if (block.id === page.root.id || block.children.length > 0) return undefined;
    const name = blockTypeName(block.type, language);
    if (block.type === 'image') {
      if (block.props.decorative === true) return undefined;
      const alt = typeof block.props.alt === 'string' ? block.props.alt.trim() : '';
      said.push(
        alt
          ? { blockId: block.id, text: t('visitor.reader.image', { alt }), problem: false }
          : { blockId: block.id, text: t('visitor.reader.imageNoAlt'), problem: true },
      );
      return undefined;
    }
    if (block.type === 'heading') {
      said.push({
        blockId: block.id,
        text: t('visitor.reader.heading', {
          level: block.props.level,
          text: wordsOf(block),
        }),
        problem: false,
      });
      return undefined;
    }
    const words = wordsOf(block);
    // Plain text is just read; anything else is named first, as a screen reader names it.
    if (words) {
      said.push({
        blockId: block.id,
        text: block.type === 'text' ? words : `${name}: ${words}`,
        problem: false,
      });
    }
    return undefined;
  });
  return said;
}
