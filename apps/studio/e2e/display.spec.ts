import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

/** Each accessibility mode alone and all together; axe must pass in every one of them. */
const modes = {
  'high contrast': { highContrast: true },
  'large targets': { largeTargets: true },
  'easier-to-read font': { readableFont: true },
  'plain language': { plainLanguage: true },
  'all at once': {
    highContrast: true,
    largeTargets: true,
    readableFont: true,
    reducedMotion: true,
    plainLanguage: true,
  },
};

const pages = [
  { path: '/projects', heading: 'Моите проекти' },
  { path: '/p/demo-blog/edit?mode=blocks', heading: 'Моят блог' },
  { path: '/p/demo-blog/manage/team', heading: 'Управление на „Моят блог“' },
  { path: '/accessibility', heading: 'Декларация за достъпност' },
];

for (const [name, preferences] of Object.entries(modes)) {
  test(`axe passes with ${name}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(
      (value) => window.localStorage.setItem('ssb.display', value),
      JSON.stringify(preferences),
    );
    await logIn(page);
    for (const { path, heading } of pages) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expectNoAxeViolations(page);
    }
  });
}

test('the settings work by keyboard, apply at once and are remembered', async ({ page }) => {
  await logIn(page);
  // The settings are in the menu: the pad of notes in the corner.
  await page.getByRole('button', { name: 'Меню на страницата' }).focus();
  await page.keyboard.press('Enter');
  const open = page
    .getByRole('dialog', { name: 'Меню' })
    .getByRole('button', { name: 'Достъпност' });
  await open.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Настройки за достъпност' });
  await expect(dialog).toBeVisible();
  const large = dialog.getByRole('switch', { name: 'Големи бутони и текст' });
  await expect(large).toBeFocused();
  await expectNoAxeViolations(page);

  await page.keyboard.press('Space');
  await expect(page.locator('html')).toHaveAttribute('data-targets', 'large');
  // Tab stays inside the dialog: from the last button back to the first switch.
  await dialog.getByRole('button', { name: 'Готово' }).focus();
  await page.keyboard.press('Tab');
  await expect(large).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  // Remembered in this browser after a reload.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-targets', 'large');
  await page.getByRole('button', { name: 'Меню на страницата' }).click();
  const box = await page.getByRole('button', { name: 'Достъпност' }).boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(48);
});

test('the system wishes for less motion and more contrast are followed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
  // On the public pages the settings are in the menu (the pad of notes in the corner).
  await page.getByRole('button', { name: 'Меню на страницата' }).click();
  await page
    .getByRole('dialog', { name: 'Меню' })
    .getByRole('button', { name: 'Достъпност' })
    .click();
  const motion = page.getByRole('switch', { name: 'Без движение' });
  await expect(motion).toBeChecked();
  await expect(motion).toBeDisabled();
  await expectNoAxeViolations(page);
  // Escape closes the settings only: back in the menu they were opened from.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Настройки за достъпност' })).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Меню' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Достъпност' })).toBeFocused();
});

test('Windows high contrast (forced colours) keeps every state visible to axe', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await page.getByRole('treeitem', { name: /^Заглавие, ниво 1/ }).click();
  await expectNoAxeViolations(page);
});
