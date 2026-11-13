import { expect, type Page, test } from '@playwright/test';

import { logIn } from './helpers';

/**
 * WCAG 1.4.10 Reflow: at 320 CSS px wide (a phone, or a laptop zoomed to 400 %) nothing may need
 * scrolling sideways. The editor's preview and the drawing sheet are two-dimensional content and
 * may scroll inside their own frames, but the page around them may not.
 */
const routes = [
  '/projects',
  '/new',
  '/p/demo-blog/edit',
  '/p/demo-blog/sketch',
  '/p/demo-blog/preview',
  '/p/demo-blog/manage',
  '/p/demo-blog/manage/forms',
  '/p/demo-blog/manage/publishing',
  '/p/demo-blog/manage/seo',
  '/p/demo-blog/manage/domain',
  '/p/demo-blog/manage/visitors',
  '/p/demo-blog/manage/team',
  '/p/demo-blog/manage/modules',
  '/p/demo-blog/manage/advanced',
  '/accessibility',
  '/lab/collect',
  '/lab/label',
  '/lab/session',
];

const publicRoutes = [
  '/',
  '/login',
  '/register',
  '/accessibility',
  '/help',
  '/help/publish',
  '/no-such-page',
];

/** Elements that stick out to the right of the page, for a readable failure message. */
async function overflow(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.right > width + 1 && !element.closest('[data-scrolls]');
      })
      .slice(0, 5)
      .map((element) => `${element.tagName.toLowerCase()}.${element.className}`);
  });
}

async function expectNoSideScroll(page: Page, route: string) {
  await page.goto(route);
  await expect(page.locator('h1').first()).toBeVisible();
  await expect
    .poll(
      () =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      { message: `${route} scrolls sideways: ${(await overflow(page)).join(', ')}` },
    )
    .toBe(true);
}

test.describe('reflow at 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('public pages fit without sideways scrolling', async ({ page }) => {
    test.setTimeout(90_000);
    for (const route of publicRoutes) await expectNoSideScroll(page, route);
  });

  test('pages after logging in fit without sideways scrolling', async ({ page }) => {
    test.setTimeout(120_000);
    await logIn(page);
    for (const route of routes) await expectNoSideScroll(page, route);
  });

  test('they still fit with large text and the easier-to-read font', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() =>
      window.localStorage.setItem(
        'ssb.display',
        JSON.stringify({ largeTargets: true, readableFont: true, plainLanguage: true }),
      ),
    );
    await logIn(page);
    for (const route of ['/projects', '/new', '/p/demo-blog/edit', '/p/demo-blog/manage/team']) {
      await expectNoSideScroll(page, route);
    }
  });
});
