import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

/** An empty site, with the snail's chat open and asked for the site of a bakery. */
async function askForBakery(page: Page) {
  await logIn(page);
  await page.goto('/new');
  await page
    .getByRole('button', { name: /[Пп]разен/ })
    .first()
    .click();
  await page.waitForURL(/\/edit/);
  const launcher = page.getByRole('button', { name: 'Попитай асистента' });
  await launcher.focus();
  await page.keyboard.press('Enter');
  const input = page.getByRole('textbox', { name: 'Вашата молба' });
  await expect(input).toBeFocused();
  await page.keyboard.type('Направи сайт за пекарна „Слънце“.');
  await page.keyboard.press('Enter');
}

const card = (page: Page) => page.getByRole('region', { name: 'Сайт: Утро на калдъръма' });
const frame = (page: Page) => page.frameLocator('iframe.editor-preview__iframe');

test.describe('the snail makes a site', () => {
  test('sketches, builds and paints it, by keyboard only', async ({ page }) => {
    test.setTimeout(180_000);
    await askForBakery(page);

    // The sketch of the plan, then the building, without asking (the page was empty).
    await expect(page.locator('.site-blueprint')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.site-blueprint image')).toHaveCount(3);
    const skip = page.getByRole('button', { name: 'Покажи сайта веднага' });
    await expect(skip).toBeVisible({ timeout: 20_000 });
    await skip.focus();
    await page.keyboard.press('Enter');

    const bar = page.getByRole('region', { name: 'Охлювът строи' });
    await expect(bar).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.snail-at-work')).toBeAttached();
    await expectNoAxeViolations(page);
    await bar.getByRole('button', { name: 'Покажи всичко наведнъж' }).focus();
    await page.keyboard.press('Enter');
    await expect(bar).toBeHidden();

    // The land is behind the opening at once, and the words are there.
    await expect(frame(page).getByRole('heading', { level: 1 })).toHaveText(
      'Хлябът е топъл от 6:30',
    );
    await expect(frame(page).locator('.t-scene__layer')).toHaveCount(2);

    // Its pictures come one after another, and the drawn land makes room for the painted scene.
    const pictures = card(page).getByRole('list', { name: 'Рисунките на сайта' });
    await expect(pictures.getByRole('listitem')).toHaveCount(3);
    await expect(pictures.getByText('готова')).toHaveCount(3, { timeout: 90_000 });
    await expect(frame(page).locator('.t-scene__layer')).toHaveCount(0);
    await expect(frame(page).locator('.t-scene__character')).toHaveCount(1);
    await expectNoAxeViolations(page);

    // Another style, by keyboard, and back with one undo.
    const other = card(page).getByRole('button', { name: 'Ретро афиш' });
    await other.focus();
    await page.keyboard.press('Enter');
    await expect(other).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#ssb-live-polite')).toHaveText('Сайтът е в стила „Ретро афиш“.');

    // The building can be watched again.
    await card(page).getByRole('button', { name: 'Изгледай строежа отново' }).focus();
    await page.keyboard.press('Enter');
    await expect(bar).toBeVisible();
    await bar.getByRole('button', { name: 'Покажи всичко наведнъж' }).click();

    // And everything can be taken back.
    await card(page).getByRole('button', { name: 'Върни както беше' }).focus();
    await page.keyboard.press('Enter');
    await expect(card(page).getByText('Върнато както беше.')).toBeVisible();
    await expect(frame(page).locator('.t-scene')).toHaveCount(0);
  });

  test('does it without motion for people who asked for less', async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await askForBakery(page);
    await expect(page.locator('.site-blueprint[data-still="true"]')).toBeVisible({
      timeout: 20_000,
    });
    const bar = page.getByRole('region', { name: 'Охлювът строи' });
    await expect(bar).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.snail-at-work')).toHaveCount(0);
    await expectNoAxeViolations(page);
    await bar.getByRole('button', { name: 'Покажи всичко наведнъж' }).click();
    await expect(page.getByRole('button', { name: 'Спри разходката' })).toHaveCount(0);
    await expect(card(page).getByText('готова')).toHaveCount(3, { timeout: 60_000 });
    await expectNoAxeViolations(page);
  });
});
