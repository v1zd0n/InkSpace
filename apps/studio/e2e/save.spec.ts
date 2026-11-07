import { expect, type Page, test } from '@playwright/test';

import { logIn, openSection } from './helpers';

const previewTitle = 'Преглед на страницата „Блогът на Мария“';
const titleItem = /^Заглавие, ниво 1: /;

async function openTitle(page: Page) {
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await page.getByRole('treeitem', { name: titleItem }).click();
  return openSection(page, 'Настройки');
}

const saved = (page: Page) => page.getByRole('banner').getByText('Записано', { exact: true });

test.beforeEach(async ({ page }) => {
  await logIn(page);
});

test('a change made in the phone view is saved and is still there after a reload', async ({
  page,
}) => {
  let settings = await openTitle(page);
  await page.getByRole('radio', { name: 'Телефон' }).check();
  await settings
    .getByRole('combobox', { name: 'Размер на текста' })
    .selectOption({ label: 'Малък' });
  await expect(
    page.getByRole('banner').getByText('Незаписани промени', { exact: true }),
  ).toBeVisible();
  await expect(saved(page)).toBeVisible({ timeout: 10_000 });

  await page.reload();
  settings = await openTitle(page);
  await page.getByRole('radio', { name: 'Телефон' }).check();
  await expect(settings.getByRole('combobox', { name: 'Размер на текста' })).toHaveValue('sm');
  await page.getByRole('radio', { name: 'Компютър' }).check();
  await expect(settings.getByRole('combobox', { name: 'Размер на текста' })).toHaveValue('');
});

test('without a connection changes wait, and nothing is lost when it is back', async ({
  page,
  context,
}) => {
  const settings = await openTitle(page);
  await context.setOffline(true);
  await settings.getByRole('textbox', { name: 'Текст' }).fill('Блогът на Мария без връзка');
  await expect(
    page.getByRole('banner').getByText('Без връзка – пази се тук', { exact: true }),
  ).toBeVisible({
    timeout: 10_000,
  });

  await context.setOffline(false);
  await expect(saved(page)).toBeVisible({ timeout: 10_000 });
  await page.reload();
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Блогът на Мария без връзка');
});

test('changes of a tab closed without a connection come back when the editor opens again', async ({
  page,
  context,
}) => {
  const settings = await openTitle(page);
  await context.setOffline(true);
  await settings.getByRole('textbox', { name: 'Текст' }).fill('Запазено на компютъра');
  await expect(
    page.getByRole('banner').getByText('Без връзка – пази се тук', { exact: true }),
  ).toBeVisible({
    timeout: 10_000,
  });
  await page.close();

  await context.setOffline(false);
  const again = await context.newPage();
  await again.goto('/p/demo-blog/edit?mode=blocks');
  const preview = again.frameLocator(`iframe[title="${previewTitle}"]`);
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Запазено на компютъра');
  await expect(again.locator('#ssb-live-polite')).toHaveText(
    'Върнати са незаписани промени от последния път.',
  );
  await expect(saved(again)).toBeVisible({ timeout: 10_000 });

  await again.reload();
  await expect(
    again.frameLocator(`iframe[title="${previewTitle}"]`).getByRole('heading', { level: 1 }),
  ).toHaveText('Запазено на компютъра');
});

test('Ctrl+Z undoes and Ctrl+Shift+Z redoes, also in the preview', async ({ page }) => {
  const settings = await openTitle(page);
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  await settings.getByRole('textbox', { name: 'Текст' }).fill('Ново заглавие');
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Ново заглавие');

  await page.keyboard.press('Control+Z');
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Блогът на Мария');
  await expect(page.locator('#ssb-live-polite')).toHaveText(
    'Отменено: промяна на „Текст“ в „Заглавие“',
  );
  await page.keyboard.press('Control+Shift+Z');
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Ново заглавие');
});
