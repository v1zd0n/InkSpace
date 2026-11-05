import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn, openSection } from './helpers';

const previewTitle = 'Преглед на страницата „Блогът на Мария“';

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
});

test('a block from the library goes after the selected block, by keyboard', async ({ page }) => {
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  await tree.getByRole('treeitem', { name: /^Заглавие, ниво 1: / }).focus();
  await page.keyboard.press('Enter');

  await page.getByRole('tab', { name: 'Добави блок' }).focus();
  await page.keyboard.press('Enter');
  const button = page.getByRole('button', { name: 'Бутон', exact: true });
  await button.focus();
  await expectNoAxeViolations(page);
  await page.keyboard.press('Enter');

  await expect(page.locator('#ssb-live-polite')).toHaveText(
    /^Добавен: Бутон: Научете повече\. Позиция 2 от 5 в „Секция: Начало“\.$/,
  );
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  await expect(preview.getByRole('link', { name: 'Научете повече' })).toBeVisible();
  await openSection(page, 'Настройки');
  await expect(page.getByText('Избран блок: Бутон')).toBeVisible();
});
