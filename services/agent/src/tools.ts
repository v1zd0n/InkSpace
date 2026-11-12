import type { BlockRegistry } from '@ssb/blocks';
import { newBlock } from '@ssb/blocks';
import {
  applyOp,
  checkOp,
  findBlock,
  type Operation,
  operationSchema,
  type Page,
  stylePatchSchema,
} from '@ssb/schema';
import { z } from 'zod';

import { pageOutline } from './outline.js';

/** The page as the proposal so far would make it, and the operations of the proposal. */
export interface Workspace {
  page: Page;
  operations: Operation[];
}

export type ToolResult = { ok: true; [key: string]: unknown } | { ok: false; error: string };

export interface AgentTool {
  name: string;
  description: string;
  input: z.ZodType;
  run(input: never, workspace: Workspace): ToolResult;
}

const tool = <I>(definition: {
  name: string;
  description: string;
  input: z.ZodType<I>;
  run(input: I, workspace: Workspace): ToolResult;
}) => definition as unknown as AgentTool;

const blockId = z.string().min(1).max(100);
const index = z.number().int().min(0);

/**
 * Checks one operation against the page as the proposal has made it so far: the shape
 * (`operationSchema`), then `checkOp` (the block exists, it may go there, its props fit).
 * Only a fitting operation joins the proposal; otherwise the model hears why.
 */
export function propose(workspace: Workspace, candidate: unknown, registry: BlockRegistry) {
  const parsed = operationSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: `Not a valid operation: ${parsed.error.issues[0]?.message}`,
    };
  }
  const op = parsed.data;
  const problem = checkOp(workspace.page, op, registry);
  if (problem) return { ok: false as const, error: `${problem.code}: ${problem.message}` };
  workspace.page = applyOp(workspace.page, op).page;
  workspace.operations.push(op);
  return { ok: true as const };
}

/** The tools the model may call. They read the page, or add one checked operation each. */
export function createTools(registry: BlockRegistry): AgentTool[] {
  return [
    tool({
      name: 'read_outline',
      description:
        'The page as an outline: one line per block with its [id], type and text, indented by depth. Includes your proposed changes so far.',
      input: z.object({}),
      run: (_input, workspace) => ({ ok: true, outline: pageOutline(workspace.page) }),
    }),
    tool({
      name: 'read_block',
      description: 'One block in full: type, props, style and the ids of its children.',
      input: z.object({ id: blockId }),
      run: ({ id }, workspace) => {
        const found = findBlock(workspace.page, id);
        if (!found) return { ok: false, error: `No block with id ${id}` };
        const { children, ...block } = found.block;
        const definition = registry.get(block.type);
        return {
          ok: true,
          block: { ...block, children: children.map((child) => child.id) },
          allowedStyles: definition?.styles,
          propsSchema: definition ? z.toJSONSchema(definition.props) : undefined,
        };
      },
    }),
    tool({
      name: 'list_block_types',
      description: 'The block types you can insert, with what each is for.',
      input: z.object({}),
      run: () => ({
        ok: true,
        types: registry
          .all()
          .filter((definition) => definition.type !== 'page')
          .map((definition) => ({
            type: definition.type,
            purpose: definition.docs.purpose,
            allowedChildren: definition.allowedChildren,
            allowedStyles: definition.styles,
          })),
      }),
    }),
    tool({
      name: 'update_style',
      description:
        'Change colour, background, typography, spacing or alignment at a breakpoint. Only properties listed by read_block allowedStyles. Hex colours use #rrggbb. textAlign moves text horizontally; move_block reorders blocks or moves them between columns.',
      input: z.object({
        id: blockId,
        breakpoint: z.enum(['base', 'tablet', 'mobile']).default('base'),
        patch: stylePatchSchema,
      }),
      run: ({ id, breakpoint, patch }, workspace) =>
        propose(workspace, { type: 'updateStyle', id, breakpoint, patch }, registry),
    }),
    tool({
      name: 'update_props',
      description:
        'Change props of a block (e.g. its text). Only the given keys change; null removes a key.',
      input: z.object({ id: blockId, props: z.record(z.string(), z.unknown()) }),
      run: ({ id, props }, workspace) =>
        propose(workspace, { type: 'updateProps', id, patch: props }, registry),
    }),
    tool({
      name: 'insert_block',
      description:
        'Insert a new block of a type with its default props (override some with props) into a parent at an index. Answers the new block id.',
      input: z.object({
        parentId: blockId,
        index,
        type: z.string().min(1),
        props: z.record(z.string(), z.unknown()).optional(),
      }),
      run: ({ parentId, index, type, props }, workspace) => {
        if (!registry.get(type) || type === 'page') {
          return { ok: false, error: `Unknown block type ${type}; see list_block_types` };
        }
        const block = newBlock(type, { props });
        const result = propose(workspace, { type: 'insert', parentId, index, block }, registry);
        return result.ok ? { ok: true, id: block.id } : result;
      },
    }),
    tool({
      name: 'move_block',
      description: 'Move a block to another parent (or another place in its parent).',
      input: z.object({ id: blockId, newParentId: blockId, index }),
      run: ({ id, newParentId, index }, workspace) =>
        propose(workspace, { type: 'move', id, newParentId, index }, registry),
    }),
    tool({
      name: 'remove_block',
      description: 'Remove a block and everything inside it.',
      input: z.object({ id: blockId }),
      run: ({ id }, workspace) => propose(workspace, { type: 'remove', id }, registry),
    }),
  ];
}
