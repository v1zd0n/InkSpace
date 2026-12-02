import { type DesignTokens, type Page, walk } from '@ssb/schema';

import { parseProps } from './a11y.js';
import type { BlockRegistry } from './registry.js';

/**
 * The fonts a site needs: its theme's heading and body fonts, then those its blocks ask for (the
 * handwriting of a heading's accent word), each once. The preview and the build load these, so a
 * handwriting font is downloaded only by sites that use it.
 */
export function siteFontIds(
  tokens: DesignTokens,
  pages: readonly Page[],
  registry: BlockRegistry,
): string[] {
  const ids = new Set<string>([tokens.fonts.heading, tokens.fonts.body]);
  for (const page of pages) {
    walk(page.root, (block) => {
      const definition = registry.get(block.type);
      if (!definition?.fonts) return;
      const props = parseProps(definition, block);
      if (props) for (const id of definition.fonts({ ...block, props })) ids.add(id);
    });
  }
  return [...ids];
}
