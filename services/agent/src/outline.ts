import { type Block, type Page, walk } from '@ssb/schema';

const summaryProps = ['text', 'label', 'alt', 'caption', 'title'] as const;

function summary(block: Block): string {
  for (const key of summaryProps) {
    const value = block.props[key];
    if (typeof value === 'string' && value.trim()) {
      const text = value.replace(/\s+/g, ' ').trim();
      return `: ${text.length > 80 ? `${text.slice(0, 79)}…` : text}`;
    }
  }
  return '';
}

/**
 * Like `outline` of @ssb/schema, with every block's id in brackets: the model needs the ids
 * to name blocks in operations.
 */
export function pageOutline(page: Page): string {
  const lines = [`Page "${page.title}" (/${page.slug})`];
  walk(page.root, (block, { depth }) => {
    const level = typeof block.props.level === 'number' ? ` h${block.props.level}` : '';
    lines.push(`${'  '.repeat(depth + 1)}[${block.id}] ${block.type}${level}${summary(block)}`);
  });
  return lines.join('\n');
}
