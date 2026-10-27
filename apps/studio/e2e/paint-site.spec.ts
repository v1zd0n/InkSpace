import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test.use({ viewport: { width: 1440, height: 1000 } });

const live = (page: Page) => page.locator('#ssb-live-polite');

/** Where a point of the page (in pixels of its 1280 px desktop view) is on the screen. */
async function sitePoint(page: Page, x: number, y: number) {
  const box = await page.locator('.paint-stage__canvas').boundingBox();
  if (!box) throw new Error('No painting');
  const scale = box.width / 1280;
  return { x: box.x + x * scale, y: box.y + y * scale };
}

/** The alpha of a pixel of the painting (0 where nothing is drawn). */
async function alphaAt(page: Page, x: number, y: number) {
  return page
    .locator('.paint-stage__canvas')
    .evaluate(
      (canvas: HTMLCanvasElement, [px, py]) =>
        canvas.getContext('2d')!.getImageData(px!, py!, 1, 1).data[3],
      [x, y],
    );
}

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=paint');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' }),
  ).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Върху сайта' })).toBeChecked();
  await expect(page.getByText('Всичко е запазено в сайта.')).toBeVisible();
});

test('the mouse paints over the site, and the section shows the drawing in the site', async ({
  page,
}) => {
  // The page itself lies under the painting.
  const backdrop = page.frameLocator('.site-backdrop__frame');
  await expect(backdrop.getByRole('heading', { level: 1, name: 'Блогът на Мария' })).toBeAttached();

  await page.getByRole('button', { name: 'Цвят #ff5a5a' }).click();
  const start = await sitePoint(page, 300, 420);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let step = 1; step <= 20; step += 1) {
    const point = await sitePoint(page, 300 + step * 30, 420 + Math.sin(step / 2) * 30);
    await page.mouse.move(point.x, point.y);
  }
  await page.mouse.up();
  await expect(page.getByText('Има незапазени промени.')).toBeVisible();
  await expect(page.locator('.paint-desk .sketch-summary')).toContainText('1 щрих');

  await page.getByRole('button', { name: 'Запази върху сайта' }).click();
  await expect(live(page)).toHaveText('Рисунката е запазена върху 1 секция.');
  await expect(page.getByText('Всичко е запазено в сайта.')).toBeVisible();
  await expectNoAxeViolations(page);

  // The site in the blocks mode: the first section carries the drawing, as wide as the desktop.
  await page.getByRole('button', { name: 'Блокове', exact: true }).click();
  const drawing = page
    .frameLocator('iframe.editor-preview__iframe')
    .locator('img.t-section__drawing');
  await expect(drawing).toHaveCount(1);
  await expect
    .poll(() => drawing.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(1280);

  // Back in the paint mode the drawing is on the painting again, where it was drawn.
  await page.getByRole('button', { name: 'Рисунка', exact: true }).click();
  await expect(page.getByText('Всичко е запазено в сайта.')).toBeVisible();
  await expect.poll(() => alphaAt(page, 300, 420)).toBeGreaterThan(0);
  await expect.poll(() => alphaAt(page, 300, 900)).toBe(0);
});

test('the keyboard says which section the cursor is in, and the picture of its own waits', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Курсор за рисуване' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(live(page)).toContainText('в секция „Блогът на Мария“');

  await page.getByRole('radio', { name: 'Отделна снимка' }).check();
  await expect(live(page)).toContainText('Отворена е отделната снимка');
  await expect(page.locator('.site-backdrop')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Сложи в сайта' })).toBeVisible();
});

test.describe('at 320 px', () => {
  test.use({ viewport: { width: 320, height: 800 } });

  test('the site to paint on fits without sideways scrolling', async ({ page }) => {
    await expect(page.locator('.site-backdrop')).toBeVisible();
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(sideways).toBe(false);
    await expectNoAxeViolations(page);
  });
});
