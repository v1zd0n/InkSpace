import { fileURLToPath } from 'node:url';

import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

/**
 * A photo of a drawing on paper (A22). The photo is a drawing photographed by the program
 * (services/vision/vision/synthetic.py); the mock API answers with its sample drawing, since the
 * vision service itself is tested in Python and its image in CI.
 */
const photo = fileURLToPath(new URL('./fixtures/paper-sketch.jpg', import.meta.url));

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Снимка на рисунка от хартия' });

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/sketch');
  await expect(page.getByRole('heading', { level: 1, name: /^Скица на/ })).toBeVisible();
});

test('a photo of a paper sketch comes onto the sheet by keyboard, without axe violations', async ({
  page,
}) => {
  // The test takes the system's file chooser from here on, before any key can open it (a key
  // is quicker than Playwright starts to take it).
  const chooser = page.waitForEvent('filechooser');
  const open = page.getByRole('button', { name: 'Снимка на рисунка' });
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Избери снимка' })).toBeFocused();
  await expectNoAxeViolations(page);

  // The focused button opens the system's file chooser.
  await page.keyboard.press('Enter');
  await (await chooser).setFiles(photo);
  await expect(dialog(page).getByRole('heading', { name: 'Какво намерих' })).toBeFocused();
  await expect(dialog(page)).toContainText(/Намерих листа и \d+ знака на него\./);
  await expect(dialog(page).getByRole('img', { name: 'Снимката, която избрахте' })).toBeVisible();
  await expectNoAxeViolations(page);

  await dialog(page).getByRole('button', { name: 'Сложи на листа' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(open).toBeFocused();
  await expect(page.getByText(/^На листа: \d+ линии/)).toBeVisible();

  // From here on it is a drawing like any other: blocks on the site where it lies.
  await page.getByRole('button', { name: 'Превърни в блокове' }).click();
  await expect(page.locator('#ssb-live-polite')).toHaveText(/добавен.* от скицата/);
  await expect(page.locator('.sketch-summary')).toHaveText('Листът е празен.');
});

test.describe('at 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('the photo dialog fits without sideways scrolling', async ({ page }) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Снимка на рисунка' }).click();
    await dialog(page).getByRole('button', { name: 'Избери снимка' }).click();
    await (await chooser).setFiles(photo);
    await expect(dialog(page).getByRole('heading', { name: 'Какво намерих' })).toBeVisible();
    const fits = await dialog(page).evaluate(
      (element) =>
        element.scrollWidth <= element.clientWidth &&
        element.getBoundingClientRect().right <= document.documentElement.clientWidth,
    );
    expect(fits).toBe(true);
  });
});
