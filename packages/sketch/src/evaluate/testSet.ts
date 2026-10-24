import { z } from 'zod';

import { type PrimitiveKind, primitiveKinds } from '../recognize/templates.js';
import { sketchSchema } from '../schema.js';
import type { Sketch } from '../types.js';

/**
 * The sketch test set (A21). Two kinds of items:
 * - shapes: one symbol each, with the shape it is meant to be – for precision, recall and the
 *   confusion table of the recognizer;
 * - pages: a whole drawn page, with the blocks a person expects – for block accuracy and how
 *   close the produced tree is to the expected one.
 * Every item says where it came from (a person or the synthetic hand), so the report can keep
 * the two apart; people stay anonymous (a code, never a name).
 */

/** An expected block: its type and, for containers, what is inside. */
export interface ExpectedBlock {
  type: string;
  children?: ExpectedBlock[];
}

export const expectedBlockSchema: z.ZodType<ExpectedBlock> = z.lazy(() =>
  z.strictObject({
    type: z.string().min(1).max(60),
    children: z.array(expectedBlockSchema).max(200).optional(),
  }),
);

export const itemSources = ['person', 'synthetic'] as const;
export type ItemSource = (typeof itemSources)[number];

const about = {
  id: z.string().min(1).max(120),
  source: z.enum(itemSources),
  /** An anonymous code of the person who drew it (the same for all their drawings). */
  author: z.string().max(60).optional(),
  device: z.enum(['mouse', 'touch', 'pen']).optional(),
  /** Drawn by someone whose hand shakes (they said so, with consent). */
  tremor: z.boolean().optional(),
  recordedAt: z.string().max(40).optional(),
  /** How it was drawn: on the screen (the default) or on paper and photographed (A22). */
  capture: z.enum(['screen', 'photo']).optional(),
  /** For a photo: the id of the same drawing on the screen, to compare the two. */
  copyOf: z.string().max(120).optional(),
};

const pointSchema = z.object({ x: z.number().finite(), y: z.number().finite() });

export const shapeItemSchema = z.strictObject({
  ...about,
  kind: z.enum(primitiveKinds),
  strokes: z.array(z.array(pointSchema).min(1).max(5_000)).min(1).max(20),
});

export const pageItemSchema = z.strictObject({
  ...about,
  sketch: sketchSchema,
  /** The page's top-level blocks as a person expects them. */
  expected: z.array(expectedBlockSchema).min(1).max(200),
});

/** One file of the test set (`packages/sketch/test-set/*.json`). */
export const testSetFileSchema = z.strictObject({
  version: z.literal(1),
  shapes: z.array(shapeItemSchema).default([]),
  pages: z.array(pageItemSchema).default([]),
});

export interface ShapeItem {
  id: string;
  source: ItemSource;
  author?: string;
  device?: 'mouse' | 'touch' | 'pen';
  tremor?: boolean;
  recordedAt?: string;
  capture?: 'screen' | 'photo';
  copyOf?: string;
  kind: PrimitiveKind;
  strokes: { x: number; y: number }[][];
}

export interface PageItem {
  id: string;
  source: ItemSource;
  author?: string;
  device?: 'mouse' | 'touch' | 'pen';
  tremor?: boolean;
  recordedAt?: string;
  capture?: 'screen' | 'photo';
  copyOf?: string;
  sketch: Sketch;
  expected: ExpectedBlock[];
}

export interface TestSet {
  shapes: ShapeItem[];
  pages: PageItem[];
}

/** Several files as one test set; ids must be unique across them. */
export function mergeTestSets(files: readonly unknown[]): TestSet {
  const set: TestSet = { shapes: [], pages: [] };
  const ids = new Set<string>();
  for (const file of files) {
    const parsed = testSetFileSchema.parse(file);
    for (const item of [...parsed.shapes, ...parsed.pages]) {
      if (ids.has(item.id)) throw new Error(`Test set item "${item.id}" appears twice`);
      ids.add(item.id);
    }
    set.shapes.push(...(parsed.shapes as ShapeItem[]));
    set.pages.push(...(parsed.pages as PageItem[]));
  }
  return set;
}

/** An outline in plain text: one block per line, two spaces of indent per level. */
export function outlineToText(blocks: readonly ExpectedBlock[], depth = 0): string {
  return blocks
    .map(
      (block) =>
        `${'  '.repeat(depth)}${block.type}${block.children?.length ? `\n${outlineToText(block.children, depth + 1)}` : ''}`,
    )
    .join('\n');
}

export type OutlineProblem =
  | { code: 'empty' }
  | { code: 'indent'; line: number }
  | { code: 'unknownType'; line: number; type: string };

/**
 * Reads the outline people type in the labelling page (see `outlineToText`). Lines may be
 * indented by any even number of spaces, one level deeper than the line above at most.
 */
export function textToOutline(
  text: string,
  knownTypes?: ReadonlySet<string>,
): { blocks: ExpectedBlock[] } | { problem: OutlineProblem } {
  const lines = text
    .split(/\r?\n/)
    .map((line, index) => ({ line: index + 1, raw: line.replace(/\t/g, '  ') }))
    .filter(({ raw }) => raw.trim());
  if (lines.length === 0) return { problem: { code: 'empty' } };
  const root: ExpectedBlock = { type: 'page', children: [] };
  const stack: { depth: number; block: ExpectedBlock }[] = [{ depth: -1, block: root }];
  for (const { line, raw } of lines) {
    const spaces = raw.length - raw.trimStart().length;
    if (spaces % 2 !== 0) return { problem: { code: 'indent', line } };
    const depth = spaces / 2;
    while (stack.at(-1)!.depth >= depth) stack.pop();
    const parent = stack.at(-1)!;
    if (depth > parent.depth + 1) return { problem: { code: 'indent', line } };
    const type = raw.trim().toLowerCase();
    if (knownTypes && !knownTypes.has(type))
      return { problem: { code: 'unknownType', line, type } };
    const block: ExpectedBlock = { type };
    (parent.block.children ??= []).push(block);
    stack.push({ depth, block });
  }
  return { blocks: root.children ?? [] };
}
