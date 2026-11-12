import { z } from 'zod';

export const recommendedDrawingModel = 'qwen3.5:4b';

/** Same origin by default: Vite/reverse proxy keeps local inference off the public internet. */
export function drawingAgentUrl(): string {
  return (
    (import.meta.env.VITE_AGENT_URL as string | undefined)?.trim().replace(/\/$/, '') ||
    '/__assistant'
  );
}

export const connectionSchema = z.object({
  state: z.enum([
    'ready',
    'model-missing',
    'ollama-offline',
    'key-missing',
    'key-invalid',
    'quota',
    'model-unavailable',
    'service-offline',
    'free-unavailable',
  ]),
  model: z.string(),
  provider: z.enum(['ollama', 'gemini', 'groq']),
  image: z.enum(['configured', 'key-missing']).optional(),
});
export type DrawingConnection = z.infer<typeof connectionSchema>;

export async function readDrawingConnection(signal: AbortSignal): Promise<DrawingConnection> {
  const url = drawingAgentUrl();
  const response = await fetch(`${url}${url.startsWith('http') ? '/assistant' : ''}/status`, {
    signal,
  });
  if (!response.ok) throw new Error('Drawing service unavailable.');
  return connectionSchema.parse(await response.json());
}
