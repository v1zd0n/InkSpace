import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, logIn } from './helpers';

test.use({ viewport: { width: 1440, height: 1050 }, reducedMotion: 'reduce' });

test('inline text editing, persistent site versions and restoration with a backup', async ({
  page,
}) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  const frame = page.frameLocator('.editor-preview__iframe');
  const heading = frame.locator('[data-block-type="heading"]').first();
  await expect(heading).toBeVisible();
  const original = await heading.innerText();
  await page.getByRole('button', { name: 'Библиотека', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: 'Библиотека' });
  await dialog.getByRole('button', { name: 'Запазени версии', exact: true }).click();
  await dialog.getByLabel('Име', { exact: true }).fill('Before inline edit');
  await dialog.getByRole('button', { name: 'Запази версия на сайта', exact: true }).click();
  await expect(dialog.getByRole('button', { name: /Before inline edit/ })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.screenshot({ path: '../../.local/workspace-versions.png', fullPage: true });
  await dialog.getByRole('button', { name: 'Затвори', exact: true }).click();

  await heading.dblclick();
  await expect(heading).toHaveAttribute('contenteditable', 'plaintext-only');
  await heading.fill('Edited directly on the page');
  await heading.press('Enter');
  await expect(heading).toHaveText('Edited directly on the page');
  await page.getByRole('button', { name: 'Библиотека', exact: true }).click();
  await dialog.getByRole('button', { name: 'Запазени версии', exact: true }).click();
  await dialog.getByRole('button', { name: /Before inline edit/ }).click();
  await expect(dialog.frameLocator('iframe').getByRole('heading', { level: 1 })).toHaveText(
    original,
  );
  await dialog.getByRole('button', { name: 'Затвори', exact: true }).click();
  await page.reload();
  await expect(heading).toHaveText('Edited directly on the page');

  await heading.dblclick();
  await heading.fill('Cancelled change');
  await heading.press('Escape');
  await expect(heading).toHaveText('Edited directly on the page');
  await page.getByRole('button', { name: 'Библиотека', exact: true }).click();
  dialog = page.getByRole('dialog', { name: 'Библиотека' });
  await dialog.getByRole('button', { name: 'Запазени версии', exact: true }).click();
  await dialog.getByRole('button', { name: /Before inline edit/ }).click();
  await dialog.getByRole('button', { name: 'Възстанови целия сайт', exact: true }).click();
  await dialog.getByRole('button', { name: 'Приеми промяната', exact: true }).click();
  await expect(heading).toHaveText(original);
  await page.getByRole('button', { name: 'Библиотека', exact: true }).click();
  await dialog.getByRole('button', { name: 'Запазени версии', exact: true }).click();
  await expect(dialog.getByRole('button', { name: /Преди възстановяване/ })).toBeVisible();
});

test('personal sections can be saved, reused and undone; copying a project opens an independent site', async ({
  page,
}) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  const frame = page.frameLocator('.editor-preview__iframe');
  const section = frame.locator('[data-block-type="section"]').last();
  await section.click({ position: { x: 2, y: 2 } });
  const count = await frame.locator('[data-block-type="section"]').count();
  await page.getByRole('button', { name: 'Библиотека', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Библиотека' });
  await dialog.getByRole('button', { name: 'Мои секции', exact: true }).click();
  await dialog.getByLabel('Име', { exact: true }).fill('My reusable section');
  await dialog.getByRole('button', { name: 'Запази избраната секция', exact: true }).click();
  await dialog.getByRole('button', { name: 'My reusable section', exact: true }).click();
  await dialog.getByRole('button', { name: 'Добави в страницата', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(frame.locator('[data-block-type="section"]')).toHaveCount(count + 1);
  await page.keyboard.press('Control+z');
  await expect(frame.locator('[data-block-type="section"]')).toHaveCount(count);
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Дублирай проекта: Моят блог', exact: true }).click();
  const copy = page.getByRole('dialog', { name: 'Дублирай проекта' });
  await copy.getByLabel('Име на копието').fill('Independent copy');
  await copy.getByRole('button', { name: 'Дублирай', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Independent copy' })).toBeVisible();
  await expect(page).not.toHaveURL(/demo-blog/);
});

test('the media library keeps image descriptions and folders after reload and fits a phone', async ({
  page,
}) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await page.getByRole('button', { name: 'Библиотека', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Библиотека' });
  await dialog.getByLabel('Качи изображение', { exact: true }).setInputFiles({
    name: 'transparent.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',
      'base64',
    ),
  });
  await expect(dialog.getByLabel('Име', { exact: true })).toHaveValue('transparent.png');
  await dialog.getByLabel('Име', { exact: true }).fill('My transparent artwork');
  await dialog.getByLabel('Описание на изображението', { exact: true }).fill('A red illustration');
  await dialog.getByLabel('Папка', { exact: true }).fill('Illustrations');
  await dialog.getByRole('button', { name: 'Запази', exact: true }).click();
  await expect(
    dialog.getByRole('button', { name: 'My transparent artwork', exact: true }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Затвори', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Библиотека', exact: true }).click();
  await dialog.getByLabel('Търсене').fill('Illustrations');
  await dialog.getByRole('button', { name: 'My transparent artwork', exact: true }).click();
  await expect(dialog.getByLabel('Описание на изображението', { exact: true })).toHaveValue(
    'A red illustration',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoAxeViolations(page);
  await page.screenshot({ path: '../../.local/workspace-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await dialog.getByRole('button', { name: 'Добави в страницата', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.frameLocator('.editor-preview__iframe').getByAltText('A red illustration'),
  ).toHaveAttribute('src', /\/media\//);
});
