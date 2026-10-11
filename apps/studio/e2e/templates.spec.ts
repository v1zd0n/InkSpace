import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test.use({ viewport: { width: 1280, height: 1000 } });

/** A mouse line through points given in units of the 600 × 400 pad. */
async function draw(page: Page, points: [number, number][]) {
  const box = await page.locator('.sketch-board__sheet').boundingBox();
  if (!box) throw new Error('No pad');
  const scale = box.width / 600;
  const at = ([x, y]: [number, number]) => ({ x: box.x + x * scale, y: box.y + y * scale });
  const [first, ...rest] = points.map(at);
  await page.mouse.move(first!.x, first!.y);
  await page.mouse.down();
  for (const point of rest) await page.mouse.move(point.x, point.y, { steps: 10 });
  await page.mouse.up();
}

test('a box drawn with the mouse is recognized and kept as a sample', async ({ page }) => {
  await logIn(page);
  await page.goto('/dev/templates');
  await expect(page.getByRole('heading', { level: 1, name: 'Записване на шаблони' })).toBeVisible();

  await draw(page, [
    [100, 100],
    [450, 100],
    [450, 300],
    [100, 300],
    [100, 100],
  ]);
  await expect(page.getByText(/^Разпознато: Правоъгълник \(\d+ %\)/)).toBeVisible();

  await page.getByRole('button', { name: 'Запази като „Правоъгълник“' }).click();
  await expect(
    page.getByText('Програмните шаблони разпознават правилно 1 от 1 (100 %).'),
  ).toBeVisible();
  await expect(page.getByText('Нарисувайте символа в полето.')).toBeVisible();

  await draw(page, [
    [120, 120],
    [400, 320],
  ]);
  await draw(page, [
    [400, 120],
    [120, 320],
  ]);
  await expect(page.getByText(/^Разпознато: Хикс/)).toBeVisible();
  await expectNoAxeViolations(page);
});
