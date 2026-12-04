import { expect, test } from '@playwright/test';

import { demoAccount, logIn, tabTo } from './helpers';

test('log in and open a project with the keyboard only', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1, name: 'Вход' })).toBeVisible();

  // The skip link is the first stop and is visible when focused.
  await page.keyboard.press('Tab');
  const skipLink = page.getByRole('link', { name: 'Към основното съдържание' });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Имейл')).toBeFocused();
  await page.keyboard.type(demoAccount.email);
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Парола')).toBeFocused();
  await page.keyboard.type(demoAccount.password);
  await page.keyboard.press('Enter');

  // After every navigation focus starts at the new page's heading.
  await expect(page.getByRole('heading', { level: 1, name: 'Моите проекти' })).toBeFocused();

  await page.keyboard.press('Tab');
  // The "Нов сайт" button of the page header (the menu has one too, and so does the last card).
  await expect(
    page.getByRole('main').getByRole('link', { name: 'Нов сайт', exact: true }),
  ).toBeFocused();
  // Past the search, the order and the filter of the projects, and the card's star.
  const editLink = page.getByRole('link', { name: 'Редактирай „Моят блог“' });
  await tabTo(page, editLink, { limit: 8 });
  await expect(editLink).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');

  // The editor opens painting on the site, where it starts.
  await expect(
    page.getByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' }),
  ).toBeFocused();
});

test('go from the start page to registration with the keyboard only', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Нарисувайте сайта. Ние ще го построим.' }),
  ).toBeVisible();

  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await page.keyboard.press('Tab');
  const start = page.getByRole('main').getByRole('link', { name: 'Създайте профил' }).first();
  await expect(start).toBeFocused();
  await expect(start).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { level: 1, name: 'Създаване на профил' })).toBeFocused();
});

test('switch the preview device with the arrow keys', async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');

  const desktop = page.getByRole('radio', { name: 'Компютър' });
  await desktop.focus();
  await expect(desktop).toBeChecked();

  await page.keyboard.press('ArrowRight');

  await expect(page.getByRole('radio', { name: 'Таблет' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Таблет' })).toBeFocused();
});

test('register a new account with the keyboard only', async ({ page }) => {
  // The stand-in Supabase of the dev server keeps its accounts while it runs: a new one each time.
  const unique = Date.now().toString(36);
  await page.goto('/register');
  await page.getByLabel('Име', { exact: true }).focus();

  await page.keyboard.type('Иван');
  await page.keyboard.press('Tab');
  await page.keyboard.type(`ivan_${unique}`);
  await page.keyboard.press('Tab');
  await page.keyboard.type(`ivan.${unique}@primer.bg`);
  await page.keyboard.press('Tab');
  await page.keyboard.type('tainaparola');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { level: 1, name: 'Моите проекти' })).toBeFocused();
  await expect(page.getByText('Все още нямате сайтове.')).toBeVisible();
});
