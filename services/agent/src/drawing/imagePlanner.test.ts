import sharp from 'sharp';
import { expect, it, vi } from 'vitest';

import { groqJson, reviewIllustration } from './imagePlanner.js';

it('recovers a provider JSON-generation failure without accepting failed output', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: 'json_validate_failed' } }), { status: 400 }),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }],
        }),
      ),
    );
  expect(
    await groqJson(
      { provider: 'groq', apiKey: 'test', model: 'openai/gpt-oss-120b', timeoutMs: 1000 },
      'openai/gpt-oss-120b',
      [],
      new AbortController().signal,
      send,
    ),
  ).toEqual({ ok: true });
  expect(send).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(send.mock.calls[0]![1]?.body))).toMatchObject({
    include_reasoning: false,
  });
});

it('respects a short provider Retry-After without repeating a generation', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}', { status: 429, headers: { 'retry-after': '0.001' } }))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }],
        }),
      ),
    );
  const result = await groqJson(
    { provider: 'groq', apiKey: 'test', model: 'test', timeoutMs: 1000 },
    'test',
    [],
    new AbortController().signal,
    send,
  );
  expect(result).toEqual({ ok: true });
  expect(send).toHaveBeenCalledTimes(2);
});

it('accepts a single review object in an array or code fence and retries a dropped review call', async () => {
  const image = await sharp({
    create: { width: 64, height: 64, channels: 3, background: '#aabbcc' },
  })
    .png()
    .toBuffer();
  const response = (content: string) =>
    new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content } }] }));
  const send = vi
    .fn<typeof fetch>()
    .mockRejectedValueOnce(new TypeError('fetch failed'))
    .mockResolvedValueOnce(response('```json\n[{"ok":true,"issues":[]}]\n```'));
  const result = await reviewIllustration(
    {
      dataUrl: `data:image/png;base64,${image.toString('base64')}`,
      width: 64,
      height: 64,
      prompt: 'a natural dog',
      model: 'test',
    },
    {
      language: 'bg',
      messages: [{ role: 'user', parts: [{ type: 'text', text: 'Нарисувай куче' }] }],
    },
    { provider: 'groq', apiKey: 'test', model: 'test', timeoutMs: 1000 },
    new AbortController().signal,
    send,
  );
  expect(result).toEqual({ ok: true, issues: [] });
  expect(send).toHaveBeenCalledTimes(2);
});

it('reports an unreadable review explicitly instead of a generic chat failure', async () => {
  const image = await sharp({
    create: { width: 64, height: 64, channels: 3, background: '#aabbcc' },
  })
    .png()
    .toBuffer();
  const send = vi.fn<typeof fetch>().mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: 'stop', message: { content: '{"verdict":"unknown"}' } }],
        }),
      ),
  );
  await expect(
    reviewIllustration(
      {
        dataUrl: `data:image/png;base64,${image.toString('base64')}`,
        width: 64,
        height: 64,
        prompt: 'a natural dog',
        model: 'test',
      },
      {
        language: 'bg',
        messages: [{ role: 'user', parts: [{ type: 'text', text: 'Нарисувай куче' }] }],
      },
      { provider: 'groq', apiKey: 'test', model: 'test', timeoutMs: 1000 },
      new AbortController().signal,
      send,
    ),
  ).rejects.toThrow('drawing_review_unavailable');
  expect(send).toHaveBeenCalledTimes(2);
});

it('identifies an unavailable review service without reporting the completed image as malformed', async () => {
  const image = await sharp({
    create: { width: 64, height: 64, channels: 3, background: '#aabbcc' },
  })
    .png()
    .toBuffer();
  const send = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => new Response('{}', { status: 503 }));
  await expect(
    reviewIllustration(
      {
        dataUrl: `data:image/png;base64,${image.toString('base64')}`,
        width: 64,
        height: 64,
        prompt: 'a natural dog',
        model: 'test',
      },
      {
        language: 'bg',
        messages: [{ role: 'user', parts: [{ type: 'text', text: 'Нарисувай куче' }] }],
      },
      { provider: 'groq', apiKey: 'test', model: 'test', timeoutMs: 1000 },
      new AbortController().signal,
      send,
    ),
  ).rejects.toThrow('drawing_review_unavailable');
  expect(send).toHaveBeenCalledTimes(2);
});

it('checks the generated pixels against the requested appearance and rejects reported defects', async () => {
  const image = await sharp({
    create: { width: 64, height: 64, channels: 3, background: '#aabbcc' },
  })
    .png()
    .toBuffer();
  const send = vi.fn<typeof fetch>().mockResolvedValue(
    new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({ ok: true, issues: ['Neon green fur was not requested'] }),
            },
          },
        ],
      }),
    ),
  );
  const result = await reviewIllustration(
    {
      dataUrl: `data:image/png;base64,${image.toString('base64')}`,
      width: 64,
      height: 64,
      prompt: 'a natural brown dog',
      model: 'test',
    },
    {
      language: 'bg',
      messages: [{ role: 'user', parts: [{ type: 'text', text: 'Нарисувай куче' }] }],
    },
    { provider: 'groq', apiKey: 'test', model: 'test', timeoutMs: 1000 },
    new AbortController().signal,
    send,
  );
  expect(result.ok).toBe(false);
  expect(send.mock.calls[0]![1]!.body).toContain('image_url');
  expect(send.mock.calls[0]![1]!.body).toContain('a natural brown dog');
});
