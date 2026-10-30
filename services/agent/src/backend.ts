import { randomUUID } from 'node:crypto';

import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenAI } from '@google/genai';
import type { BlockRegistry } from '@ssb/blocks';
import type { Page } from '@ssb/schema';

import { anthropicModel } from './anthropicModel.js';
import { runAssistant } from './assistant.js';
import { streamGeminiDrawingTurn } from './drawing/geminiDrawing.js';
import {
  type CanvasInfo,
  type ChatTurn,
  type DrawEvent,
  streamDrawingTurn,
} from './drawing/streamDrawing.js';
import type { PageAnswer } from './drawing/uiStream.js';
import { geminiModel } from './geminiModel.js';
import type { AiModel } from './model.js';

/** What the API needs of the assistant: a drawing turn, and an answer about the page. */
export interface AssistantBackend {
  drawTurn(options: DrawTurnOptions): AsyncIterable<DrawEvent>;
  pageAnswer(options: {
    page: Page;
    version: number;
    request: string;
    turns: ChatTurn[];
  }): Promise<PageAnswer>;
}

export interface DrawTurnOptions {
  turns: ChatTurn[];
  canvas: CanvasInfo | null;
  language: 'bg' | 'en';
  signal?: AbortSignal;
}

/** The AI behind the assistant, as `.env` chooses it. */
export interface AssistantSettings {
  provider: 'claude' | 'gemini';
  apiKey: string;
  /** The provider's default when none is given. */
  model?: string;
}

export const defaultModels = {
  claude: 'claude-opus-5-5',
  gemini: 'gemini-flash-latest',
} as const;

/**
 * The provider from the environment: `ASSISTANT_PROVIDER` (claude or gemini) with its key
 * (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`) and `ASSISTANT_MODEL`. Without the provider, the one
 * whose key is there (Claude first); null without a key.
 */
export function assistantSettings(
  env: Record<string, string | undefined>,
): AssistantSettings | null {
  const keys = { claude: env.ANTHROPIC_API_KEY?.trim(), gemini: env.GEMINI_API_KEY?.trim() };
  const asked = env.ASSISTANT_PROVIDER?.trim().toLowerCase();
  const provider =
    asked === 'gemini' || asked === 'claude' ? asked : keys.claude ? 'claude' : 'gemini';
  const apiKey = keys[provider];
  if (!apiKey) return null;
  const model = env.ASSISTANT_MODEL?.trim();
  return { provider, apiKey, ...(model ? { model } : {}) };
}

/** A drawing turn with the chosen provider: Claude streams a tool's input, Gemini lines. */
function drawTurnWith({ provider, apiKey, model }: AssistantSettings) {
  const name = model ?? defaultModels[provider];
  if (provider === 'gemini') {
    const client = new GoogleGenAI({ apiKey });
    return {
      drawTurn: (options: DrawTurnOptions) =>
        streamGeminiDrawingTurn({ client, model: name, ...options }),
      pageModel: (): AiModel => geminiModel(client, { model: name }),
    };
  }
  const client = new Anthropic({ apiKey });
  return {
    drawTurn: (options: DrawTurnOptions) => streamDrawingTurn({ client, model: name, ...options }),
    pageModel: (): AiModel => anthropicModel(client, { model: name }),
  };
}

/** The drawing assistant alone (the dev server), or null without a key. */
export function drawingProvider(env: Record<string, string | undefined>) {
  const settings = assistantSettings(env);
  if (!settings) return null;
  return {
    name: settings.provider,
    model: settings.model ?? defaultModels[settings.provider],
    drawTurn: drawTurnWith(settings).drawTurn,
  };
}

/**
 * The assistant: the drawing turn streams strokes, and a request about the page goes to the page
 * assistant of B14 (`runAssistant`) with the same provider behind its model interface; its
 * operations come back as a proposal for the page version it read.
 */
export function createAssistant(
  settings: AssistantSettings & { registry: BlockRegistry },
): AssistantBackend {
  const { drawTurn, pageModel } = drawTurnWith(settings);
  return {
    drawTurn,
    async pageAnswer({ page, version, request, turns }) {
      const earlier = turns.slice(0, -1).map((turn) => ({ role: turn.role, content: turn.text }));
      const result = await runAssistant({
        model: pageModel(),
        page,
        registry: settings.registry,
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

/** The assistant with Claude (`createAssistant` with the provider set). */
export function claudeAssistant({
  apiKey,
  model,
  registry,
}: {
  apiKey: string;
  model?: string;
  registry: BlockRegistry;
}): AssistantBackend {
  return createAssistant({ provider: 'claude', apiKey, ...(model ? { model } : {}), registry });
}
