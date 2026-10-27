import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test.use({ viewport: { width: 1280, height: 1000 } });

const summary = (page: Page) => page.locator('.sketch-summary');
const live = (page: Page) => page.locator('#ssb-live-polite');

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/sketch');
  await expect(page.getByRole('heading', { level: 1, name: 'Скица на „Моят блог“' })).toBeVisible();
  await expect(summary(page)).toHaveText('Листът е празен.');
  // The site lies under the sheet, measured: the blocks land where they are drawn.
  await expect(page.locator('.sketch-desk[data-site="ready"]')).toBeAttached();
});

/** Where a point of the sheet is on screen (the sheet scales to the board's width). */
async function sheetPoint(page: Page, x: number, y: number) {
  const box = await page.locator('.sketch-board__sheet').boundingBox();
  if (!box) throw new Error('No sheet');
  const scale = box.width / 1280;
  return { x: box.x + x * scale, y: box.y + y * scale };
}

/** A mouse line through points given in sheet units. */
async function drawWithMouse(page: Page, points: [number, number][]) {
  const [first, ...rest] = points;
  const start = await sheetPoint(page, ...first!);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const point of rest) {
    const next = await sheetPoint(page, ...point);
    await page.mouse.move(next.x, next.y, { steps: 8 });
  }
  await page.mouse.up();
}

test('lines drawn with the mouse are kept, undone, erased and still there after a reload', async ({
  page,
}) => {
  await drawWithMouse(page, [
    [100, 100],
    [700, 100],
  ]);
  await drawWithMouse(page, [
    [100, 300],
    [700, 300],
    [700, 600],
  ]);
  await expect(summary(page)).toHaveText('На листа: 2 линии и 0 фигури.');

  await page.getByRole('button', { name: 'Отмени' }).click();
  await expect(summary(page)).toHaveText('На листа: 1 линия и 0 фигури.');
  await page.getByRole('button', { name: 'Повтори' }).click();
  await expect(summary(page)).toHaveText('На листа: 2 линии и 0 фигури.');

  await page.getByRole('radio', { name: 'Гума' }).check();
  await drawWithMouse(page, [
    [400, 60],
    [400, 140],
  ]);
  await expect(summary(page)).toHaveText('На листа: 1 линия и 0 фигури.');

  await expect(page.getByText('Запазено в този браузър.')).toBeVisible();
  await page.reload();
  await expect(summary(page)).toHaveText('На листа: 1 линия и 0 фигури.');
  await expectNoAxeViolations(page);
});

test.describe('with a touch screen', () => {
  test.use({ hasTouch: true });

  test('a finger draws a line', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    const from = await sheetPoint(page, 200, 200);
    const to = await sheetPoint(page, 800, 260);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let step = 1; step <= 10; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: from.x + ((to.x - from.x) * step) / 10, y: from.y + ((to.y - from.y) * step) / 10 },
        ],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

    await expect(summary(page)).toHaveText('На листа: 1 линия и 0 фигури.');
  });
});

test('a whole sketch can be made with the keyboard alone', async ({ page }) => {
  const palette = page.getByRole('region', { name: 'Готови фигури' });
  await palette.getByRole('button', { name: 'Заглавие' }).focus();
  await page.keyboard.press('Enter');
  const heading = page.getByRole('button', { name: /^Заглавие, / });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS('outline-style', 'solid');

  // Move it to the right and make it wider.
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(heading).toHaveAccessibleName(/, 610 на 40$/);

  await palette.getByRole('button', { name: 'Снимка' }).focus();
  await page.keyboard.press('Enter');
  await palette.getByRole('button', { name: 'Бутон' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^Бутон, / })).toBeFocused();

  // Under the page, where the next blocks of the page go.
  await expect(summary(page)).toHaveText(
    /^На листа: 0 линии и 3 фигури\. Фигури: Заглавие .*; Снимка .*; Бутон .*\.$/,
  );
  // Tab goes through the shapes in reading order.
  await heading.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /^Снимка, / })).toBeFocused();
  await expectNoAxeViolations(page);
});

test('a picture and text drawn on a section become blocks in that section', async ({ page }) => {
  // A box with an X in it, then a zigzag next to it.
  await drawWithMouse(page, [
    [100, 150],
    [600, 150],
    [600, 450],
    [100, 450],
    [100, 150],
  ]);
  await page.waitForTimeout(700);
  await drawWithMouse(page, [
    [130, 180],
    [570, 420],
  ]);
  await drawWithMouse(page, [
    [570, 180],
    [130, 420],
  ]);
  await page.waitForTimeout(700);
  await drawWithMouse(page, [
    [700, 200],
    [740, 170],
    [780, 200],
    [820, 170],
    [860, 200],
    [900, 170],
    [940, 200],
    [980, 170],
    [1020, 200],
  ]);

  await page.getByRole('button', { name: 'Превърни в блокове' }).click();
  await expect(live(page)).toHaveText(/^В секцията са добавени 2 блока от скицата/);
  await expect(summary(page)).toHaveText('Листът е празен.');
  // The site under the sheet shows them at once, in the first section.
  const site = page.frameLocator('.site-backdrop__frame');
  await expect(site.locator('[data-block-id="hero"] .t-columns')).toHaveCount(1);
  await expectNoAxeViolations(page);

  // Undo here takes the blocks away and brings the lines back.
  await page.keyboard.press('Control+z');
  await expect(summary(page)).toHaveText(/^На листа: 4 линии/);
  await expect(site.locator('[data-block-id="hero"] .t-columns')).toHaveCount(0);
  await page.keyboard.press('Control+Shift+z');
  await expect(summary(page)).toHaveText('Листът е празен.');

  // The same blocks in the blocks mode: new columns in the first section, beside the old ones.
  await page.getByRole('button', { name: 'Блокове', exact: true }).click();
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  await expect(tree.getByRole('treeitem', { name: 'Колони' })).toHaveCount(2);
});

test('a page made with the keyboard alone, from the palette to the editor', async ({ page }) => {
  const palette = page.getByRole('region', { name: 'Готови фигури' });
  for (const name of ['Заглавие', 'Текст', 'Бутон']) {
    await palette.getByRole('button', { name }).focus();
    await page.keyboard.press('Enter');
  }
  await page.getByRole('button', { name: 'Превърни в блокове' }).focus();
  await page.keyboard.press('Enter');
  await expect(live(page)).toHaveText(/^На страницата са добавени 3 блока от скицата/);

  // A new section at the end of the page, before its footer, selected in the blocks mode.
  await page.getByRole('button', { name: 'Блокове', exact: true }).focus();
  await page.keyboard.press('Enter');
  const settings = page.getByRole('complementary', { name: 'Настройки' });
  await expect(settings.getByText('Избран блок: Секция')).toBeVisible();
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  await expect(tree.getByRole('treeitem', { name: /^Бутон/ })).not.toHaveCount(0);
});

test('unsure blocks are marked in the editor and checked with F8', async ({ page }) => {
  // Drawing, building the page and an accessibility scan of the editor take a while.
  test.setTimeout(60_000);
  // An empty box of middle size: the recognizer reads it as a section, but is not sure.
  await drawWithMouse(page, [
    [200, 200],
    [800, 200],
    [800, 560],
    [200, 560],
    [200, 200],
  ]);
  await page.getByRole('button', { name: 'Превърни в блокове' }).click();
  await expect(live(page)).toHaveText(/добавен 1 блок от скицата/);
  await page.getByRole('button', { name: 'Блокове', exact: true }).click();

  const blocks = page.getByRole('complementary', { name: 'Блокове' });
  await expect(blocks.getByText('1 блок от скицата чака проверка.')).toBeVisible();
  await expect(
    page
      .getByRole('tree', { name: 'Слоеве на страницата' })
      .getByRole('treeitem', { name: /несигурно$/ }),
  ).toBeVisible();

  await page.keyboard.press('F8');
  const review = page.getByRole('region', { name: 'Дали имахте предвид…?' });
  await expect(review.getByRole('heading', { name: 'Дали имахте предвид…?' })).toBeFocused();
  await expectNoAxeViolations(page);

  await page.keyboard.press('Tab');
  await expect(review.getByRole('button', { name: /^Да, това е „/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(blocks.getByText(/чака проверка/)).toBeHidden();
});

test('the drawing is read while it is drawn, and becomes a block when the pen rests', async ({
  page,
}) => {
  await drawWithMouse(page, [
    [700, 250],
    [1150, 250],
    [1150, 520],
    [700, 520],
    [700, 250],
  ]);
  await page.waitForTimeout(700);
  await drawWithMouse(page, [
    [730, 280],
    [1120, 490],
  ]);
  await drawWithMouse(page, [
    [1120, 280],
    [730, 490],
  ]);
  await expect(page.locator('.sketch-reading__label')).toHaveText(/^Снимка/);
  await expect(live(page)).toHaveText('Чета: Снимка.');

  await page.getByRole('switch', { name: 'Превръщай веднага в блокове' }).check();
  await expect(live(page)).toHaveText(/^В секцията е добавен 1 блок от скицата/, {
    timeout: 8000,
  });
  await expect(summary(page)).toHaveText('Листът е празен.');
});

test('pen gestures select, move and delete blocks on the site, and undo takes them back', async ({
  page,
}) => {
  await page.getByRole('radio', { name: 'Жестове' }).check();
  const site = page.frameLocator('.site-backdrop__frame');
  const boxOf = async (id: string) => {
    const box = await site.locator(`[data-block-id="${id}"]`).boundingBox();
    if (!box) throw new Error(`No ${id}`);
    return box;
  };
  const stroke = async (points: [number, number][]) => {
    const [first, ...rest] = points;
    await page.mouse.move(...first!);
    await page.mouse.down();
    for (const point of rest) await page.mouse.move(...point, { steps: 3 });
    await page.mouse.up();
  };

  // A loop around the photo selects it.
  const photo = await boxOf('hero-photo');
  const loop: [number, number][] = [];
  for (let step = 0; step <= 40; step += 1) {
    const angle = (step / 40) * Math.PI * 2;
    loop.push([
      photo.x + photo.width / 2 + Math.cos(angle) * (photo.width / 2 + 15),
      photo.y + photo.height / 2 + Math.sin(angle) * (photo.height / 2 + 15),
    ]);
  }
  await stroke(loop);
  await expect(live(page)).toHaveText('Избрано: Снимка.');

  // A line from the button to the second section moves it there.
  const button = await boxOf('hero-cta');
  const latest = await boxOf('latest');
  await stroke([
    [button.x + button.width / 2, button.y + button.height / 2],
    [latest.x + latest.width / 2, latest.y + latest.height - 20],
  ]);
  await expect(live(page)).toHaveText('Преместено: Бутон.');
  await expect(site.locator('[data-block-id="latest"] [data-block-id="hero-cta"]')).toHaveCount(1);

  // A scribble over the photo deletes it; undo brings it back.
  const scribble: [number, number][] = [];
  for (let step = 0; step <= 10; step += 1) {
    scribble.push([
      photo.x + 40 + (step % 2) * (photo.width - 80),
      photo.y + 30 + (step * (photo.height - 60)) / 10,
    ]);
  }
  await stroke(scribble);
  await expect(live(page)).toHaveText(/^Изтрито: Снимка/);
  await expect(site.locator('[data-block-id="hero-photo"]')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(site.locator('[data-block-id="hero-photo"]')).toHaveCount(1);
  await expectNoAxeViolations(page);
});
