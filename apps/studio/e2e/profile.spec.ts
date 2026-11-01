import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test('my profile: a picture, a few words, and how others see it', async ({ page }) => {
  await logIn(page);
  await page.goto('/profile');
  await expect(page.getByRole('heading', { level: 1, name: 'Моят профил' })).toBeVisible();
  await expectNoAxeViolations(page);

  // A picture chosen from the computer (a red one, 3 × 2 pixels) becomes a small square.
  const picturePng = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 3;
    canvas.height = 2;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = 'red';
      context.fillRect(0, 0, 3, 2);
    }
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  });
  await page.getByLabel('Изберете снимка').setInputFiles({
    name: 'me.png',
    mimeType: 'image/png',
    buffer: Buffer.from(picturePng, 'base64'),
  });
  await page.getByRole('button', { name: 'Запази снимката' }).click();
  await expect(page.locator('#ssb-live-polite')).toHaveText('Снимката е запазена.');
  const picture = page.getByRole('img', { name: 'Вашата снимка' });
  await expect(picture).toBeVisible();
  await expect
    .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(256);

  const details = page.getByRole('region', { name: 'За вас' });
  const bio = details.getByLabel('Няколко думи за вас');
  await bio.fill('Рисувам сайтове с приятели.');
  await details.getByRole('button', { name: 'Запази' }).click();
  await expect(page.locator('#ssb-live-polite')).toHaveText('Профилът е запазен.');

  await page.getByRole('link', { name: 'Вижте как го виждат другите' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Демо потребител' })).toBeVisible();
  await expect(page.getByText('Рисувам сайтове с приятели.')).toBeVisible();
  await expectNoAxeViolations(page);

  // The picture goes away again, and the first letters of the name stand in for it.
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Махни снимката' }).click();
  await expect(page.locator('#ssb-live-polite')).toHaveText('Снимката е махната.');
  await expect(page.getByRole('img', { name: /първите букви на името ви/ })).toBeVisible();
});
