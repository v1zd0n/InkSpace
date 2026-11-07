import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn, openSection } from './helpers';

const previewTitle = 'Преглед на страницата „Блогът на Мария“';

async function openTheme(page: Page) {
  await page.goto('/p/demo-blog/edit?mode=blocks');
  const settings = await openSection(page, 'Настройки');
  await page.getByRole('tab', { name: 'Тема на сайта' }).click();
  return settings;
}

test.beforeEach(async ({ page }) => {
  await logIn(page);
});

test('a ready-made theme applies in one click and undoes in one step', async ({ page }) => {
  const settings = await openTheme(page);
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  const button = preview.getByRole('link', { name: 'Прочетете последната статия' });

  await settings.getByRole('button', { name: 'Висок контраст' }).click();
  await expect(preview.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(button).toHaveCSS('background-color', 'rgb(255, 255, 0)');
  await expect(button).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(settings.getByRole('button', { name: 'Висок контраст' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectNoAxeViolations(page);

  await page.keyboard.press('Control+Z');
  await expect(preview.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('the primary colour changes every block that uses it', async ({ page }) => {
  const settings = await openTheme(page);
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);

  await settings.getByText('Основен цвят: #1d4ed8').click();
  await settings
    .getByRole('group', { name: 'Основен цвят' })
    .getByRole('textbox', { name: 'Код на цвета' })
    .fill('#0f5132');

  const green = 'rgb(15, 81, 50)';
  await expect(preview.getByRole('link', { name: 'Прочетете последната статия' })).toHaveCSS(
    'background-color',
    green,
  );
  // Secondary buttons draw their text and border in the primary colour.
  await expect(preview.getByRole('link', { name: 'Прочетете „Римският стадион“' })).toHaveCSS(
    'color',
    green,
  );
  await expect(preview.getByRole('link', { name: 'Пишете ми' })).toHaveCSS(
    'border-top-color',
    green,
  );
});

test('a web font with Cyrillic loads in the preview, and the theme is saved', async ({ page }) => {
  const settings = await openTheme(page);
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  await settings
    .getByRole('combobox', { name: 'Шрифт за заглавията' })
    .selectOption({ label: 'Lora' });

  const title = preview.getByRole('heading', { level: 1 });
  await expect(title).toHaveCSS('font-family', /^Lora, /);
  await expect
    .poll(() => title.evaluate(() => document.fonts.check("700 32px 'Lora'", 'Блог')))
    .toBe(true);

  await expect(page.getByRole('banner').getByText('Записано', { exact: true })).toBeVisible({
    timeout: 10_000,
  });
  await page.reload();
  await expect(
    page.frameLocator(`iframe[title="${previewTitle}"]`).getByRole('heading', { level: 1 }),
  ).toHaveCSS('font-family', /^Lora, /);
});
