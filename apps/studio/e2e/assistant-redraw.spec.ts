import { expect, type Route, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

/** Where the dev server of the e2e tests sends drawing requests (playwright.config.ts). */
const agent = 'http://127.0.0.1:9/assistant/chat';

const stroke = (points: string, fill?: string) => ({
  points,
  brush: 'pen',
  color: '#2a2522',
  width: 2,
  ...(fill ? { fill, closed: true } : {}),
});
const body = [stroke('50,6 66,46 66,70 34,70 34,46 50,6', '#ff8fab'), stroke('40,72 50,94 60,72')];
const stars = [stroke('12,20 14,25 19,26 12,20', '#ffd166'), stroke('85,30 87,35 92,36 85,30')];

/** The UI message stream of a drawing, as the drawing assistant answers. */
function drawingStream(said: string, drawing: Record<string, unknown>, strokes: unknown[]) {
  const id = String(drawing.id);
  const parts = [
    { type: 'start' },
    { type: 'text-start', id: 't' },
    { type: 'text-delta', id: 't', delta: said },
    { type: 'text-end', id: 't' },
    { type: 'data-drawing-start', data: drawing, transient: true },
    ...strokes.map((data, index) => ({
      type: 'data-stroke',
      data: { drawingId: id, index, stroke: data },
      transient: true,
    })),
    { type: 'data-drawing', id, data: { ...drawing, strokes } },
    { type: 'finish' },
  ];
  return `${parts.map((part) => `data: ${JSON.stringify(part)}\n\n`).join('')}data: [DONE]\n\n`;
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

test('the assistant draws a drawing again changed, in its place, by words', async ({ page }) => {
  const asked: { said: string; canvas: unknown }[] = [];
  // The mock's request leaves through its service worker, which only the context's routes see.
  await page.context().route(agent, async (route: Route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    const request = route.request().postDataJSON() as {
      messages: { parts: { text?: string }[] }[];
      canvas?: unknown;
    };
    const said = request.messages.at(-1)?.parts[0]?.text ?? '';
    asked.push({ said, canvas: request.canvas });
    const rocket = { id: 'drawing-1', name: 'Ракета', style: { kind: 'illustration' } };
    const answer = said.includes('звезди')
      ? drawingStream('Добавям звезди.', { ...rocket, id: 'drawing-2', replaces: 'drawing-1' }, [
          ...body,
          ...stars,
        ])
      : drawingStream('Рисувам ракета.', { ...rocket, place: 'top-right' }, body);
    await route.fulfill({
      status: 200,
      headers: {
        ...cors,
        'content-type': 'text/event-stream',
        'x-vercel-ai-ui-message-stream': 'v1',
      },
      body: answer,
    });
  });

  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
  await page.getByRole('button', { name: 'Попитай асистента' }).click();
  const input = page.getByRole('textbox', { name: 'Вашата молба' });
  const live = page.locator('#ssb-live-polite');

  await input.fill('Нарисувай ракета горе вдясно');
  await page.keyboard.press('Enter');
  await expect(live).toHaveText(/^Готово: „Ракета“ е нарисувана горе вдясно/, { timeout: 15_000 });

  // Words about the drawing go to the drawing assistant with its strokes, and it is drawn again.
  await input.fill('добави звезди около ракетата');
  await page.keyboard.press('Enter');
  await expect(live).toHaveText(
    'Готово: „Ракета“ е нарисувана наново на мястото си. Отмяната връща старата.',
    { timeout: 15_000 },
  );
  expect(asked.map((request) => request.said)).toEqual([
    'Нарисувай ракета горе вдясно',
    'добави звезди около ракетата',
  ]);
  expect(asked[1]?.canvas).toMatchObject({
    drawings: [{ id: 'drawing-1', name: 'Ракета', strokes: body }],
  });

  // The card of the change can take the drawing away too.
  await expect(page.getByRole('button', { name: 'Изтрий рисунката' })).toHaveCount(2);
  await page.keyboard.press('Escape');
  const items = page.getByRole('button', { name: /^Ракета – / });
  await expect(items).toHaveCount(1);
  await expectNoAxeViolations(page);
});
