import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test.use({ viewport: { width: 1440, height: 1000 } });

const description = (page: Page) => page.locator('.paint-desk .sketch-summary');

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=paint');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' }),
  ).toBeVisible();
  // The mode paints over the site first; these tests paint pictures of their own.
  await page.getByRole('radio', { name: 'Отделна снимка' }).check();
  // A fresh browser per test: the project has no paintings yet.
  await expect(description(page)).toHaveText('Рисунка 1600 на 900, бял фон. Още е празна.');
});

/** Where a point of the painting (in its own pixels) is on the screen. */
async function paintingPoint(page: Page, x: number, y: number) {
  const box = await page.locator('.paint-stage__canvas').boundingBox();
  if (!box) throw new Error('No painting');
  return { x: box.x + (x / 1600) * box.width, y: box.y + (y / 900) * box.height };
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const start = await paintingPoint(page, ...from);
  const end = await paintingPoint(page, ...to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 10 });
  await page.mouse.up();
}

/** The colour of a pixel of the painting as the page shows it. */
async function pixel(page: Page, x: number, y: number) {
  return page
    .locator('.paint-stage__canvas')
    .evaluate(
      (canvas: HTMLCanvasElement, [px, py]) => [
        ...canvas.getContext('2d')!.getImageData(px!, py!, 1, 1).data,
      ],
      [x, y],
    );
}

test('the mouse paints with brushes, shapes and the bucket; undo takes a step back', async ({
  page,
}) => {
  await page.getByRole('radio', { name: 'Фигура' }).check();
  await page.getByRole('radio', { name: 'Кръг' }).check();
  await page.getByRole('switch', { name: 'Запълнена фигура' }).check();
  await page.getByRole('button', { name: 'Цвят #ffd45a' }).click();
  await drag(page, [600, 200], [1000, 600]);
  await expect(description(page)).toContainText('1 кръг');
  // The middle of the circle is gold.
  expect(await pixel(page, 800, 400)).toEqual([255, 212, 90, 255]);

  await page.getByRole('radio', { name: 'Кофа' }).check();
  await page.getByRole('button', { name: 'Цвят #2f5bc4' }).click();
  const corner = await paintingPoint(page, 50, 50);
  await page.mouse.click(corner.x, corner.y);
  await expect(description(page)).toContainText('1 запълване');
  expect(await pixel(page, 50, 50)).toEqual([47, 91, 196, 255]);
  // The bucket stops at the edge of the circle.
  expect(await pixel(page, 800, 400)).toEqual([255, 212, 90, 255]);

  const tools = page.getByRole('group', { name: 'Инструмент' });
  await tools.getByRole('radio', { name: 'Капкомер' }).check();
  const middle = await paintingPoint(page, 800, 400);
  await page.mouse.click(middle.x, middle.y);
  await expect(tools.getByRole('radio', { name: 'Четка', exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Цвят #ffd45a' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('radio', { name: 'Маркер' }).check();
  await drag(page, [100, 800], [1500, 820]);
  await expect(description(page)).toContainText('1 щрих');

  await page.keyboard.press('Control+z');
  await expect(description(page)).not.toContainText('щрих');
  await page.getByRole('button', { name: 'Повтори' }).click();
  await expect(description(page)).toContainText('1 щрих');
  await expect(page.locator('.paint-desk .sketch-saved')).toHaveText('Запазено в този браузър.');

  // Kept in the browser: still there after a reload.
  await page.reload();
  await expect(description(page)).toContainText('1 кръг');
  expect(await pixel(page, 800, 400)).toEqual([255, 212, 90, 255]);
});

test('a selection is lifted, moved by keyboard and placed', async ({ page }) => {
  await page.getByRole('radio', { name: 'Фигура' }).check();
  await page.getByRole('radio', { name: 'Правоъгълник' }).check();
  await page.getByRole('switch', { name: 'Запълнена фигура' }).check();
  await page.getByRole('button', { name: 'Цвят #ff5a5a' }).click();
  await drag(page, [100, 100], [300, 300]);

  await page.getByRole('radio', { name: 'Избор' }).check();
  await drag(page, [80, 80], [320, 320]);
  const strip = page.getByRole('toolbar', { name: 'Избраното парче' });
  await expect(strip).toBeVisible();
  const cursor = page.getByRole('button', { name: 'Курсор за рисуване' });
  await cursor.focus();
  for (let step = 0; step < 50; step += 1) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(strip).toBeHidden();
  // Moved 500 pixels to the right: the old place is empty, the new one red.
  expect(await pixel(page, 200, 200)).toEqual([255, 255, 255, 255]);
  expect(await pixel(page, 700, 200)).toEqual([255, 90, 90, 255]);
});

test('a painting made with the keyboard alone goes onto the page, without axe violations', async ({
  page,
}) => {
  await page.getByRole('radio', { name: 'Четка', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Линия' })).toBeChecked();
  await page.getByRole('radio', { name: 'Вълна' }).check();

  const cursor = page.getByRole('button', { name: 'Курсор за рисуване' });
  await cursor.focus();
  await page.keyboard.press('Enter');
  for (let step = 0; step < 8; step += 1) await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Enter');
  await expect(description(page)).toContainText('1 линия');
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Сложи в сайта' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Сложи рисунката в сайта' });
  await expect(dialog.getByText('Рисунката е готова.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Предложи описание' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Описание на снимката' })).toHaveValue(
    /^Рисунка с 1 линия/,
  );
  await expectNoAxeViolations(page);
  await dialog.getByRole('button', { name: 'Сложи в сайта' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Блокове', exact: true }).click();
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  await expect(tree.getByRole('treeitem', { name: /^Снимка: Рисунка с 1 линия/ })).toBeVisible();
  const preview = page.frameLocator('iframe.editor-preview__iframe');
  await expect(preview.locator('img[alt^="Рисунка с 1 линия"]')).toBeVisible();
});

test.describe('at 320 px', () => {
  test.use({ viewport: { width: 320, height: 800 } });

  test('the paint mode fits without sideways scrolling', async ({ page }) => {
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(sideways).toBe(false);
    await expectNoAxeViolations(page);
  });
});

test('the particle brush leaves a swarm where the mouse goes', async ({ page }) => {
  await page.getByRole('button', { name: 'Ръка и глас' }).click();
  await page.getByRole('radio', { name: 'Частици' }).check();
  await expect(page.getByRole('region', { name: 'Камера и глас' })).toContainText(
    'Рояк от частици',
  );
  await drag(page, [300, 300], [1200, 500]);
  await expect(description(page)).toContainText('1 рояк от частици');
  await page.keyboard.press('Control+z');
  await expect(description(page)).toContainText('Още е празна.');
});
