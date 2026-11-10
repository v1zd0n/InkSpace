import sharp from 'sharp';
import { expect, it, vi } from 'vitest';

import { reviewIllustration } from './imagePlanner.js';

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
