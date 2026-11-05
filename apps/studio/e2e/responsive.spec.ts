import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn, openSection } from './helpers';

const previewTitle = 'Преглед на страницата „Блогът на Мария“';

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
});

const devices = [
  { name: 'Компютър', width: 1280 },
  { name: 'Таблет', width: 768 },
  { name: 'Телефон', width: 390 },
] as const;

test('the preview lays the page out at each device width, without sideways scrolling', async ({
  page,
}) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  const body = preview.locator('body');

  for (const device of devices) {
    await page.getByRole('radio', { name: device.name }).check();
    await expect(
      page.getByText(new RegExp(`^Изглед „${device.name}“: ${device.width} px`)),
    ).toBeVisible();
    await expect.poll(() => body.evaluate(() => window.innerWidth)).toBe(device.width);
    expect(
      await body.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);

    // Columns sit side by side on wide screens and stack on phones.
    const first = await preview.locator('[data-block-id="post-1"]').boundingBox();
    const second = await preview.locator('[data-block-id="post-2"]').boundingBox();
    if (!first || !second) throw new Error('No columns');
    if (device.width > 600) expect(Math.abs(first.y - second.y)).toBeLessThan(2);
    else expect(second.y).toBeGreaterThan(first.y + first.height - 2);
  }
  await expectNoAxeViolations(page);
});

test('a style set in the phone view applies to phones only', async ({ page }) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  const title = preview.getByRole('heading', { level: 1, name: 'Блогът на Мария' });
  await page.getByRole('treeitem', { name: 'Заглавие, ниво 1: Блогът на Мария' }).click();
  const desktopSize = await title.evaluate((element) => getComputedStyle(element).fontSize);

  await page.getByRole('radio', { name: 'Телефон' }).check();
  const settings = await openSection(page, 'Настройки');
  await settings
    .getByRole('combobox', { name: 'Размер на текста' })
    .selectOption({ label: 'Малък' });
  await expect(title).not.toHaveCSS('font-size', desktopSize);

  await page.getByRole('radio', { name: 'Компютър' }).check();
  await expect(title).toHaveCSS('font-size', desktopSize);
  await expect(settings.getByRole('combobox', { name: 'Размер на текста' })).toHaveValue('');

  await page.getByRole('radio', { name: 'Телефон' }).check();
  await settings.getByRole('button', { name: 'Върни наследеното' }).click();
  await expect(title).toHaveCSS('font-size', desktopSize);
});
