import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

const panels = [
  { path: '', heading: 'Преглед' },
  { path: '/forms', heading: 'Форми' },
  { path: '/publishing', heading: 'Публикуване' },
  { path: '/seo', heading: 'Търсачки и споделяне' },
  { path: '/domain', heading: 'Домейн' },
  { path: '/visitors', heading: 'Посетители' },
  { path: '/team', heading: 'Екип' },
  { path: '/modules', heading: 'Модули' },
  { path: '/advanced', heading: 'Разширени' },
];

test.describe('the Management tab', () => {
  test.beforeEach(async ({ page }) => {
    await logIn(page);
  });

  for (const panel of panels) {
    test(`the "${panel.heading}" panel has no axe violations`, async ({ page }) => {
      await page.goto(`/p/demo-blog/manage${panel.path}`);
      await expect(page.getByRole('heading', { level: 2, name: panel.heading })).toBeVisible();
      // Wait for the panel's data, so axe looks at the finished panel.
      await expect(page.getByRole('status').filter({ hasText: 'Зареждане' })).toHaveCount(0);
      await expectNoAxeViolations(page);
    });
  }

  test('works by keyboard: the menu, a form with an error and a confirmation', async ({ page }) => {
    await page.goto('/p/demo-blog/manage');
    const menu = page.getByRole('navigation', { name: 'Части на управлението' });
    await menu.getByRole('link', { name: 'Домейн' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 2, name: 'Домейн' })).toBeVisible();

    const name = page.getByRole('textbox', { name: 'Вашият домейн' });
    await name.focus();
    await page.keyboard.type('maria-blog.bg');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('table', { name: 'DNS записи за maria-blog.bg' })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.getByRole('button', { name: 'Провери' }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Сайтът работи на maria-blog.bg.')).toBeVisible();

    const remove = page.getByRole('button', { name: 'Махни домейна' });
    await remove.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('alertdialog', { name: 'Да се махне ли домейнът?' });
    await expect(dialog.getByRole('button', { name: 'Отказ' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(remove).toBeFocused();
  });
});
