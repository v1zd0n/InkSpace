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
