import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test.use({ viewport: { width: 1440, height: 1000 } });

test('workspace layouts and focus keep the page and saved panel widths', async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
  const layout = page.locator('.workspace-layouts > summary');
  await layout.click();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: /^За сайт/ }).click();
  await expect(page.getByRole('complementary', { name: 'Блокове' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Настройки' })).toBeVisible();
  await expect(layout).toBeFocused();
  await page.screenshot({ path: '../../.local/editor-workspace-desktop.png' });
  const width = page.getByRole('slider', { name: 'Ширина на лявата лента' });
  await width.focus();
  await page.keyboard.press('ArrowRight');
  await expect(width).toHaveValue('23');
  const kept = await page.evaluate(() => localStorage.getItem('ssb.editor.dock'));
  // A temporary focus view must not reset the chosen width or reload the preview frame.
  const frame = await page.locator('iframe.editor-preview__iframe').elementHandle();
  await layout.focus();
  await page.keyboard.press('Shift+F');
  await expect(page.locator('.dock:visible')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Покажи панелите' })).toBeFocused();
  expect((await page.locator('.dock-center').boundingBox())!.width).toBeGreaterThan(1400);
  expect(await frame!.evaluate((element) => element.isConnected)).toBe(true);
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(width).toHaveValue('23');
  expect(await page.evaluate(() => localStorage.getItem('ssb.editor.dock'))).toBe(kept);
  await page.reload();
  await expect(width).toHaveValue('23');
  await expect(page.getByRole('button', { name: 'Фокус', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await layout.click();
  await page.getByRole('button', { name: /^За рисуване/ }).click();
  await expect(page.getByRole('radio', { name: 'Четка', exact: true })).toBeVisible();
  await expect(page.locator('.dock--right')).toHaveAttribute('data-collapsed', 'true');
  await page.screenshot({ path: '../../.local/editor-workspace-drawing.png' });
  await expectNoAxeViolations(page);
});

test('workspace choices fit a phone, keyboard focus and high contrast stay usable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
  const layout = page.locator('.workspace-layouts > summary');
  await layout.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^За сайт/ })).toBeVisible();
  await page.screenshot({ path: '../../.local/editor-workspace-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(layout).toBeFocused();
  await layout.click();
  await page.getByRole('button', { name: /^За сайт/ }).click();
  await expect(page.getByRole('complementary', { name: 'Настройки' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Фокус', exact: true }).click();
  await expect(page.locator('.dock:visible')).toHaveCount(0);
  await page.getByRole('button', { name: 'Покажи панелите' }).click();
  // The same layout uses system colours in Windows high contrast.
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await layout.click();
  await expectNoAxeViolations(page);
  await page.screenshot({ path: '../../.local/editor-workspace-contrast.png', fullPage: true });
});
