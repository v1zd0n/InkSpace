import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn, openSection } from './helpers';

const previewTitle = 'Преглед на страницата „Блогът на Мария“';

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await page.getByRole('treeitem', { name: 'Заглавие, ниво 1: Блогът на Мария' }).click();
  await openSection(page, 'Настройки');
});

test('a theme colour from the picker shows in the preview', async ({ page }) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  const colour = page.getByRole('group', { name: 'Цвят на текста' });

  await colour.getByRole('radio', { name: 'Основен' }).check();

  await expect(preview.getByRole('heading', { level: 1 })).toHaveCSS('color', 'rgb(29, 78, 216)');
  await expect(
    colour.getByText(/Контраст с фона: 6,\d+:1 – четим за всякакъв текст/),
  ).toBeVisible();
});

test('an own colour works by keyboard, and a weak contrast can be fixed', async ({ page }) => {
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  const colour = page.getByRole('group', { name: 'Цвят на текста' });

  await colour.getByRole('radio', { name: 'Основен' }).focus();
  await page.keyboard.press('Space');
  await colour.getByRole('radio', { name: 'Свой цвят' }).check();

  const hue = colour.getByRole('slider', { name: 'Оттенък' });
  await hue.focus();
  await page.keyboard.press('ArrowRight');
  await expect(colour.getByRole('textbox', { name: 'Код на цвета' })).not.toHaveValue('#1d4ed8');

  await colour.getByRole('textbox', { name: 'Код на цвета' }).fill('#777777');
  await expect(colour.getByText(/само за голям текст/)).toBeVisible();
  await expectNoAxeViolations(page);

  await colour.getByRole('button', { name: 'Поправи контраста' }).click();
  await expect(colour.getByRole('textbox', { name: 'Код на цвета' })).toHaveValue('#747474');
  await expect(preview.getByRole('heading', { level: 1 })).toHaveCSS('color', 'rgb(116, 116, 116)');
  await expect(page.locator('#ssb-live-polite')).toHaveText('Контрастът е поправен: 4,67:1.');
});
