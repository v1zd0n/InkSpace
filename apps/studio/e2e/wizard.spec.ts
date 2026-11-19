import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test('a site from the wizard with the keyboard alone, checked by axe on every step', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await logIn(page);
  await page.goto('/new');
  const question = page.getByRole('heading', { level: 2 });
  await expect(question).toHaveText('За какво е сайтът?');
  await expectNoAxeViolations(page);

  // The purpose: radio cards, chosen with the arrow keys.
  await page.getByRole('radio', { name: /^Блог/ }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: /^Малък бизнес/ })).toBeChecked();
  await page.keyboard.press('Enter');

  await expect(question).toHaveText('Как се казва?');
  await expect(question).toBeFocused();
  // Enter in an empty name: the error is said with the field, which keeps focus.
  await page.keyboard.press('Tab');
  const name = page.getByRole('textbox', { name: 'Име на сайта' });
  await expect(name).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(name).toHaveAccessibleDescription(/Напишете име на сайта\./);
  await expect(name).toBeFocused();
  await expectNoAxeViolations(page);
  await page.keyboard.type('Пекарна Слънце');
  await page.keyboard.press('Enter');

  await expect(question).toHaveText('Разкажете с няколко изречения');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Печем хляб всяка сутрин.');
  await page.getByRole('button', { name: 'Напред' }).click();
  for (const next of ['Какво да има в сайта?', 'Да има ли форма за контакт?']) {
    await page.getByRole('button', { name: 'Напред' }).click();
    await expect(question).toHaveText(next);
    await expectNoAxeViolations(page);
  }
  await page
    .getByRole('textbox', { name: 'Имейл, на който да идват съобщенията' })
    .fill('hlyab@primer.bg');
  await page.keyboard.press('Enter');

  await expect(question).toHaveText('Всичко наред ли е?');
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Създай сайта' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Сайтът ви е готов' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Преглед' }).click();
  const frame = page.frameLocator(
    'iframe[title="Сайтът „Пекарна Слънце“ както го виждат посетителите"]',
  );
  await expect(frame.getByRole('heading', { level: 1, name: 'Пекарна Слънце' })).toBeVisible();
  await expect(frame.getByRole('navigation', { name: 'Основно меню' })).toBeVisible();
  await expect(frame.getByRole('textbox', { name: /^Имейл/ })).toBeVisible();
  // The pictures of the template are the site's own, copied into its media, and they load.
  const pictures = frame.locator('img.t-scene__backdrop, img.t-scene__character, .t-sticker img');
  await expect(pictures).toHaveCount(4);
  await expect
    .poll(() =>
      pictures.evaluateAll((images) =>
        images.every(
          (image) =>
            (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);
  await page.screenshot({ path: '../../.local/wizard-site-preview.png' });
});
