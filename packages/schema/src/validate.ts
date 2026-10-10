import type { z } from 'zod';

import type { Block } from './block.js';
import { applyOp, type Operation, OperationError, type OperationErrorCode } from './operations.js';
import { type Page, pageSchema, rootBlockType } from './page.js';

/** What validation needs to know about a block type. @ssb/blocks provides the real definitions. */
export interface BlockDefinitionLike {
  readonly type: string;
  readonly props: z.ZodType;
  readonly allowedChildren: readonly string[];
}

export interface BlockRegistryLike {
  get(type: string): BlockDefinitionLike | undefined;
}

export type ValidationCode =
  | 'invalid_shape'
  | 'root_type'
  | 'duplicate_id'
  | 'unknown_type'
  | 'invalid_props'
  | 'child_not_allowed';

export interface ValidationIssue {
  code: ValidationCode;
  /** English, for developers and logs; the studio shows its own text for each code. */
  message: string;
  /** Where in the page JSON the problem is, e.g. ['root', 'children', 0, 'props', 'level']. */
  path: (string | number)[];
  blockId?: string;
}

export type ValidationResult = { ok: true; page: Page } | { ok: false; issues: ValidationIssue[] };

function checkBlocks(root: Block, registry: BlockRegistryLike): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seen = new Set<string>();

  const check = (block: Block, path: (string | number)[]) => {
    if (seen.has(block.id)) {
      issues.push({
        code: 'duplicate_id',
        message: `Id "${block.id}" is used twice`,
        path,
        blockId: block.id,
      });
    }
    seen.add(block.id);

    const definition = registry.get(block.type);
    if (!definition) {
      issues.push({
        code: 'unknown_type',
        message: `Unknown block type "${block.type}"`,
        path,
        blockId: block.id,
      });
    } else {
      const props = definition.props.safeParse(block.props);
      if (!props.success) {
        for (const issue of props.error.issues) {
          issues.push({
            code: 'invalid_props',
            message: `${block.type}: ${issue.message}`,
            path: [
              ...path,
              'props',
              ...issue.path.map((key) => (typeof key === 'symbol' ? String(key) : key)),
            ],
            blockId: block.id,
          });
        }
      }
    }

    block.children.forEach((child, index) => {
      const childPath = [...path, 'children', index];
      // An unknown child type is reported once, as unknown_type, when the child is checked.
      const childKnown = registry.get(child.type) !== undefined;
      if (definition && childKnown && !definition.allowedChildren.includes(child.type)) {
        issues.push({
          code: 'child_not_allowed',
          message: `A ${child.type} cannot go inside a ${block.type}`,
          path: childPath,
          blockId: child.id,
        });
      }
      check(child, childPath);
    });
  };

  check(root, ['root']);
  return issues;
}

/**
 * Checks a page against the format and against its block definitions: known types, valid
 * props, allowed children, unique ids and a root of type "page".
 */
export function validate(input: unknown, registry: BlockRegistryLike): ValidationResult {
  const parsed = pageSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        code: 'invalid_shape',
        message: issue.message,
        path: issue.path.map((key) => (typeof key === 'symbol' ? String(key) : key)),
      })),
    };
  }

  const page = parsed.data;
  const issues: ValidationIssue[] = [];
  if (page.root.type !== rootBlockType) {
    issues.push({
      code: 'root_type',
      message: `The root block must be a "${rootBlockType}" block`,
      path: ['root'],
      blockId: page.root.id,
    });
  }
  issues.push(...checkBlocks(page.root, registry));
  return issues.length ? { ok: false, issues } : { ok: true, page };
}

export interface OpProblem {
  code: ValidationCode | OperationErrorCode;
  message: string;
  blockId?: string;
}

// Not the path: inserting or moving blocks shifts the indexes of problems that were already there.
const issueKey = (issue: ValidationIssue) =>
  `${issue.code}|${issue.blockId ?? ''}|${issue.message}`;

/**
 * Says whether `op` may be applied: null when it is fine, otherwise the first problem it would
 * cause. Problems the page already had are ignored. The editor calls it before it dispatches,
 * for example to disable drop targets that do not accept a block.
 */
export function checkOp(page: Page, op: Operation, registry: BlockRegistryLike): OpProblem | null {
  let next: Page;
  try {
    next = applyOp(page, op).page;
  } catch (error) {
    if (error instanceof OperationError) return { code: error.code, message: error.message };
    throw error;
  }

  const before = validate(page, registry);
  const known = new Set(before.ok ? [] : before.issues.map(issueKey));
  const after = validate(next, registry);
  if (after.ok) return null;

  const added = after.issues.find((issue) => !known.has(issueKey(issue)));
  if (!added) return null;
  return {
    code: added.code,
    message: added.message,
    ...(added.blockId && { blockId: added.blockId }),
  };
}
