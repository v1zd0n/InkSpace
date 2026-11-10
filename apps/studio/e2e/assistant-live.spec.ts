import { expect, test } from '@playwright/test';

import { fakeSpeech, hear, live } from './fakeSpeech';
import { expectNoAxeViolations, logIn } from './helpers';

const scenes = [
  {
    name: 'dog',
    request: 'нарисувай куче',
    detail: 'Добави син нашийник на същото куче. Запази останалата рисунка.',
  },
  {
    name: 'planet',
    request: 'Нарисувай синя планета с червен пръстен и две жълти звезди',
    detail: 'Добави зелена луна горе вдясно към същата рисунка. Запази планетата и звездите.',
  },
];

// Explicit opt-in: normal CI never uses an API key, a cloud quota or a real microphone.
for (const scene of scenes) {
  test(`live cloud ${scene.name} drawing and detail editing through the snail microphone`, async ({
    page,
  }) => {
    test.skip(
      process.env.DRAWING_LIVE_TEST !== '1',
      'Needs a Free tier key in the Studio environment.',
    );
    test.setTimeout(180_000);
    const answers: { id: string; name: string; replaces?: string; strokes: unknown[] }[] = [];
    const requests: { canvas?: { image?: string } }[] = [];
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type',
    };
    await page.context().route('http://127.0.0.1:9/assistant/**', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: cors });
        return;
      }
      const path = new URL(route.request().url()).pathname;
      const rawBody = route.request().postData();
      // This opt-in regression covers the legacy vector provider, independently of Horde.
      const body = rawBody ? JSON.stringify({ ...JSON.parse(rawBody), rendering: 'vector' }) : null;
      if (body) requests.push(JSON.parse(body));
      const base = test.info().project.use.baseURL ?? 'http://localhost:5174';
      const response = await fetch(new URL(path.replace(/^\/assistant/, '/__assistant'), base), {
        method: route.request().method(),
        headers: { 'content-type': 'application/json' },
        ...(body ? { body } : {}),
      });
      const text = await response.text();
      expect(response.ok, text).toBe(true);
      if (path.endsWith('/chat')) {
        const parts = text
          .split('\n')
          .filter((line) => line.startsWith('data: {'))
          .map(
            (line) => JSON.parse(line.slice(6)) as { type: string; data: (typeof answers)[number] },
          );
        const drawing = parts.find((part) => part.type === 'data-drawing');
        expect(drawing, text).toBeTruthy();
        answers.push(drawing!.data);
      }
      await route.fulfill({
        status: response.status,
        headers: {
          ...cors,
          'content-type': response.headers.get('content-type') ?? 'application/json',
          'x-vercel-ai-ui-message-stream': 'v1',
        },
        body: text,
      });
    });
    await fakeSpeech(page);
    await logIn(page);
    await page.goto('/p/demo-blog/edit?mode=blocks');
    await page.getByRole('button', { name: 'Попитай асистента' }).click();
    await page.getByRole('button', { name: 'Говори на охлюва' }).click();
    await hear(page, scene.request);
    await expect(live(page)).toHaveText(/^Готово: .* е нарисувана /, { timeout: 60_000 });
    expect(answers).toHaveLength(1);
    expect(answers[0]!.strokes.length).toBeGreaterThanOrEqual(4);
    await page.getByRole('button', { name: 'Говори на охлюва' }).click();
    await hear(page, scene.detail);
    await expect(live(page)).toHaveText(/е нарисувана наново на мястото си/, { timeout: 60_000 });
    expect(answers).toHaveLength(2);
    expect(answers[1]!.replaces).toBe(answers[0]!.id);
    expect(answers[1]!.strokes.slice(0, answers[0]!.strokes.length)).toEqual(answers[0]!.strokes);
    expect(answers[1]!.strokes.length).toBeGreaterThan(answers[0]!.strokes.length);
    expect(requests[1]!.canvas?.image).toMatch(/^data:image\/jpeg;base64,/);
    await page.screenshot({ path: test.info().outputPath('snail-live.png'), fullPage: true });
    await page.keyboard.press('Escape');
    const drawing = page.getByRole('button', { name: new RegExp(`^${answers[1]!.name} – `) });
    await expect(drawing).toHaveCount(1);
    await drawing.focus();
    await page.keyboard.press('Control+z');
    await expect(drawing).toHaveCount(1);
    await expectNoAxeViolations(page);
  });
}
