import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';

const requestSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  language: z.enum(['bg', 'en']),
});

/** Speak only to ElevenLabs. The browser never supplies a provider URL or receives the key. */
export function speechHandler(env: NodeJS.ProcessEnv, send: typeof fetch) {
  const key = env.ELEVENLABS_API_KEY?.trim();
  const voice = env.ELEVENLABS_VOICE_ID?.trim() || 'JBFqnCBsd6RMkjVDRZzb';
  let active = 0;
  return async (req: IncomingMessage, res: ServerResponse) => {
    const fail = (status: number, code: string) => {
      if (res.destroyed) return;
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ code }));
    };
    if (!key || !/^[a-zA-Z0-9]{12,40}$/.test(voice)) return fail(503, 'speech_unavailable');
    if (!req.headers['content-type']?.startsWith('application/json'))
      return fail(415, 'json_required');
    if (active >= 3) return fail(429, 'speech_busy');
    active++;
    const controller = new AbortController();
    res.once('close', () => controller.abort());
    try {
      const body: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += Buffer.byteLength(chunk as Buffer);
        if (size > 32_000) return fail(413, 'body_too_large');
        body.push(chunk as Buffer);
      }
      let value: unknown;
      try {
        value = JSON.parse(Buffer.concat(body).toString());
      } catch {
        return fail(400, 'validation_failed');
      }
      const parsed = requestSchema.safeParse(value);
      if (!parsed.success) return fail(400, 'validation_failed');
      const { text, language } = parsed.data;
      const audio = await send(
        `https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`,
        {
          method: 'POST',
          headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
          body: JSON.stringify({ text, language_code: language, model_id: 'eleven_flash_v2_5' }),
          redirect: 'error',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]),
        },
      );
      if (!audio.ok || !audio.headers.get('content-type')?.startsWith('audio/'))
        return fail(audio.status === 429 ? 429 : 503, 'speech_unavailable');
      const bytes = Buffer.from(await audio.arrayBuffer());
      if (res.destroyed) return;
      res.writeHead(200, { 'content-type': 'audio/mpeg', 'x-content-type-options': 'nosniff' });
      res.end(bytes);
    } catch {
      fail(503, 'speech_unavailable');
    } finally {
      active--;
    }
  };
}
