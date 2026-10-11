import { newBlock } from '@ssb/blocks';
import { type Block, type BlockMeta, type Operation, type Page, walk } from '@ssb/schema';

import type { BlockCandidate } from '../meaning/engine.js';
import { isInside } from '../meaning/relations.js';
import type { Box } from '../types.js';
import { alignmentIn, columnSpans, nearestSpaceToken, spacerSize } from './grid.js';
import { type CutNode, xyCut } from './xyCut.js';

/**
 * Step 5 of the pipeline (A14): block candidates become a block tree in the page format.
 *
 * - Containers: a section or footer holds every candidate whose box lies inside it.
 * - The menu goes first on the page (it is the header), footers go last.
 * - Everything else is read with the XY-cut: rows top to bottom, columns side by side. A row of
 *   several columns becomes a columns block with spans on the 12-column grid; on phones the
 *   columns stack (a rule of the blocks). Loose content between drawn sections is gathered into
 *   sections of its own, because content blocks live in sections.
 * - Text and headings get the alignment they were drawn with; columns get the gap they were
 *   drawn with (nearest spacing token); a large empty band becomes a spacer.
 * - The first heading is the page's main heading (level 1), the others level 2, so the page has
 *   one h1 and no skipped levels.
 * - Every block remembers in its meta that it came from the sketch, how sure the recognizer was
 *   and what else it could be (for "Did you mean…?", A15).
 */

interface Item {
  candidate: BlockCandidate;
  box: Box;
  /** For sections and footers: the candidates inside. */
  inner: Item[];
}

const containerTypes = new Set(['section', 'footer']);
const alignable = new Set(['heading', 'text']);

function metaOf(candidate: BlockCandidate): BlockMeta {
  const alternatives = candidate.alternatives.map((item) => item.type).slice(0, 3);
  return {
    source: 'sketch',
    confidence: candidate.confidence,
    ...(alternatives.length && { alternatives }),
  };
}

/** Nests candidates into the smallest section or footer that holds them. */
function nest(candidates: readonly BlockCandidate[]): Item[] {
  const items = candidates.map((candidate) => ({
    candidate,
    box: candidate.box,
    inner: [] as Item[],
  }));
  const top: Item[] = [];
  for (const item of items) {
    // The menu and footers always stay on the page itself.
    if (item.candidate.type === 'navigation' || item.candidate.type === 'footer') {
      top.push(item);
      continue;
    }
    const holders = items.filter(
      (other) =>
        other !== item && containerTypes.has(other.candidate.type) && isInside(item.box, other.box),
    );
    if (holders.length === 0) {
      top.push(item);
      continue;
    }
    const smallest = holders.reduce((best, other) =>
      other.box.width * other.box.height < best.box.width * best.box.height ? other : best,
    );
    smallest.inner.push(item);
  }
  return top;
}

/** All content items of an item: itself, or for a section inside a column, what it holds. */
function flatten(item: Item): Item[] {
  return item.candidate.type === 'section' ? item.inner.flatMap(flatten) : [item];
}

function contentBlock(item: Item, container: Box): Block[] {
  if (containerTypes.has(item.candidate.type)) {
    // A section drawn inside another or inside a column: its content joins the outer layout.
    return layoutContent(item.inner.flatMap(flatten), item.box);
  }
  const block = newBlock(item.candidate.type, { meta: metaOf(item.candidate) });
  if (alignable.has(item.candidate.type)) {
    const align = alignmentIn(item.box, container);
    if (align !== 'left')
      block.style = { ...block.style, base: { ...block.style.base, textAlign: align } };
  }
  return [block];
}

function gapBetweenRows(previous: CutNode<Item>, next: CutNode<Item>): number {
  return next.box.y - (previous.box.y + previous.box.height);
}

/** Blocks for a cut tree inside a container (a section, a column or a footer). */
function fromCut(node: CutNode<Item>, container: Box): Block[] {
  if (node.kind === 'item') return contentBlock(node.item, container);
  if (node.kind === 'rows') {
    const blocks: Block[] = [];
    node.children.forEach((child, index) => {
      const previous = node.children[index - 1];
      const size = previous ? spacerSize(gapBetweenRows(previous, child)) : null;
      if (size) blocks.push(newBlock('spacer', { props: { size } }));
      blocks.push(...fromCut(child, container));
    });
    return blocks;
  }
  const spans = columnSpans(node.children.map((child) => child.box.width));
  const gaps = node.children
    .slice(1)
    .map(
      (child, index) =>
        child.box.x - (node.children[index]!.box.x + node.children[index]!.box.width),
    );
  const averageGap = gaps.length ? gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length : 0;
  return [
    newBlock('columns', {
      style: { base: { gap: nearestSpaceToken(Math.max(averageGap, 0)) } },
      children: node.children.map((child, index) =>
        newBlock('column', {
          style: { base: { span: spans[index]! } },
          children: fromCut(child, child.box),
        }),
      ),
    }),
  ];
}

function layoutContent(items: readonly Item[], container: Box): Block[] {
  if (items.length === 0) return [];
  return fromCut(xyCut(items), container);
}

function sectionFrom(item: Item): Block {
  const block = newBlock('section', {
    meta: metaOf(item.candidate),
    children: layoutContent(item.inner.flatMap(flatten), item.box),
  });
  const first = item.inner.length ? Math.min(...item.inner.map((inner) => inner.box.y)) : null;
  if (first !== null && first - item.box.y > 0) {
    block.style = { base: { paddingBlock: nearestSpaceToken(first - item.box.y) } };
  }
  return block;
}

function footerFrom(item: Item): Block {
  return newBlock('footer', {
    meta: metaOf(item.candidate),
    children: layoutContent(item.inner.flatMap(flatten), item.box),
  });
}

/** The main heading first, the rest one level below, in reading order. */
function levelHeadings(blocks: readonly Block[]): void {
  let first = true;
  for (const block of blocks) {
    walk(block, (child) => {
      if (child.type !== 'heading') return;
      child.props = { ...child.props, level: first ? 1 : 2 };
      first = false;
    });
  }
}

/**
 * The page's top-level blocks for a set of candidates (A13's output) on a sheet of `width`
 * units: the menu, sections (drawn ones and ones gathered around loose content), footers.
 */
export function buildLayout(candidates: readonly BlockCandidate[], width: number): Block[] {
  const top = nest(candidates);
  const menus = top.filter((item) => item.candidate.type === 'navigation');
  const footers = top.filter((item) => item.candidate.type === 'footer');
  const rest = top.filter((item) => !menus.includes(item) && !footers.includes(item));
  const page: Box = { x: 0, y: 0, width, height: Infinity };

  const blocks: Block[] = [];
  const firstMenu = menus[0];
  if (firstMenu) blocks.push(newBlock('navigation', { meta: metaOf(firstMenu.candidate) }));

  if (rest.length) {
    const cut = xyCut(rest);
    const rows = cut.kind === 'rows' ? cut.children : [cut];
    // Loose content of consecutive rows shares one section.
    let loose: CutNode<Item>[] = [];
    const flushLoose = () => {
      if (!loose.length) return;
      const children = loose.flatMap((row, index) => {
        const previous = loose[index - 1];
        const size = previous ? spacerSize(gapBetweenRows(previous, row)) : null;
        return [...(size ? [newBlock('spacer', { props: { size } })] : []), ...fromCut(row, page)];
      });
      blocks.push(newBlock('section', { children }));
      loose = [];
    };
    for (const row of rows) {
      if (row.kind === 'item' && row.item.candidate.type === 'section') {
        flushLoose();
        blocks.push(sectionFrom(row.item));
      } else {
        loose.push(row);
      }
    }
    flushLoose();
  }

  for (const footer of footers) blocks.push(footerFrom(footer));
  levelHeadings(blocks);
  return blocks;
}

/**
 * Operations that replace the page's blocks with the new ones in one step: every current block
 * is removed, then the new ones are inserted, so "undo" brings the old page back.
 */
export function replaceOperations(page: Page, blocks: readonly Block[]): Operation[] {
  const removals: Operation[] = [...page.root.children]
    .reverse()
    .map((child) => ({ type: 'remove', id: child.id }));
  const inserts: Operation[] = blocks.map((block, index) => ({
    type: 'insert',
    parentId: page.root.id,
    index,
    block,
  }));
  return [...removals, ...inserts];
}
