import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn, openSection } from './helpers';

test.use({ viewport: { width: 1440, height: 1000 } });

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
});

test('the preview shows the page through a visitor’s eyes', async ({ page }) => {
  // In the settings beside the site.
  await openSection(page, 'Настройки');
  await page.getByRole('tab', { name: 'Посетител' }).click();
  const visitor = page.getByLabel('Как го вижда посетител');
  const preview = page.frameLocator('iframe.editor-preview__iframe');

  await visitor.selectOption('deuteranopia');
  await expect(preview.locator('html')).toHaveCSS('filter', /url/);

  // The Tab order: numbered stops joined by a line, and how many there are.
  await visitor.selectOption('keyboard');
  await expect(page.getByText(/^\d+ места за Tab\.$/)).toBeVisible();
  await expect(preview.locator('.ssb-sim').first()).toBeAttached();
  await expect(preview.locator('html')).toHaveCSS('filter', 'none');
  await expectNoAxeViolations(page);

  // A screen reader: the transcript, and the place outlined in the preview.
  await visitor.selectOption('reader');
  const transcript = page.getByRole('list', { name: 'Какво чува посетителят' });
  await expect(transcript.getByRole('button').first()).toHaveAttribute('aria-current', 'true');
  await page.getByRole('button', { name: 'Напред' }).click();
  await expect(transcript.getByRole('button').nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(preview.locator('#ssb-overlay-hovered')).toContainText('Посетителят е тук');
  await expectNoAxeViolations(page);

  await visitor.selectOption('none');
  await expect(preview.locator('.ssb-sim')).toHaveCount(0);
});
