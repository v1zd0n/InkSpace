import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn, openSection } from './helpers';

const previewTitle = 'Преглед на страницата „Блогът на Мария“';

async function editText(page: Page, item: RegExp, text: string) {
  await openSection(page, 'Блокове');
  await page.getByRole('treeitem', { name: item }).first().click();
  const settings = await openSection(page, 'Настройки');
  await settings.getByRole('textbox', { name: 'Текст' }).fill(text);
}

test('two tabs change the same page: the second keeps its change on the new version', async ({
  page,
  context,
}) => {
  // Two tabs, two autosaves and a reload: slower than one page, especially on a busy machine.
  test.setTimeout(60_000);
  await logIn(page);
  const second = await context.newPage();
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await second.goto('/p/demo-blog/edit?mode=blocks');
  await expect(second.getByRole('tree', { name: 'Слоеве на страницата' })).toBeVisible();

  await editText(page, /^Заглавие, ниво 1: /, 'Заглавие от първия раздел');
  await expect(page.getByRole('banner').getByText('Записано', { exact: true })).toBeVisible({
    timeout: 10_000,
  });

  await editText(second, /^Текст: Здравейте/, 'Текст от втория раздел');
  const notice = second.getByRole('region', { name: 'Страницата е променена другаде' });
  await expect(notice).toBeVisible({ timeout: 10_000 });
  await expectNoAxeViolations(second);

  await notice.getByRole('button', { name: 'Запази моите промени върху новата версия' }).click();
  await expect(notice).toBeHidden();
  await expect(second.getByRole('banner').getByText('Записано', { exact: true })).toBeVisible({
    timeout: 10_000,
  });

  await page.reload();
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Заглавие от първия раздел');
  await expect(preview.getByText('Текст от втория раздел')).toBeVisible();
});
