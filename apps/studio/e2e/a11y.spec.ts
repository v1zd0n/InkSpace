import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

/**
 * Every route of the studio and the h1 it should show. The start page is checked with less motion:
 * in CI there is no graphics card, and a page that moves leaves axe too little of the processor
 * (its motion has tests of its own).
 */
const publicRoutes = [
  { path: '/', heading: 'Нарисувайте сайта. Ние ще го построим.', stopMotion: true },
  { path: '/login', heading: 'Вход' },
  { path: '/register', heading: 'Създаване на профил' },
  { path: '/accessibility', heading: 'Декларация за достъпност' },
  { path: '/privacy', heading: 'Поверителност и бисквитки' },
  { path: '/terms', heading: 'Условия за ползване' },
  { path: '/help', heading: 'Помощ' },
  { path: '/help/publish', heading: 'Публикуване' },
  { path: '/no-such-page', heading: 'Страницата не е намерена' },
];

const loggedInRoutes = [
  { path: '/projects', heading: 'Моите проекти' },
  { path: '/new', heading: 'Нов сайт' },
  { path: '/p/demo-blog/edit?mode=blocks', heading: 'Моят блог' },
  { path: '/p/demo-blog/sketch', heading: 'Скица на „Моят блог“' },
  { path: '/p/demo-blog/edit?mode=paint', heading: 'Рисунка за „Моят блог“' },
  { path: '/p/demo-blog/preview', heading: 'Преглед на „Моят блог“' },
  { path: '/p/demo-blog/ready', heading: 'Моят блог' },
  { path: '/p/demo-portfolio/edit?mode=blocks', heading: 'Портфолио на Иван' },
  { path: '/dev/templates', heading: 'Записване на шаблони' },
  { path: '/lab/collect', heading: 'Събиране на рисунки' },
  { path: '/lab/label', heading: 'Отбелязване на рисунки' },
  { path: '/lab/session', heading: 'Сесия за тестване' },
  { path: '/p/demo-blog/manage', heading: 'Управление на „Моят блог“' },
  { path: '/p/demo-blog/blog', heading: 'Блогът на сайта „Моят блог“' },
  { path: '/p/demo-blog/blog/post-stadium', heading: 'Публикация в блога' },
  { path: '/p/missing/edit', heading: 'Проектът не е намерен' },
];

test.describe('axe scan of every route', () => {
  for (const route of publicRoutes) {
    test(route.path, async ({ page }) => {
      if (route.stopMotion) await page.emulateMedia({ reducedMotion: 'reduce' });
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

  test('report form of the accessibility statement showing an error', async ({ page }) => {
    await page.goto('/accessibility');
    await page.getByRole('button', { name: 'Изпрати' }).click();
    await expect(page.getByText('Напишете какво се случи.')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('editor dialogs: delete, move and the result of publishing', async ({ page }) => {
    await logIn(page);
    await page.goto('/p/demo-blog/edit?mode=blocks');
    const item = page.getByRole('treeitem', { name: 'Бутон: Прочетете последната статия' });
    await item.click();
    await page.keyboard.press('Delete');
    await expect(page.getByRole('alertdialog', { name: 'Да изтрия ли блока?' })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Премести в…' }).click();
    await expect(page.getByRole('dialog', { name: /^Премести/ })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Публикувай' }).click();
    const published = page.getByRole('dialog', { name: 'Сайтът е публикуван' });
    const readiness = page.getByRole('dialog', { name: 'Готов ли е сайтът?' });
    await expect(readiness.or(published)).toBeVisible();
    if (await readiness.isVisible()) {
      await expectNoAxeViolations(page);
      await readiness.getByRole('button', { name: 'Публикувай въпреки това' }).click();
    }
    await expect(published).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('a user testing session with its tasks and the SUS', async ({ page }) => {
    await logIn(page);
    await page.goto('/lab/session');
    await page.getByRole('button', { name: 'Започни сесията' }).click();
    await expect(
      page.getByRole('heading', { level: 3, name: /Въпросник за лесна употреба/ }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Пусни времето' }).first().click();
    await expectNoAxeViolations(page);
  });

  test('editor in English on a phone-sized screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await logIn(page);
    await page.getByRole('button', { name: 'Меню на страницата' }).click();
    await page.getByLabel('Език', { exact: true }).selectOption('en');
    await page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: 'Close' }).click();
    await page.getByRole('link', { name: 'Edit “Моят блог”' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});
