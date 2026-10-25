import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

/**
 * "Подобри с изкуствен интелект" (A23). In the browser the sheet goes as a real PNG from the
 * canvas; the mock API answers with the stand-in rules of @ssb/sketch in place of the model.
 */

const dialog = (page: Page) =>
  page.getByRole('dialog', { name: 'Подобрение с изкуствен интелект' });

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/sketch');
  await expect(page.getByRole('heading', { level: 1, name: /^Скица на/ })).toBeVisible();
  await expect(page.locator('.sketch-desk[data-site="ready"]')).toBeAttached();
  const palette = page.getByRole('region', { name: 'Готови фигури' });
  await palette.getByRole('button', { name: 'Текст' }).click();
  await palette.getByRole('button', { name: 'Снимка' }).click();
});

test('the proposal is read, compared and accepted by keyboard, without axe violations', async ({
  page,
}) => {
  const improve = page.getByRole('button', { name: 'Подобри с изкуствен интелект' });
  await improve.focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page).getByRole('heading', { name: 'Предложение' })).toBeFocused();
  await expect(dialog(page)).toContainText('Блок 2: „Текст“ става „Заглавие“.');
  await expect(dialog(page).getByRole('region', { name: 'С поправките' })).toContainText(
    'Заглавие (променено)',
  );
  await expectNoAxeViolations(page);

  await dialog(page).getByRole('button', { name: 'Приеми поправките' }).click();
  await expect(page.locator('#ssb-live-polite')).toHaveText(
    /^На страницата са добавени 2 блока от скицата/,
  );
  await expect(page.getByText('Листът е празен.')).toBeVisible();
});

test('Escape closes the proposal and nothing changes', async ({ page }) => {
  const improve = page.getByRole('button', { name: 'Подобри с изкуствен интелект' });
  await improve.click();
  await expect(dialog(page).getByRole('heading', { name: 'Предложение' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(improve).toBeFocused();
  await expect(page.getByText(/^На листа: 0 линии и 2 фигури\./)).toBeVisible();
});

test.describe('at 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('the proposal fits without sideways scrolling', async ({ page }) => {
    await page.getByRole('button', { name: 'Подобри с изкуствен интелект' }).click();
    await expect(dialog(page).getByRole('heading', { name: 'Предложение' })).toBeVisible();
    const fits = await dialog(page).evaluate(
      (element) =>
        element.scrollWidth <= element.clientWidth &&
        element.getBoundingClientRect().right <= document.documentElement.clientWidth,
    );
    expect(fits).toBe(true);
  });
});
