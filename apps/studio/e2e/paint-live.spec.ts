import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

// Chromium's own test camera and microphone (the microphone plays a beep every second).
test.use({
  viewport: { width: 1440, height: 1000 },
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  permissions: ['microphone'],
});

const description = (page: Page) => page.locator('.paint-desk .sketch-summary');

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=paint');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' }),
  ).toBeVisible();
  // The mode paints over the site first; these tests paint pictures of their own.
  await page.getByRole('radio', { name: 'Отделна снимка' }).check();
  await expect(description(page)).toHaveText('Рисунка 1600 на 900, бял фон. Още е празна.');
});

test('the voice paints where the pointer is while it is heard', async ({ page }) => {
  await page.getByRole('button', { name: 'Ръка и глас' }).click();
  await page.getByRole('radio', { name: 'Глас' }).check();
  await page.getByRole('button', { name: 'Включи микрофона' }).click();
  await expect(page.getByRole('button', { name: 'Изключи микрофона' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const box = await page.locator('.paint-stage__canvas').boundingBox();
  if (!box) throw new Error('No painting');
  for (let step = 0; step < 50; step += 1) {
    await page.mouse.move(box.x + 100 + step * 10, box.y + box.height / 2);
    await page.waitForTimeout(60);
  }
  await expect(description(page)).toContainText(/щрих/);
  await expectNoAxeViolations(page);
});
