import type { BlockRegistry } from '@ssb/blocks';
import { type Block, blockSchema, createPage, validate, walk } from '@ssb/schema';
import { z } from 'zod';

import { blocksToOutline } from './evaluate/metrics.js';
import type { ExpectedBlock } from './evaluate/testSet.js';
import { shapeParts } from './palette.js';
import type { Sketch } from './types.js';

/**
 * "Подобри с изкуствен интелект" (A23): what goes to an AI model with a drawing – a picture of
 * the sheet, the draft the pipeline made of it and the blocks it may use – and how its answer is
 * checked and compared with the draft. The model only proposes: nothing reaches the page unless
 * it passes `checkImprovement` and the person accepts it.
 */

/** A block the model may use: its type, what it is for, when to use it and what it may hold. */
export interface CatalogueEntry {
  type: string;
  purpose: string;
  whenToUse: string;
  allowedChildren: string[];
}

/** Every block a page may have, from the block definitions (the page itself left out). */
export function blockCatalogue(registry: BlockRegistry): CatalogueEntry[] {
  return registry
    .all()
    .filter((definition) => definition.type !== 'page')
    .map((definition) => ({
      type: definition.type,
      purpose: definition.docs.purpose,
      whenToUse: definition.docs.whenToUse,
      allowedChildren: [...definition.allowedChildren],
    }));
}

/** More blocks than any drawn page has, fewer than a runaway answer. */
export const maxImprovedBlocks = 300;

export type CheckedImprovement =
  | { ok: true; blocks: Block[] }
  | { ok: false; problem: 'invalid_shape' | 'empty' | 'too_many' | 'invalid_page' };

/**
 * Whether a model's answer is the top-level blocks of a valid page: the page format (Zod), at
 * most `maxImprovedBlocks` blocks, known types with valid props in allowed places, unique ids.
 * Anything else is refused as a whole, so no half-checked block reaches the page.
 */
export function checkImprovement(answer: unknown, registry: BlockRegistry): CheckedImprovement {
  const parsed = z.array(blockSchema).safeParse(answer);
  if (!parsed.success) return { ok: false, problem: 'invalid_shape' };
  if (parsed.data.length === 0) return { ok: false, problem: 'empty' };
  let count = 0;
  for (const block of parsed.data) {
    walk(block, () => {
      count += 1;
    });
  }
  if (count > maxImprovedBlocks) return { ok: false, problem: 'too_many' };
  const page = createPage({ id: 'improved', title: 'improved', children: parsed.data });
  if (!validate(page, registry).ok) return { ok: false, problem: 'invalid_page' };
  return { ok: true, blocks: parsed.data };
}

/** One difference between the draft and the improved page, in reading order (from 1). */
export type OutlineChange =
  | { kind: 'changed'; from: string; to: string; position: number }
  | { kind: 'added'; type: string; position: number }
  | { kind: 'removed'; type: string; position: number };

interface Entry {
  type: string;
  depth: number;
}

const flatten = (outline: readonly ExpectedBlock[], depth = 0): Entry[] =>
  outline.flatMap((block) => [
    { type: block.type, depth },
    ...flatten(block.children ?? [], depth + 1),
  ]);

/**
 * What the improved page does differently, block by block: the two outlines are lined up by
 * their longest common subsequence (type and depth); a block removed and another added at the
 * same place and depth is one block changed. Positions are in the improved page's reading order
 * (in the draft's for removed blocks).
 */
export function outlineChanges(
  draft: readonly Block[],
  improved: readonly Block[],
): OutlineChange[] {
  const a = flatten(blocksToOutline(draft));
  const b = flatten(blocksToOutline(improved));
  const same = (x: Entry, y: Entry) => x.type === y.type && x.depth === y.depth;
  const lengths = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lengths[i]![j] = same(a[i]!, b[j]!)
        ? lengths[i + 1]![j + 1]! + 1
        : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
    }
  }
  type Step = { op: 'keep' } | { op: 'remove'; at: number } | { op: 'add'; at: number };
  const steps: Step[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(a[i]!, b[j]!)) {
      steps.push({ op: 'keep' });
      i += 1;
      j += 1;
    } else if (j < b.length && (i === a.length || lengths[i]![j + 1]! >= lengths[i + 1]![j]!)) {
      steps.push({ op: 'add', at: j });
      j += 1;
    } else {
      steps.push({ op: 'remove', at: i });
      i += 1;
    }
  }

  const changes: OutlineChange[] = [];
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index]!;
    const next = steps[index + 1];
    if (step.op === 'keep') continue;
    // A removal next to an addition at the same depth is one block whose type changed.
    if (next && next.op !== 'keep' && next.op !== step.op) {
      const removed = step.op === 'remove' ? step.at : (next as { at: number }).at;
      const added = step.op === 'add' ? step.at : (next as { at: number }).at;
      if (a[removed]!.depth === b[added]!.depth) {
        changes.push({
          kind: 'changed',
          from: a[removed]!.type,
          to: b[added]!.type,
          position: added + 1,
        });
        index += 1;
        continue;
      }
    }
    changes.push(
      step.op === 'add'
        ? { kind: 'added', type: b[step.at]!.type, position: step.at + 1 }
        : { kind: 'removed', type: a[step.at]!.type, position: step.at + 1 },
    );
  }
  return changes;
}

/** What the stand-in changed, for its notes. */
export type StandInRule = 'footer' | 'heading' | 'mainHeading';

const copy = (blocks: readonly Block[]): Block[] => JSON.parse(JSON.stringify(blocks)) as Block[];

const headingText = (text: unknown) => {
  const words = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
  return words ? words.slice(0, 200) : 'Заглавие';
};

/**
 * A stand-in for the AI model until B's service answers (the studio's mock API and the accuracy
 * report use it). It knows how pages are built, not what was drawn:
 * 1. the last of several top-level parts, a section of only texts and buttons, is the footer;
 * 2. a section that starts with a text and has no heading starts with a heading;
 * 3. the page has one main heading (level 1): the first heading.
 */
export function standInImprovement(draft: readonly Block[]): {
  blocks: Block[];
  rules: StandInRule[];
} {
  const blocks = copy(draft);
  const rules: StandInRule[] = [];

  // First the footer: its texts need no heading.
  const last = blocks.at(-1);
  const plain = (block: Block) => block.type === 'text' || block.type === 'button';
  if (
    blocks.length > 1 &&
    last?.type === 'section' &&
    !blocks.some((block) => block.type === 'footer') &&
    last.children.length > 0 &&
    last.children.every(plain)
  ) {
    last.type = 'footer';
    last.props = {};
    rules.push('footer');
  }

  for (const section of blocks.filter((block) => block.type === 'section')) {
    const hasHeading = section.children.some((child) => {
      let found = false;
      walk(child, (block) => {
        if (block.type === 'heading') found = true;
      });
      return found;
    });
    const first = section.children[0];
    if (!hasHeading && first?.type === 'text') {
      first.type = 'heading';
      first.props = { text: headingText(first.props.text), level: 2 };
      rules.push('heading');
    }
  }

  const headings: Block[] = [];
  for (const block of blocks) {
    walk(block, (item) => {
      if (item.type === 'heading') headings.push(item);
    });
  }
  // The first heading, as the pipeline itself makes it (A14).
  const main = headings[0];
  for (const heading of headings) {
    const level = heading === main ? 1 : heading.props.level === 1 ? 2 : heading.props.level;
    if (level !== heading.props.level) {
      heading.props = { ...heading.props, level };
      if (!rules.includes('mainHeading')) rules.push('mainHeading');
    }
  }

  return { blocks, rules };
}

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * The sheet as an SVG picture: the strokes as lines and the palette's shapes as they are drawn.
 * For a model that reads pictures where no canvas can draw a PNG (the accuracy report in Node).
 */
export function sketchSvg(sketch: Sketch): string {
  const strokes = sketch.strokes
    .filter((stroke) => stroke.points.length > 0)
    .map(
      (stroke) =>
        `<polyline points="${stroke.points.map(([x, y]) => `${round(x)},${round(y)}`).join(' ')}"/>`,
    );
  const shapes = sketch.shapes.flatMap((shape) =>
    shapeParts(shape).map((part) => {
      if (part.type === 'rect') {
        const { x, y, width, height } = part.box;
        return `<rect x="${round(x)}" y="${round(y)}" width="${round(width)}" height="${round(height)}"/>`;
      }
      if (part.type === 'ellipse') {
        const { x, y, width, height } = part.box;
        return `<ellipse cx="${round(x + width / 2)}" cy="${round(y + height / 2)}" rx="${round(width / 2)}" ry="${round(height / 2)}"/>`;
      }
      const points = part.closed && part.points[0] ? [...part.points, part.points[0]] : part.points;
      return `<polyline points="${points.map((point) => `${round(point.x)},${round(point.y)}`).join(' ')}"/>`;
    }),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sketch.width} ${sketch.height}" width="${sketch.width}" height="${sketch.height}"><rect width="100%" height="100%" fill="#fff"/><g fill="none" stroke="#2a1205" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${[...strokes, ...shapes].join('')}</g></svg>`;
}
