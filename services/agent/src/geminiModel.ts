import type { Content, GoogleGenAI, Part } from '@google/genai';

import type { AiModel, ChatMessage, ModelTurn } from './model.js';

/** The part of the Gemini client the model uses (tests give a stand-in). */
export interface GeminiClient {
  models: { generateContent: GoogleGenAI['models']['generateContent'] };
}

/**
 * The conversation as Gemini takes it: tool calls as `functionCall` parts (the model's own parts
 * when it made them, which carry its thought signatures), their answers as `functionResponse`
 * parts in the person's turn after them.
 */
export function geminiMessages(messages: ChatMessage[], made: Map<string, Part>): Content[] {
  const result: Content[] = [];
  const names = new Map<string, string>();
  for (const message of messages) {
    if (message.role === 'user') {
      result.push({ role: 'user', parts: [{ text: message.content }] });
    } else if (message.role === 'assistant') {
      const parts: Part[] = [];
      if (message.content) parts.push({ text: message.content });
      for (const call of message.toolCalls ?? []) {
        names.set(call.id, call.name);
        parts.push(
          made.get(call.id) ?? {
            functionCall: { name: call.name, args: (call.input ?? {}) as Record<string, unknown> },
          },
        );
      }
      if (parts.length) result.push({ role: 'model', parts });
    } else {
      const id = made.get(message.toolCallId)?.functionCall?.id;
      const part: Part = {
        functionResponse: {
          ...(id ? { id } : {}),
          name: names.get(message.toolCallId) ?? 'tool',
          response: { output: message.content },
        },
      };
      const last = result[result.length - 1];
      const answers = last?.role === 'user' && last.parts?.every((item) => item.functionResponse);
      if (answers && last.parts) last.parts.push(part);
      else result.push({ role: 'user', parts: [part] });
    }
  }
  return result;
}

/**
 * Gemini behind the page assistant's `AiModel` (`runAssistant` of B14): one request a step,
 * the tools as function declarations with their JSON Schema. A blocked request is an error
 * (the API answers 503).
 */
export function geminiModel(client: GeminiClient, { model }: { model: string }): AiModel {
  // The calls this model made, by id, as it made them (`runAssistant` sends them back).
  const made = new Map<string, Part>();
  let calls = 0;
  return {
    async generate({ system, messages, tools }): Promise<ModelTurn> {
      const response = await client.models.generateContent({
        model,
        contents: geminiMessages(messages, made),
        config: {
          systemInstruction: system,
          tools: [
            {
              functionDeclarations: tools.map((tool) => ({
                name: tool.name,
                description: tool.description,
                parametersJsonSchema: tool.inputSchema,
              })),
            },
          ],
        },
      });
      if (response.promptFeedback?.blockReason) {
        throw new Error(`The request was blocked (${response.promptFeedback.blockReason}).`);
      }
      let text = '';
      const toolCalls: ModelTurn['toolCalls'] = [];
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.text) text += part.text;
        if (part.functionCall?.name) {
          calls += 1;
          const id = part.functionCall.id ?? `call-${calls}`;
          made.set(id, part);
          toolCalls.push({ id, name: part.functionCall.name, input: part.functionCall.args ?? {} });
        }
      }
      return { text, toolCalls };
    },
  };
}
