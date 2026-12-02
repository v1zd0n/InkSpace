import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';

import type { PaintEngine } from '../src/paint/PaintEngine';
import type { DrawingPart } from '../src/editor/assistant/drawingParts';
import { fakeSpeech, hear, live } from './fakeSpeech';
import { expectNoAxeViolations, logIn } from './helpers';

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' };

test('a disputed image stays in preview until accepted and adding it can be undone', async ({
  page,
}) => {
  await logIn(page);
  const { dataUrl, edited } = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillRect(16, 16, 32, 32);
    const dataUrl = canvas.toDataURL();
    ctx.fillStyle = '#e63946';
    ctx.fillRect(16, 16, 32, 32);
    return { dataUrl, edited: canvas.toDataURL() };
  });
  const candidate: DrawingPart = {
    id: 'candidate-cat',
    name: 'Котка',
    style: { kind: 'illustration' },
    strokes: [],
    review: { issues: ['uncertain fur colour'], needsApproval: true },
    image: {
      dataUrl,
      width: 64,
      height: 64,
      prompt: 'a cat',
      model: 'fixture',
      background: 'transparent',
    },
  };
  let calls = 0;
  await page.context().route('http://127.0.0.1:9/assistant/**', async (route) => {
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers: cors });
    if (route.request().url().endsWith('/status'))
      return route.fulfill({
        json: { provider: 'groq', state: 'ready', model: 'test', image: 'configured' },
        headers: cors,
      });
    const drawing = calls++
      ? {
          ...candidate,
          id: 'candidate-edit',
          replaces: candidate.id,
          image: { ...candidate.image!, dataUrl: edited },
        }
      : candidate;
    await route.fulfill({
      headers: {
        ...cors,
        'content-type': 'text/event-stream',
        'x-vercel-ai-ui-message-stream': 'v1',
      },
      body:
        [
          { type: 'start' },
          { type: 'data-drawing-candidate', id: drawing.id, data: drawing },
          { type: 'finish' },
        ]
          .map((part) => `data: ${JSON.stringify(part)}\n\n`)
          .join('') + 'data: [DONE]\n\n',
    });
  });
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await page.getByRole('button', { name: 'Попитай асистента' }).click();
  await page.getByRole('textbox', { name: 'Вашата молба' }).fill('Нарисувай котка');
  await page.getByRole('button', { name: 'Изпрати', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Преглед: Котка' })).toBeVisible();
  const count = () =>
    page.evaluate(async () => {
      const path = '/src/paint/drawings/paintBridge.ts';
      const { usePaintBridge } = (await import(
        path
      )) as typeof import('../src/paint/drawings/paintBridge');
      return usePaintBridge.getState().drawings.length;
    });
  expect(await count()).toBe(0);
  await page.getByRole('button', { name: 'Добави към платното', exact: true }).click();
  await expect.poll(count).toBe(1);
  const input = page.getByRole('textbox', { name: 'Вашата молба' });
  await input.fill('Добави червено петно на котката');
  await page.getByRole('button', { name: 'Изпрати', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Преглед: Котка' })).toBeVisible();
  expect((await painting(page)).drawing.image?.dataUrl).toBe(dataUrl);
  await expect(
    page.locator('.assistant-drawing').last().getByRole('button', { name: 'Изтрий рисунката' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Добави към платното', exact: true }).click();
  await expect.poll(async () => (await painting(page)).drawing.image?.dataUrl).toBe(edited);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await painting(page)).drawing.image?.dataUrl).toBe(dataUrl);
  await page.keyboard.press('Control+z');
  await expect.poll(count).toBe(0);
});

async function painting(page: Page) {
  return page.evaluate(async () => {
    const path = '/src/paint/drawings/paintBridge.ts';
    const { usePaintBridge } = (await import(path)) as {
      usePaintBridge: { getState(): { engine: PaintEngine } };
    };
    const engine = usePaintBridge.getState().engine;
    const drawing = engine.drawings[0]!;
    const x = Math.floor(drawing.box.x + drawing.box.width / 2);
    const y = Math.floor(drawing.box.y + drawing.box.height / 2);
    return { drawing, pixel: [...engine.bandPixels(y, 1).data.slice(x * 4, x * 4 + 4)] };
  });
}

test('painted artwork supports voice detail edits, exports, persistence, movement and undo', async ({
  page,
}) => {
  // Replaying an optional real cloud result exercises the renderer without consuming more quota.
  const replay = process.env.DRAWING_IMAGE_REPLAY
    ? (JSON.parse(await readFile(process.env.DRAWING_IMAGE_REPLAY, 'utf8')) as {
        drawing: DrawingPart;
      })
    : null;
  await fakeSpeech(page);
  await logIn(page);
  const fixture = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#d08442';
    ctx.fillRect(16, 16, 32, 32);
    return canvas.toDataURL();
  });
  const image = replay?.drawing.image ?? {
    dataUrl: fixture,
    width: 64,
    height: 64,
    prompt: 'Painted dog',
    model: 'fixture',
    background: 'transparent' as const,
  };
  let calls = 0;
  await page.context().route('http://127.0.0.1:9/assistant/**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    if (route.request().url().endsWith('/status')) {
      await route.fulfill({
        json: { provider: 'groq', state: 'ready', model: 'test', image: 'configured' },
        headers: cors,
      });
      return;
    }
    const request = route.request().postDataJSON() as {
      rendering: string;
      messages: { parts: { type: string }[] }[];
      canvas?: { drawings: { image?: unknown }[] };
    };
    expect(request.rendering).toBe('image');
    expect(
      request.messages.every((message) => message.parts.every((part) => part.type === 'text')),
    ).toBe(true);
    if (calls) expect(request.canvas?.drawings[0]?.image).toEqual(image);
    calls += 1;
    const drawing: DrawingPart = {
      id: `painted-${calls}`,
      name: 'Рисувано куче',
      style: { kind: 'illustration' },
      strokes: [],
      image,
      ...(calls > 1 ? { replaces: 'painted-1' } : {}),
    };
    const start = { ...drawing };
    delete start.image;
    const parts = [
      { type: 'start' },
      { type: 'data-generation-progress', data: { phase: 'painting' }, transient: true },
      { type: 'text-start', id: 't' },
      { type: 'text-delta', id: 't', delta: 'Готово.' },
      { type: 'text-end', id: 't' },
      { type: 'data-drawing-start', data: start, transient: true },
      { type: 'data-drawing', id: drawing.id, data: drawing },
      { type: 'finish' },
    ];
    await route.fulfill({
      status: 200,
      headers: {
        ...cors,
        'content-type': 'text/event-stream',
        'x-vercel-ai-ui-message-stream': 'v1',
      },
      body: parts.map((part) => `data: ${JSON.stringify(part)}\n\n`).join('') + 'data: [DONE]\n\n',
    });
  });
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await page.getByRole('button', { name: 'Попитай асистента' }).click();
  await page.getByRole('button', { name: 'Разговор на живо' }).click();
  // The microphone opens a moment after the button.
  await expect(() => hear(page, 'Нарисувай красиво куче')).toPass();
  await expect(live(page)).toHaveText(/^Готово: .* е нарисувана /);
  expect((await painting(page)).drawing.image).toEqual(image);
  if (!replay) expect((await painting(page)).pixel).toEqual([208, 132, 66, 255]);
  await expect(page.locator('.assistant-drawing__preview')).toBeVisible();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Изтегли PNG' }).click();
  expect((await downloading).suggestedFilename()).toBe('Рисувано куче.png');
  await page.screenshot({ path: test.info().outputPath('painted-snail.png'), fullPage: true });
  // The conversation goes on: the microphone opens again after the answer.
  await expect(() => hear(page, 'Добави син нашийник на същото куче')).toPass();
  await expect(live(page)).toHaveText(/е нарисувана наново на мястото си/);
  expect(calls).toBe(2);
  expect((await painting(page)).drawing.id).toBe('painted-1');
  await page.keyboard.press('Escape');
  const item = page.getByRole('button', { name: /^Рисувано куче – / });
  await item.focus();
  const before = (await painting(page)).drawing.box.x;
  await page.keyboard.press('ArrowLeft');
  expect((await painting(page)).drawing.box.x).toBe(before - 10);
  await page.keyboard.press('Control+z');
  expect((await painting(page)).drawing.box.x).toBe(before);
  // Decode an export and reload persisted data through the same schema used by IndexedDB.
  const kept = await page.evaluate(async () => {
    const bridgePath = '/src/paint/drawings/paintBridge.ts';
    const schemaPath = '/src/paint/drawings/drawingSchema.ts';
    const storagePath = '/src/paint/paintingStorage.ts';
    const { usePaintBridge } = (await import(bridgePath)) as {
      usePaintBridge: { getState(): { engine: PaintEngine } };
    };
    const { readDrawings } = (await import(schemaPath)) as {
      readDrawings: (value: unknown) => PaintEngine['drawings'];
    };
    const engine = usePaintBridge.getState().engine;
    const drawings = readDrawings(JSON.parse(JSON.stringify(engine.drawings)));
    const { createPaintingStorage } = (await import(
      storagePath
    )) as typeof import('../src/paint/paintingStorage');
    const storage = createPaintingStorage();
    await storage.save('image-test', {
      id: 'saved-layer',
      name: 'Test',
      width: engine.width,
      height: engine.height,
      background: 'transparent',
      image: null,
      actions: [],
      drawings: [...drawings],
      updatedAt: Date.now(),
    });
    const restored = await storage.load('image-test', 'saved-layer');
    await storage.remove('image-test', 'saved-layer');
    const blob = await engine.toBlob('image/png', false);
    const bitmap = await createImageBitmap(blob!);
    const out = document.createElement('canvas');
    out.width = bitmap.width;
    out.height = bitmap.height;
    const ctx = out.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    const box = drawings[0]!.box;
    const x = Math.floor(box.x + box.width / 2),
      y = Math.floor(box.y + box.height / 2);
    const result = {
      size: blob!.size,
      width: bitmap.width,
      image: restored?.drawings?.[0]?.image?.dataUrl,
      exported: [...ctx.getImageData(x, y, 1, 1).data],
      painted: [...engine.bandPixels(y, 1).data.slice(x * 4, x * 4 + 4)],
    };
    bitmap.close();
    engine.load(null, [], engine.width, engine.height, restored?.drawings);
    await engine.prepareDrawingImage(drawings[0]!);
    return result;
  });
  expect(kept.size).toBeGreaterThan(100);
  expect(kept.image).toBe(image!.dataUrl);
  expect(kept.exported).toEqual(kept.painted);
  expect((await painting(page)).drawing.image).toEqual(image);
  await expectNoAxeViolations(page);
});
