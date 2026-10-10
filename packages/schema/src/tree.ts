import type { Block } from './block.js';
import type { Page } from './page.js';

export interface BlockLocation {
  block: Block;
  /** The parent block; null for the root. */
  parent: Block | null;
  /** Position in the parent's children; 0 for the root. */
  index: number;
  /** Ancestors from the root down to the parent. */
  ancestors: Block[];
}

function rootOf(tree: Block | Page): Block {
  return 'root' in tree ? tree.root : tree;
}

/** Finds a block by id in a page or block tree. */
export function findBlock(tree: Block | Page, id: string): BlockLocation | undefined {
  const search = (block: Block, ancestors: Block[], index: number): BlockLocation | undefined => {
    if (block.id === id) {
      return { block, parent: ancestors.at(-1) ?? null, index, ancestors };
    }
    const path = [...ancestors, block];
    for (const [childIndex, child] of block.children.entries()) {
      const found = search(child, path, childIndex);
      if (found) return found;
    }
    return undefined;
  };
  return search(rootOf(tree), [], 0);
}

export interface WalkInfo {
  parent: Block | null;
  index: number;
  depth: number;
}

/**
 * Visits every block in document order: a block, then its children. Return `false` from the
 * visitor to skip the children of that block.
 */
export function walk(root: Block, visit: (block: Block, info: WalkInfo) => boolean | void): void {
  const step = (block: Block, info: WalkInfo) => {
    if (visit(block, info) === false) return;
    block.children.forEach((child, index) =>
      step(child, { parent: block, index, depth: info.depth + 1 }),
    );
  };
  step(root, { parent: null, index: 0, depth: 0 });
}

/** Every block id in a subtree, in document order. */
export function allBlockIds(root: Block): string[] {
  const ids: string[] = [];
  walk(root, (block) => {
    ids.push(block.id);
  });
  return ids;
}

/** Props that best say what a block shows, in order of preference. */
const summaryProps = ['text', 'label', 'alt', 'caption', 'title'] as const;
const summaryLength = 60;

function summary(block: Block): string | undefined {
  for (const key of summaryProps) {
    const value = block.props[key];
    if (typeof value === 'string' && value.trim()) {
      const text = value.replace(/\s+/g, ' ').trim();
      return text.length > summaryLength ? `${text.slice(0, summaryLength - 1)}…` : text;
    }
  }
  return undefined;
}

function describeLine(block: Block): string {
  const level = typeof block.props.level === 'number' ? ` h${block.props.level}` : '';
  const name = block.meta?.name ? ` "${block.meta.name}"` : '';
  const text = summary(block);
  return `${block.type}${level}${name}${text ? `: ${text}` : ''}`;
}

/**
 * A short text summary of a page, one line per block, indented by depth. The AI assistant and
 * "describe my page" start from it.
 */
export function outline(page: Page): string {
  const lines = [`Page "${page.title}" (/${page.slug})`];
  walk(page.root, (block, { depth }) => {
    if (depth > 0) lines.push(`${'  '.repeat(depth)}${describeLine(block)}`);
  });
  return lines.join('\n');
}
