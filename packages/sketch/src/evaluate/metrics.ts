import type { Block } from '@ssb/schema';

import type { Recognizer } from '../recognize/classify.js';
import { type PrimitiveKind, primitiveKinds } from '../recognize/templates.js';
import type { Sketch } from '../types.js';
import type { ExpectedBlock, PageItem, ShapeItem } from './testSet.js';

/* ---------- Shapes: precision, recall and the confusion table ---------- */

export interface KindScore {
  /** Drawings of this kind in the test set. */
  support: number;
  /** Drawings recognized as this kind that are this kind. */
  truePositives: number;
  /** Drawings recognized as this kind that are another kind. */
  falsePositives: number;
  /** Drawings of this kind recognized as another kind. */
  falseNegatives: number;
  /** Of what was called this kind, how much was right (1 when nothing was called it). */
  precision: number;
  /** Of the drawings of this kind, how many were found. */
  recall: number;
  f1: number;
}

export interface ShapeMetrics {
  total: number;
  right: number;
  accuracy: number;
  byKind: Record<PrimitiveKind, KindScore>;
  /** confusion[expected][recognized] = how many drawings. */
  confusion: Record<PrimitiveKind, Record<PrimitiveKind, number>>;
}

const ratio = (part: number, whole: number, empty = 1) => (whole === 0 ? empty : part / whole);

export function shapeMetrics(items: readonly ShapeItem[], recognizer: Recognizer): ShapeMetrics {
  const zeros = () =>
    Object.fromEntries(primitiveKinds.map((kind) => [kind, 0])) as Record<PrimitiveKind, number>;
  const confusion = Object.fromEntries(primitiveKinds.map((kind) => [kind, zeros()])) as Record<
    PrimitiveKind,
    Record<PrimitiveKind, number>
  >;
  let right = 0;
  for (const item of items) {
    const found = recognizer.recognizeStrokes(item.strokes).kind;
    confusion[item.kind][found] += 1;
    if (found === item.kind) right += 1;
  }
  const byKind = Object.fromEntries(
    primitiveKinds.map((kind) => {
      const truePositives = confusion[kind][kind];
      const support = primitiveKinds.reduce((sum, other) => sum + confusion[kind][other], 0);
      const called = primitiveKinds.reduce((sum, other) => sum + confusion[other][kind], 0);
      const precision = ratio(truePositives, called);
      const recall = ratio(truePositives, support);
      const score: KindScore = {
        support,
        truePositives,
        falsePositives: called - truePositives,
        falseNegatives: support - truePositives,
        precision,
        recall,
        f1: precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall),
      };
      return [kind, score];
    }),
  ) as Record<PrimitiveKind, KindScore>;
  return { total: items.length, right, accuracy: ratio(right, items.length, 0), byKind, confusion };
}

/* ---------- Pages: trees ---------- */

/** A produced page as an outline of block types, like the expected one. */
export function blocksToOutline(blocks: readonly Block[]): ExpectedBlock[] {
  return blocks.map((block) =>
    block.children.length
      ? { type: block.type, children: blocksToOutline(block.children) }
      : { type: block.type },
  );
}

/** Number of blocks in an outline, at every depth. */
export function countBlocks(blocks: readonly ExpectedBlock[]): number {
  return blocks.reduce((sum, block) => sum + 1 + countBlocks(block.children ?? []), 0);
}

/** Block types in reading order (pre-order): section, heading, text, … */
export function readingOrder(blocks: readonly ExpectedBlock[]): string[] {
  return blocks.flatMap((block) => [block.type, ...readingOrder(block.children ?? [])]);
}

interface Node {
  label: string;
  children: Node[];
}

const toNode = (label: string, blocks: readonly ExpectedBlock[]): Node => ({
  label,
  children: blocks.map((block) => toNode(block.type, block.children ?? [])),
});

/**
 * Tree edit distance (Zhang and Shasha, 1989): the fewest insertions, deletions and relabellings
 * of single blocks that turn one tree into the other, each costing 1. Both outlines hang under a
 * page node, which always matches.
 */
export function treeEditDistance(a: readonly ExpectedBlock[], b: readonly ExpectedBlock[]): number {
  const post = (root: Node) => {
    const labels: string[] = [];
    const leftmost: number[] = [];
    const visit = (node: Node): number => {
      let first = -1;
      for (const child of node.children) {
        const index = visit(child);
        if (first < 0) first = leftmost[index]!;
      }
      labels.push(node.label);
      const index = labels.length - 1;
      leftmost[index] = first < 0 ? index : first;
      return index;
    };
    visit(root);
    // Key roots: the highest node of each leftmost-leaf group.
    const keyroots: number[] = [];
    const seen = new Set<number>();
    for (let index = labels.length - 1; index >= 0; index -= 1) {
      if (!seen.has(leftmost[index]!)) {
        seen.add(leftmost[index]!);
        keyroots.push(index);
      }
    }
    return { labels, leftmost, keyroots: keyroots.sort((x, y) => x - y) };
  };

  const left = post(toNode('page', a));
  const right = post(toNode('page', b));
  const distance: number[][] = left.labels.map(() => right.labels.map(() => 0));

  for (const i of left.keyroots) {
    for (const j of right.keyroots) {
      const li = left.leftmost[i]!;
      const lj = right.leftmost[j]!;
      const rows = i - li + 2;
      const columns = j - lj + 2;
      const forest = Array.from({ length: rows }, () => new Array<number>(columns).fill(0));
      for (let x = 1; x < rows; x += 1) forest[x]![0] = x;
      for (let y = 1; y < columns; y += 1) forest[0]![y] = y;
      for (let x = 1; x < rows; x += 1) {
        for (let y = 1; y < columns; y += 1) {
          const nodeA = li + x - 1;
          const nodeB = lj + y - 1;
          if (left.leftmost[nodeA] === li && right.leftmost[nodeB] === lj) {
            const relabel = left.labels[nodeA] === right.labels[nodeB] ? 0 : 1;
            forest[x]![y] = Math.min(
              forest[x - 1]![y]! + 1,
              forest[x]![y - 1]! + 1,
              forest[x - 1]![y - 1]! + relabel,
            );
            distance[nodeA]![nodeB] = forest[x]![y]!;
          } else {
            const px = left.leftmost[nodeA]! - li;
            const py = right.leftmost[nodeB]! - lj;
            forest[x]![y] = Math.min(
              forest[x - 1]![y]! + 1,
              forest[x]![y - 1]! + 1,
              forest[px]![py]! + distance[nodeA]![nodeB]!,
            );
          }
        }
      }
    }
  }
  return distance[left.labels.length - 1]![right.labels.length - 1]!;
}

/** How close the produced tree is to the expected one: 1 − edit distance / larger size. */
export function treeSimilarity(
  expected: readonly ExpectedBlock[],
  produced: readonly ExpectedBlock[],
): number {
  const size = Math.max(countBlocks(expected), countBlocks(produced));
  return size === 0 ? 1 : Math.max(0, 1 - treeEditDistance(expected, produced) / size);
}

/** Length of the longest common subsequence of two lists. */
export function longestCommonSubsequence(a: readonly string[], b: readonly string[]): number {
  let previous = new Array<number>(b.length + 1).fill(0);
  for (const item of a) {
    const current = [0];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] =
        item === b[j - 1] ? previous[j - 1]! + 1 : Math.max(previous[j]!, current[j - 1]!);
    }
    previous = current;
  }
  return previous[b.length]!;
}

/**
 * How many expected blocks were recognized right: blocks of the expected type in the expected
 * reading order (the longest common subsequence of the two orders).
 */
export function correctBlocks(
  expected: readonly ExpectedBlock[],
  produced: readonly ExpectedBlock[],
): number {
  return longestCommonSubsequence(readingOrder(expected), readingOrder(produced));
}

export interface PageScore {
  id: string;
  expectedBlocks: number;
  producedBlocks: number;
  correctBlocks: number;
  blockAccuracy: number;
  treeSimilarity: number;
}

export interface PageMetrics {
  pages: PageScore[];
  /** All correct blocks / all expected blocks. */
  blockAccuracy: number;
  /** Mean of the pages' tree similarities. */
  treeSimilarity: number;
}

export function pageMetrics(
  items: readonly PageItem[],
  toBlocks: (sketch: Sketch) => readonly Block[],
): PageMetrics {
  const pages = items.map((item): PageScore => {
    const produced = blocksToOutline(toBlocks(item.sketch));
    const expectedBlocks = countBlocks(item.expected);
    const correct = correctBlocks(item.expected, produced);
    return {
      id: item.id,
      expectedBlocks,
      producedBlocks: countBlocks(produced),
      correctBlocks: correct,
      blockAccuracy: ratio(correct, expectedBlocks, 0),
      treeSimilarity: treeSimilarity(item.expected, produced),
    };
  });
  const expected = pages.reduce((sum, page) => sum + page.expectedBlocks, 0);
  const correct = pages.reduce((sum, page) => sum + page.correctBlocks, 0);
  return {
    pages,
    blockAccuracy: ratio(correct, expected, 0),
    treeSimilarity: ratio(
      pages.reduce((sum, page) => sum + page.treeSimilarity, 0),
      pages.length,
      0,
    ),
  };
}
