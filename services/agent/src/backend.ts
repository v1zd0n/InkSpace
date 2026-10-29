import { randomUUID } from 'node:crypto';

import Anthropic from '@anthropic-ai/sdk';
import type { BlockRegistry } from '@ssb/blocks';
import type { Page } from '@ssb/schema';

import { anthropicModel } from './anthropicModel.js';
import { runAssistant } from './assistant.js';
import {
  type CanvasInfo,
  type ChatTurn,
  type DrawEvent,
  streamDrawingTurn,
} from './drawing/streamDrawing.js';
import type { PageAnswer } from './drawing/uiStream.js';

/** What the API needs of the assistant: a drawing turn, and an answer about the page. */
export interface AssistantBackend {
  drawTurn(options: {
    turns: ChatTurn[];
    canvas: CanvasInfo | null;
    language: 'bg' | 'en';
    signal?: AbortSignal;
  }): AsyncIterable<DrawEvent>;
  pageAnswer(options: {
    page: Page;
    version: number;
    request: string;
    turns: ChatTurn[];
  }): Promise<PageAnswer>;
}

/**
 * The assistant with Claude: the drawing turn streams strokes (`streamDrawingTurn`), and a
 * request about the page goes to the page assistant of B14 (`runAssistant`) with Claude behind
 * its model interface; its operations come back as a proposal for the page version it read.
 */
export function claudeAssistant({
  apiKey,
  model = 'claude-opus-5-5',
  registry,
}: {
  apiKey: string;
  model?: string;
  registry: BlockRegistry;
}): AssistantBackend {
  const client = new Anthropic({ apiKey });
  return {
    drawTurn: ({ turns, canvas, language, signal }) =>
      streamDrawingTurn({ client, model, turns, canvas, language, signal }),
    async pageAnswer({ page, version, request, turns }) {
      const earlier = turns.slice(0, -1).map((turn) => ({ role: turn.role, content: turn.text }));
      const result = await runAssistant({
        model: anthropicModel(client, { model }),
        page,
        registry,
        messages: [...earlier, { role: 'user', content: request }],
      });
      return {
        text: result.text,
        proposal: result.proposal
          ? {
              id: randomUUID(),
              pageId: result.proposal.pageId,
              baseVersion: version,
              operations: result.proposal.operations,
            }
          : null,
      };
    },
  };
}
