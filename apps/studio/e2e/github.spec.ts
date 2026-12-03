import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test.describe('the GitHub repository of a site', () => {
  test('is made with one button after signing in with GitHub, and changes go there', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // The stand-in GitHub signs in at once and comes back.
    await page.goto('/login');
    await page.getByRole('button', { name: 'Продължи с GitHub' }).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/projects/);
    await page.goto('/new');
    await page
      .getByRole('button', { name: /[Пп]разен/ })
      .first()
      .click();
    await page.waitForURL(/\/edit/);

    await page.getByRole('button', { name: 'Създай GitHub репо' }).focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'GitHub репо' });
    await expect(dialog.getByRole('combobox', { name: 'Лиценз' })).toHaveValue('mit');
    await expectNoAxeViolations(page);
    const name = dialog.getByRole('textbox', { name: 'Име на репото' });
    await name.fill(`sait-${Date.now()}`);
    await page.keyboard.press('Enter');
    await expect(dialog.getByRole('link', { name: /Репото в GitHub/ })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: /^Сами/ })).toBeChecked();
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');
    const button = page.getByRole('button', { name: /^GitHub/ });
    await expect(button).toBeFocused();
    await expect(button).toHaveAccessibleName('GitHub: пратено');
  });

  test('connects GitHub to an account that signs in with a password', async ({ page }) => {
    test.setTimeout(120_000);
    await logIn(page);
    await page.goto('/p/demo-blog/edit');
    await page.getByRole('button', { name: 'Създай GitHub репо' }).click();
    const dialog = page.getByRole('dialog', { name: 'GitHub репо' });
    await dialog.getByRole('button', { name: 'Свържи GitHub' }).click();
    // Back in the editor, with the dialog open and the permission there.
    await expect(dialog.getByRole('button', { name: 'Създай GitHub репо' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page).toHaveURL(/\/p\/demo-blog\/edit/);
    await page.keyboard.press('Escape');
    await expect(page).not.toHaveURL(/github=/);
  });
});
