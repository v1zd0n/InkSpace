import { describe, expect, it, vi } from 'vitest';

import { hordeSettings, type generateIllustration } from './horde.js';
import { generateCheckedIllustration } from './illustration.js';

const request = {
  language: 'bg' as const,
  messages: [{ role: 'user' as const, parts: [{ type: 'text', text: 'Нарисувай куче' }] }],
};
const settings = { provider: 'groq' as const, apiKey: 'test', model: 'test', timeoutMs: 1000 };
const candidate: Awaited<ReturnType<typeof generateIllustration>> = {
  text: 'Готово',
  changes: [],
  drawing: {
    id: 'dog',
    name: 'Куче',
    style: { kind: 'illustration' },
    strokes: [],
    image: {
      dataUrl: 'data:image/png;base64,YWJj',
      width: 512,
      height: 512,
      prompt: 'a natural dog',
      model: 'test',
    },
  },
};

describe('checked illustration generation', () => {
  it('corrects one rejected candidate and returns only a checked drawing', async () => {
    const generate = vi.fn<typeof generateIllustration>().mockResolvedValue(candidate);
    const review = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, issues: ['cropped ears'] })
      .mockResolvedValueOnce({ ok: true, issues: [] });
    const progress = vi.fn();
    expect(
      await generateCheckedIllustration(
        request,
        settings,
        hordeSettings({}),
        new AbortController().signal,
        progress,
        fetch,
        { generate, review },
      ),
    ).toBe(candidate);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1]![8]).toEqual(['cropped ears']);
    expect(progress).toHaveBeenCalledWith({ phase: 'correcting' });
  });

  it('keeps a disputed image as a preview requiring explicit acceptance', async () => {
    const generate = vi.fn<typeof generateIllustration>().mockResolvedValue(candidate);
    const review = vi.fn().mockResolvedValue({ ok: false, issues: ['unnatural green fur'] });
    const result = await generateCheckedIllustration(
      request,
      settings,
      hordeSettings({}),
      new AbortController().signal,
      vi.fn(),
      fetch,
      { generate, review },
    );
    expect(result.drawing.review).toEqual({ issues: ['unnatural green fur'], needsApproval: true });
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('does not discard finished pixels when only the reviewer is unavailable', async () => {
    const { DrawingProviderError } = await import('./provider.js');
    const result = await generateCheckedIllustration(
      request,
      settings,
      hordeSettings({}),
      new AbortController().signal,
      vi.fn(),
      fetch,
      {
        generate: vi.fn<typeof generateIllustration>().mockResolvedValue(candidate),
        review: vi
          .fn()
          .mockRejectedValue(new DrawingProviderError('drawing_review_unavailable', 503)),
      },
    );
    expect(result.drawing.image).toEqual(candidate.drawing.image);
    expect(result.drawing.review?.needsApproval).toBe(true);
  });

  it('bounds both attempts by a shared deadline', async () => {
    const generate = vi
      .fn<typeof generateIllustration>()
      .mockImplementation(async (_request, _settings, _images, signal) => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        signal.throwIfAborted();
        return candidate;
      });
    await expect(
      generateCheckedIllustration(
        request,
        settings,
        { ...hordeSettings({}), waitMs: 5 },
        new AbortController().signal,
        vi.fn(),
        fetch,
        { generate, review: vi.fn() },
      ),
    ).rejects.toThrow('drawing_image_timeout');
    expect(generate).toHaveBeenCalledTimes(1);
  });
});
