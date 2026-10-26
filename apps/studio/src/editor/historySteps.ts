import {
  applyOps,
  applySiteOps,
  type DesignTokens,
  findBlock,
  type Operation,
  type Page,
  type SiteOperation,
} from '@ssb/schema';

import type { History, HistoryEntry } from './editorStore';

/** Every step of the history in the order it was made: the done ones, then the undone ones. */
export function allSteps(history: History): HistoryEntry[] {
  return [...history.past, ...[...history.future].reverse()];
}

/** The ids of the blocks an operation touches. */
function touched(op: Operation): string[] {
  switch (op.type) {
    case 'insert':
      return [op.block.id, op.parentId];
    case 'move':
      return [op.id, op.newParentId];
    default:
      return [op.id];
  }
}

/** The page at a step of the history, and what is different there. */
export interface PageAtStep {
  page: Page;
  tokens: DesignTokens;
  /** Blocks that differ between that step and now, which are on the page at that step. */
  changed: string[];
  /** The page operations from now to that step, in order (empty for now itself). */
  pageOps: Operation[];
  /** The site operations from now to that step, in order. */
  siteOps: SiteOperation[];
}

/**
 * The page and the design tokens as they were (or will be again) at `step` of the history: 0 is
 * before the first step, the number of done steps is now. Only a copy: nothing is changed.
 */
export function pageAtStep(
  page: Page,
  tokens: DesignTokens,
  history: History,
  step: number,
): PageAtStep {
  const steps = allSteps(history);
  const now = history.past.length;
  const target = Math.max(0, Math.min(step, steps.length));
  const pageOps: Operation[] = [];
  const siteOps: SiteOperation[] = [];
  // Back: each step's undoing operations, newest step first. Forward: each step's operations.
  const walked =
    target < now
      ? steps
          .slice(target, now)
          .reverse()
          .map((entry) => ({ scope: entry.scope, ops: entry.inverses }))
      : steps.slice(now, target).map((entry) => ({ scope: entry.scope, ops: entry.ops }));
  for (const { scope, ops } of walked) {
    if (scope === 'page') pageOps.push(...(ops as Operation[]));
    else siteOps.push(...(ops as SiteOperation[]));
  }
  const atPage = pageOps.length ? applyOps(page, pageOps).page : page;
  const atTokens = siteOps.length ? applySiteOps(tokens, siteOps).tokens : tokens;
  const changed = [...new Set(pageOps.flatMap(touched))].filter(
    (id) => id !== atPage.root.id && findBlock(atPage, id) !== undefined,
  );
  return { page: atPage, tokens: atTokens, changed, pageOps, siteOps };
}

/** "преди 3 минути": how long ago a step was made, in the UI language; `justNow` within a minute. */
export function stepAge(
  at: number | undefined,
  now: number,
  language: string,
  justNow: string,
): string | null {
  if (at === undefined) return null;
  const seconds = Math.round((at - now) / 1000);
  if (Math.abs(seconds) < 60) return justNow;
  const format = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return format.format(minutes, 'minute');
  return format.format(Math.round(minutes / 60), 'hour');
}
