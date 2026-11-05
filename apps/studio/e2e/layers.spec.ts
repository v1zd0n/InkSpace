import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

const previewTitle = 'Преглед на страницата „Блогът на Мария“';

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
});

test('the layers tree works by keyboard and stays in sync with the preview', async ({ page }) => {
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);

  await tree.getByRole('treeitem').first().focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');

  await expect(
    tree.getByRole('treeitem', { name: 'Заглавие, ниво 1: Блогът на Мария' }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(preview.locator('#ssb-overlay-selected')).toHaveText('Заглавие');
  await expect(page.locator('#ssb-live-polite')).toHaveText(
    'Избрано: Заглавие, ниво 1: Блогът на Мария',
  );
});

test('a block clicked in the preview is selected in the tree', async ({ page }) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  await preview.getByRole('img', { name: 'Мария пред Античния театър в Пловдив' }).click();

  await expect(
    page.getByRole('treeitem', { name: 'Снимка: Мария пред Античния театър в Пловдив' }),
  ).toHaveAttribute('aria-selected', 'true');
});

test('deleting from the tree asks first, and the preview follows', async ({ page }) => {
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);

  await tree
    .getByRole('treeitem', { name: 'Снимка: Мария пред Античния театър в Пловдив' })
    .focus();
  await page.keyboard.press('Delete');

  const dialog = page.getByRole('alertdialog', { name: 'Да изтрия ли блока?' });
  await expect(dialog.getByRole('button', { name: 'Отказ' })).toBeFocused();
  await expectNoAxeViolations(page);

  await dialog.getByRole('button', { name: 'Изтрий' }).click();

  await expect(
    preview.getByRole('img', { name: 'Мария пред Античния театър в Пловдив' }),
  ).toHaveCount(0);
  await expect(tree.getByRole('treeitem', { name: /^Бутон: Прочетете последната/ })).toBeFocused();
});
