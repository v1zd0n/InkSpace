import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

const previewTitle = 'Преглед на страницата „Блогът на Мария“';
const titleItem = 'Заглавие, ниво 1: Блогът на Мария';

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit');
});

test('changes in the properties panel show in the preview at once', async ({ page }) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  await page.getByRole('treeitem', { name: titleItem }).click();

  const settings = page.getByRole('complementary', { name: 'Настройки' });
  await settings.getByRole('textbox', { name: 'Текст' }).fill('Пътешествия из Пловдив');
  const title = preview.getByRole('heading', { level: 1, name: 'Пътешествия из Пловдив' });
  await expect(title).toBeVisible();

  await settings.getByRole('combobox', { name: 'Подравняване' }).selectOption({ label: 'Вдясно' });
  await expect(title).toHaveCSS('text-align', 'right');

  await expectNoAxeViolations(page);
});

test('the properties panel works by keyboard alone', async ({ page }) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  await page
    .getByRole('tree', { name: 'Слоеве на страницата' })
    .getByRole('treeitem')
    .first()
    .focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');

  const settings = page.getByRole('complementary', { name: 'Настройки' });
  await settings.getByRole('spinbutton', { name: 'Ниво' }).focus();
  await page.keyboard.press('ArrowUp');
  await expect(preview.getByRole('heading', { level: 2, name: 'Блогът на Мария' })).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(settings.getByRole('slider', { name: 'Ниво, плъзгач' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(preview.getByRole('heading', { level: 3, name: 'Блогът на Мария' })).toBeVisible();

  const hidden = settings.getByRole('switch', { name: 'Скрий в този изглед' });
  await hidden.focus();
  await page.keyboard.press('Space');
  await expect(hidden).toBeChecked();
  await expect(preview.getByRole('heading', { name: 'Блогът на Мария' })).toBeHidden();
});

test('an invalid value shows an error and keeps the page as it was', async ({ page }) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  await page.getByRole('treeitem', { name: titleItem }).click();

  const text = page.getByRole('complementary', { name: 'Настройки' }).getByRole('textbox', {
    name: 'Текст',
  });
  await text.fill('');

  await expect(text).toHaveAttribute('aria-invalid', 'true');
  await expect(text).toHaveAccessibleDescription(
    'Полето не може да е празно. Страницата не е променена.',
  );
  await expect(preview.getByRole('heading', { level: 1, name: 'Блогът на Мария' })).toBeVisible();
  await expectNoAxeViolations(page);
});
