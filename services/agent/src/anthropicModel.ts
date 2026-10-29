import type Anthropic from '@anthropic-ai/sdk';

import type { AiModel, ChatMessage, ModelTurn } from './model.js';

/** The part of the Anthropic client the model uses (tests give a stand-in). */
export interface MessagesClient {
  beta: { messages: { create: Anthropic['beta']['messages']['create'] } };
}

/** The conversation as the Messages API takes it: tool calls and their answers as blocks. */
export function anthropicMessages(messages: ChatMessage[]): Anthropic.Beta.BetaMessageParam[] {
  const result: Anthropic.Beta.BetaMessageParam[] = [];
  for (const message of messages) {
    if (message.role === 'user') {
      result.push({ role: 'user', content: message.content });
    } else if (message.role === 'assistant') {
      const content: Anthropic.Beta.BetaContentBlockParam[] = [];
      if (message.content) content.push({ type: 'text', text: message.content });
      for (const call of message.toolCalls ?? []) {
        content.push({
          type: 'tool_use',
          id: call.id,
          name: call.name,
          input: (call.input ?? {}) as Record<string, unknown>,
        });
      }
      if (content.length) result.push({ role: 'assistant', content });
    } else {
      // Every answer of a tool goes in the person's turn after the call, together.
      const block: Anthropic.Beta.BetaToolResultBlockParam = {
        type: 'tool_result',
        tool_use_id: message.toolCallId,
        content: message.content,
      };
      const last = result[result.length - 1];
      if (last?.role === 'user' && Array.isArray(last.content)) {
        last.content.push(block);
      } else {
        result.push({ role: 'user', content: [block] });
      }
    }
  }
  return result;
}

/**
 * Claude behind the page assistant's `AiModel` (`runAssistant` of B14): one Messages request a
 * step, the tools as the assistant defines them, the system prompt cached. A refusal is an
 * error (the API answers 503).
 */
export function anthropicModel(
  client: MessagesClient,
  { model, effort = 'medium' }: { model: string; effort?: 'low' | 'medium' | 'high' },
): AiModel {
  return {
    async generate({ system, messages, tools }): Promise<ModelTurn> {
      const response = await client.beta.messages.create({
        model,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort },
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        tools: tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          input_schema: tool.inputSchema as Anthropic.Beta.BetaTool.InputSchema,
        })),
        messages: anthropicMessages(messages),
      });
      if (response.stop_reason === 'refusal') throw new Error('The model declined the request.');
      let text = '';
      const toolCalls: ModelTurn['toolCalls'] = [];
      for (const block of response.content) {
        if (block.type === 'text') text += block.text;
        else if (block.type === 'tool_use') {
          toolCalls.push({ id: block.id, name: block.name, input: block.input });
        }
      }
      return { text, toolCalls };
    },
  };
}
