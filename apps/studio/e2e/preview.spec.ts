import { expect, test } from '@playwright/test';

import { logIn, openSection } from './helpers';

const previewTitle = 'Преглед на страницата „Блогът на Мария“';

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
});

test('the live preview shows the page and selects the block that is clicked', async ({ page }) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  const title = preview.getByRole('heading', { level: 1, name: 'Блогът на Мария' });
  await expect(title).toBeVisible();

  await title.click();

  await openSection(page, 'Настройки');
  await expect(page.getByText('Избран блок: Заглавие')).toBeVisible();
  await expect(preview.locator('#ssb-overlay-selected')).toHaveText('Заглавие');
});

test('links in the preview select their block instead of navigating', async ({ page }) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);

  await preview.getByRole('link', { name: 'Прочетете последната статия' }).click();

  await openSection(page, 'Настройки');
  await expect(page.getByText('Избран блок: Бутон')).toBeVisible();
  await expect(preview.getByRole('heading', { level: 1, name: 'Блогът на Мария' })).toBeVisible();
});

test('a primary button shows its text in a readable colour', async ({ page }) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  const button = preview.getByRole('link', { name: 'Прочетете последната статия' });
  await expect(button).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(button).toHaveCSS('background-color', 'rgb(29, 78, 216)');
});
