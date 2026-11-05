import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test.use({ viewport: { width: 1440, height: 1000 } });

test('the time machine scrubs the page back, brings a step back, and undo returns now', async ({
  page,
}) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
  const preview = page.frameLocator('iframe.editor-preview__iframe');

  // One step: a ready section at the end of the page.
  await page.getByRole('tab', { name: 'Добави блок' }).click();
  await page
    .getByRole('list', { name: 'Готови секции' })
    .getByRole('button', { name: 'Отзиви' })
    .click();
  await expect(preview.getByRole('heading', { name: 'Какво казват клиентите' })).toBeAttached();

  await page.getByRole('button', { name: 'Машина на времето' }).click();
  const strip = page.getByRole('region', { name: 'Машина на времето' });
  const slider = strip.getByRole('slider', { name: 'Стъпка от историята' });
  await expect(slider).toHaveAttribute('aria-valuetext', /^Сега, стъпка 1 от 1/);
  await expectNoAxeViolations(page);

  // Back to the start: only shown.
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext', /^Стъпка 0 от 1/);
  await expect(preview.getByRole('heading', { name: 'Какво казват клиентите' })).toHaveCount(0);
  await page.keyboard.press('End');
  await expect(preview.getByRole('heading', { name: 'Какво казват клиентите' })).toBeAttached();

  // Brought back as one new step; undo returns the page as it was.
  await page.keyboard.press('Home');
  await strip.getByRole('button', { name: 'Върни тук' }).click();
  await expect(page.locator('#ssb-live-polite')).toHaveText(/^Страницата е върната към/);
  await expect(preview.getByRole('heading', { name: 'Какво казват клиентите' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Отмени' }).click();
  await expect(preview.getByRole('heading', { name: 'Какво казват клиентите' })).toBeAttached();

  await slider.focus();
  await page.keyboard.press('Escape');
  await expect(strip).toBeHidden();
});
