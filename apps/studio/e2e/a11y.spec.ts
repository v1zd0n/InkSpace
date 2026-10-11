import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

/** Every route of the studio and the h1 it should show. */
const publicRoutes = [
  { path: '/', heading: 'Нарисувайте сайта си. Ние ще го построим.' },
  { path: '/login', heading: 'Вход' },
  { path: '/register', heading: 'Създаване на профил' },
  { path: '/no-such-page', heading: 'Страницата не е намерена' },
];

const loggedInRoutes = [
  { path: '/projects', heading: 'Моите проекти' },
  { path: '/new', heading: 'Нов сайт' },
  { path: '/p/demo-blog/edit', heading: 'Моят блог' },
  { path: '/p/demo-blog/sketch', heading: 'Скица на „Моят блог“' },
  { path: '/p/demo-blog/preview', heading: 'Преглед на „Моят блог“' },
  { path: '/p/demo-blog/manage', heading: 'Управление на „Моят блог“' },
  { path: '/p/missing/edit', heading: 'Проектът не е намерен' },
];

test.describe('axe scan of every route', () => {
  for (const route of publicRoutes) {
    test(route.path, async ({ page }) => {
      await page.goto(route.path);
      await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  for (const route of loggedInRoutes) {
    test(route.path, async ({ page }) => {
      await logIn(page);
      await page.goto(route.path);
      await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('axe scan of other states', () => {
  test('login form showing errors', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Влез' }).click();
    await expect(page.getByText('Въведете имейл.')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('editor in English on a phone-sized screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await logIn(page);
    await page.getByLabel('Език').selectOption('en');
    await page.getByRole('link', { name: 'Edit “Моят блог”' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});
