import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test.use({ viewport: { width: 1440, height: 1000 } });

test('the sections take a quarter of the screen, are resized by mouse and keyboard, and fold', async ({
  page,
}) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
  const column = page.locator('.dock--right');
  const width = page.getByRole('slider', { name: 'Ширина на дясната лента' });
  await expect(width).toHaveAttribute('aria-valuetext', '24 % от екрана');
  expect((await column.boundingBox())!.width).toBeGreaterThan(300);

  // Dragged with the mouse away from the edge of the screen: wider.
  const grip = (await page.locator('.dock-splitter--right .dock-splitter__grip').boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 300);
  await page.mouse.down();
  await page.mouse.move(1000, grip.y + 300, { steps: 10 });
  await page.mouse.up();
  await expect(width).toHaveAttribute('aria-valuetext', /^3\d % от екрана$/);
  expect((await column.boundingBox())!.width).toBeLessThan(480);

  // With the keyboard: the arrow keys, End for the widest.
  await width.focus();
  await page.keyboard.press('End');
  await expect(width).toHaveAttribute('aria-valuetext', /^[5-8]\d % от екрана$/);
  await page.keyboard.press('Home');
  await expect(width).toHaveAttribute('aria-valuetext', '15 % от екрана');
  await page.keyboard.press('ArrowLeft');
  await expect(width).toHaveAttribute('aria-valuetext', '16 % от екрана');
  await expectNoAxeViolations(page);

  // Folded: the column of buttons alone, the site on the rest of the screen; and back.
  await column.getByRole('button', { name: 'Свий лентата' }).click();
  await expect(page.getByRole('button', { name: 'Блокове', exact: true }).first()).toBeVisible();
  expect((await column.boundingBox())!.width).toBeLessThan(120);
  await column.getByRole('button', { name: 'Разгъни лентата' }).click();
  await expect(width).toBeAttached();
});

test('the edge beside the site lies over neither the chat nor the list of pages', async ({
  page,
}) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await page.getByRole('button', { name: 'Попитай асистента' }).click();
  const chat = page.locator('.chat-window');
  await expect(chat).toBeVisible();
  const edge = (await page.locator('.dock-splitter--right').boundingBox())!;
  expect((await chat.boundingBox())!.x).toBeGreaterThanOrEqual(edge.x + edge.width - 1);

  // The list of pages opens over the edge of the left column, never under it.
  await page.locator('.pages-menu__button').click();
  const panel = page.locator('.pages-menu__panel');
  await expect(panel).toBeVisible();
  const leftEdge = (await page.locator('.dock-splitter--left').boundingBox())!;
  const onTop = await panel.evaluate(
    (element, x) => {
      const box = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(x, box.bottom - 10));
    },
    leftEdge.x + leftEdge.width / 2,
  );
  expect(onTop).toBe(true);
});

test('the chat can be read in the dark theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await logIn(page);
  await page.goto('/new');
  await page
    .getByRole('button', { name: /[Пп]разен/ })
    .first()
    .click();
  await page.waitForURL(/\/edit/);
  await page.getByRole('button', { name: 'Попитай асистента' }).click();
  await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  const input = page.getByRole('textbox', { name: 'Вашата молба' });
  await input.fill('Смени заглавието на „Добър ден“.');
  await input.press('Enter');
  // On an empty site the snail first asks about the site; its answer is what axe reads.
  await expect(page.getByRole('region', { name: 'Няколко въпроса за сайта' })).toBeVisible({
    timeout: 15_000,
  });
  await expectNoAxeViolations(page);
});
