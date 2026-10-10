import { type BlockLabels, registry } from '@ssb/blocks';
import type { Block } from '@ssb/schema';

/**
 * Block names and prop labels come with the block definitions (in Bulgarian and English), so a
 * new block brings its own texts and the studio needs no new translation keys for it.
 */
export function blockLabels(type: string, language: string): BlockLabels | undefined {
  const labels = registry.get(type)?.labels;
  return language === 'en' ? labels?.en : labels?.bg;
}

/** Name of a block type in the UI language, e.g. "Заглавие". */
export function blockTypeName(type: string, language: string): string {
  return blockLabels(type, language)?.name ?? type;
}

/** Name of one block: the name people gave it, otherwise its type's name. */
export function blockName(block: Block, language: string): string {
  return block.meta?.name ?? blockTypeName(block.type, language);
}
