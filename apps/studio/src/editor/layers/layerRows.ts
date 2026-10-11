import type { Block } from '@ssb/schema';
import type { TFunction } from 'i18next';

import { blockTypeName } from '../blockLabels';

/** One visible row of the layers tree, with what the ARIA tree pattern needs. */
export interface LayerRow {
  block: Block;
  /** aria-level: 1 for blocks directly in the page. */
  level: number;
  /** aria-posinset and aria-setsize: position among its siblings. */
  posInSet: number;
  setSize: number;
  /** null for blocks directly in the page. */
  parentId: string | null;
  hasChildren: boolean;
  expanded: boolean;
}

/** The rows people can see: the page's blocks, without the children of collapsed blocks. */
export function visibleRows(root: Block, collapsed: ReadonlySet<string>): LayerRow[] {
  const rows: LayerRow[] = [];
  const add = (blocks: readonly Block[], level: number, parentId: string | null) => {
    blocks.forEach((block, index) => {
      const hasChildren = block.children.length > 0;
      const expanded = hasChildren && !collapsed.has(block.id);
      rows.push({
        block,
        level,
        posInSet: index + 1,
        setSize: blocks.length,
        parentId,
        hasChildren,
        expanded,
      });
      if (expanded) add(block.children, level + 1, block.id);
    });
  };
  add(root.children, 1, null);
  return rows;
}

const summaryProps = ['text', 'label', 'alt', 'caption', 'title'] as const;

/** A short summary of what a block shows, e.g. its text or image description. */
export function blockSummary(block: Block, maxLength = 60): string | undefined {
  for (const key of summaryProps) {
    const value = block.props[key];
    if (typeof value === 'string' && value.trim()) {
      const text = value.replace(/\s+/g, ' ').trim();
      return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
    }
  }
  return undefined;
}

/**
 * A block as one sentence for the layers tree and for screen readers:
 * "Заглавие, ниво 1: Моята история", "Секция „За мен“", "Снимка: Котка на прозореца".
 */
export function layerLabel(block: Block, language: string, t: TFunction): string {
  const level =
    block.type === 'heading' && typeof block.props.level === 'number'
      ? `, ${t('editor.layers.level', { level: block.props.level })}`
      : '';
  const name = block.meta?.name ? ` ${t('editor.layers.named', { name: block.meta.name })}` : '';
  const summary = blockSummary(block);
  return `${blockTypeName(block.type, language)}${level}${name}${summary ? `: ${summary}` : ''}`;
}
