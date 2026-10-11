import { parseHex, toHex } from '@ssb/a11y';
import {
  type Breakpoint,
  type DesignTokens,
  findBlock,
  type Page,
  parseTokenRef,
} from '@ssb/schema';

import type { ContrastPartner } from '../../components/colour/ColourPicker';
import { styleValueAt } from './fieldValues';

type ColourProperty = 'color' | 'backgroundColor';

/** #rrggbb of a theme colour reference or a colour code; undefined for anything else. */
export function colourOf(tokens: DesignTokens, value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const ref = parseTokenRef(value);
  if (ref?.kind === 'color') return tokens.colors[ref.name];
  const rgb = parseHex(value);
  return rgb ? toHex(rgb) : undefined;
}

/**
 * The colour a block shows in one view: its own value, otherwise the nearest ancestor's
 * (text colour is inherited, and a parent's background shows through), otherwise the theme's.
 */
export function shownColour(
  page: Page,
  blockId: string,
  breakpoint: Breakpoint,
  property: ColourProperty,
  tokens: DesignTokens,
  { includeSelf = true }: { includeSelf?: boolean } = {},
): string {
  const location = findBlock(page, blockId);
  const chain = location
    ? [...(includeSelf ? [location.block] : []), ...[...location.ancestors].reverse()]
    : [];
  for (const block of chain) {
    const colour = colourOf(tokens, styleValueAt(block.style, breakpoint, property).value);
    if (colour) return colour;
  }
  return property === 'color' ? tokens.colors.text : tokens.colors.background;
}

/** What the colour fields of one block need: the colour without a value, and the contrast pair. */
export interface BlockColours {
  /** The colour that shows when the field has no value of its own. */
  fallback(property: ColourProperty): string;
  /** The colour this one is read against: the background for text, the text for a background. */
  partner(property: ColourProperty): ContrastPartner;
}

export function blockColours(
  page: Page,
  blockId: string,
  breakpoint: Breakpoint,
  tokens: DesignTokens,
): BlockColours {
  return {
    // The block's own value from a wider view first, then what it gets from its ancestors.
    fallback: (property) => {
      const block = findBlock(page, blockId)?.block;
      const inherited = block
        ? colourOf(
            tokens,
            styleValueAt({ ...block.style, [breakpoint]: undefined }, breakpoint, property).value,
          )
        : undefined;
      return (
        inherited ??
        shownColour(page, blockId, breakpoint, property, tokens, { includeSelf: false })
      );
    },
    partner: (property) =>
      property === 'color'
        ? {
            colour: shownColour(page, blockId, breakpoint, 'backgroundColor', tokens),
            role: 'text',
          }
        : { colour: shownColour(page, blockId, breakpoint, 'color', tokens), role: 'background' },
  };
}
