import type { BlockRegistry } from '@ssb/blocks';
import { applyOps, type Operation, type Page, validate } from '@ssb/schema';
import { z } from 'zod';

import type { AiModel, ChatMessage, ModelTurn, ToolSpec } from './model.js';
import { createTools, type ToolResult, type Workspace } from './tools.js';

/** The model is down or failed; the API answers `503 assistant_unavailable`. */
export class AssistantUnavailableError extends Error {
  constructor(cause: unknown) {
    super('The AI model did not answer.', { cause });
    this.name = 'AssistantUnavailableError';
  }
}

/** What the studio shows and the person accepts or not (`AssistantProposal` without id). */
export interface Proposal {
  pageId: string;
  operations: Operation[];
}

export interface AssistantResult {
  text: string;
  proposal: Proposal | null;
  /** The model still called tools after `maxSteps` requests. */
  stoppedEarly: boolean;
  task?: 'page' | 'chat' | 'drawing' | 'site';
}

export const systemPrompt = [
  'You help people change one page of their website. Answer in the language they write in.',
  'You never change the page yourself: you propose operations with the tools, and the person',
  'sees and accepts them. Read the outline first; name blocks by the ids in brackets.',
  'When a tool answers ok: false, read the error and try a fitting change, or explain why not.',
  'Keep headings in order (one h1) and give pictures a description (alt).',
].join(' ');

/**
 * One assistant turn: the model calls tools until it answers without one (at most `maxSteps`
 * model requests). Each operation is checked when it is proposed, and the whole proposal is
 * checked again at the end against the original page.
 */
export async function runAssistant({
  model,
  page,
  registry,
  messages,
  maxSteps = 8,
}: {
  model: AiModel;
  page: Page;
  registry: BlockRegistry;
  messages: ChatMessage[];
  maxSteps?: number;
}): Promise<AssistantResult> {
  const tools = createTools(registry);
  const specs: ToolSpec[] = tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: z.toJSONSchema(tool.input) as Record<string, unknown>,
  }));
  const workspace: Workspace = { page: structuredClone(page), operations: [] };
  const conversation: ChatMessage[] = [...messages];
  let text = '';

  for (let step = 0; step < maxSteps; step++) {
    let turn: ModelTurn;
    try {
      turn = await model.generate({ system: systemPrompt, messages: conversation, tools: specs });
    } catch (error) {
      throw new AssistantUnavailableError(error);
    }
    text = turn.text ?? '';
    conversation.push({ role: 'assistant', content: turn.text, toolCalls: turn.toolCalls });
    if (turn.toolCalls.length === 0) {
      const result = finish(text, page, workspace, registry, false);
      return turn.task ? { ...result, task: turn.task } : result;
    }

    let valid = true;
    const before = workspace.operations.length;
    for (const call of turn.toolCalls) {
      const tool = tools.find((candidate) => candidate.name === call.name);
      let result: ToolResult;
      if (!tool) {
        result = { ok: false, error: `Unknown tool ${call.name}` };
      } else {
        const input = tool.input.safeParse(call.input);
        result = input.success
          ? tool.run(input.data as never, workspace)
          : { ok: false, error: `Bad input: ${input.error.issues[0]?.message}` };
      }
      conversation.push({ role: 'tool', toolCallId: call.id, content: JSON.stringify(result) });
      if (!result.ok) valid = false;
    }
    // A complete, successful mutation batch already contains its explanation. Avoid another
    // model request just to restate it; reads, dependencies and repairs still use the loop.
    if (turn.done && valid && workspace.operations.length > before)
      return {
        ...finish(text, page, workspace, registry, false),
        ...(turn.task ? { task: turn.task } : {}),
      };
  }
  return finish(text, page, workspace, registry, true);
}

function finish(
  text: string,
  page: Page,
  workspace: Workspace,
  registry: BlockRegistry,
  stoppedEarly: boolean,
): AssistantResult {
  const { operations } = workspace;
  if (operations.length === 0) return { text, proposal: null, stoppedEarly };
  // Every operation was checked on its own; this checks that the batch, applied to the page
  // the studio has, still gives a valid page. It always should; if not, nothing is proposed.
  try {
    const result = validate(applyOps(page, operations).page, registry);
    if (!result.ok) return { text, proposal: null, stoppedEarly };
  } catch {
    return { text, proposal: null, stoppedEarly };
  }
  return { text, proposal: { pageId: page.id, operations }, stoppedEarly };
}
