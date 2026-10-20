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
  const confirm = page.getByRole('alertdialog', {
    name: 'Да се построи ли страницата от скицата?',
  });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Построй страницата' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
  await expect(page.getByRole('treeitem', { name: /^Заглавие, ниво 1: / })).toBeVisible();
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
