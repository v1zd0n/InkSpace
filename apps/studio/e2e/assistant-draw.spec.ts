import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test.describe('the assistant draws', () => {
  test.beforeEach(async ({ page }) => {
    await logIn(page);
    await page.goto('/p/demo-blog/edit?mode=blocks');
    await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
  });

  test('draws what is asked on the painting, which then moves by keyboard and words', async ({
    page,
  }) => {
    const launcher = page.getByRole('button', { name: 'Попитай асистента' });
    await launcher.click();
    const input = page.getByRole('textbox', { name: 'Вашата молба' });
    // Microphone controls take their own row; the typed request keeps the chat's width.
    const formBox = await page.locator('.assistant__form').boundingBox();
    const inputBox = await input.boundingBox();
    expect(inputBox!.width).toBeGreaterThan(formBox!.width * 0.7);
    await input.fill('Нарисувай ракета горе вдясно');
    await page.keyboard.press('Enter');

    // The paint mode opens and the rocket is drawn stroke by stroke over the site.
    await expect(
      page.getByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' }),
    ).toBeVisible();
    const log = page.getByRole('log', { name: 'Разговор с асистента' });
    await expect(log.getByRole('region', { name: 'Нарисувах: Ракета' })).toBeVisible();
    await expect(page.locator('#ssb-live-polite')).toHaveText(
      /^Готово: „Ракета“ е нарисувана горе вдясно/,
      { timeout: 15_000 },
    );
    await expectNoAxeViolations(page);

    // Words move it.
    await input.fill('премести ракетата наляво');
    await page.keyboard.press('Enter');
    await expect(page.locator('#ssb-live-polite')).toHaveText(/^„Ракета“ вече е /);

    // The list of drawn things has it; + makes it bigger and undo takes that back.
    await page.keyboard.press('Escape');
    await expect(launcher).toBeFocused();
    const item = page.getByRole('button', { name: /^Ракета – / });
    await expect(item).toHaveAttribute('aria-pressed', 'true');
    const before = await item.textContent();
    await item.focus();
    await page.keyboard.press('+');
    await page.keyboard.press('+');
    await page.keyboard.press('+');
    await expect(page.locator('#ssb-live-polite')).toHaveText(
      /^„Ракета“ вече заема \d+ % от ширината\.$/,
    );
    await expect(item).not.toHaveText(before ?? '');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await expect(item).toHaveText(before ?? '');
    await expectNoAxeViolations(page);
  });
});
