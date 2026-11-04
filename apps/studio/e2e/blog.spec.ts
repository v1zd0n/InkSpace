import { fileURLToPath } from 'node:url';

import { expect, type Page, test } from '@playwright/test';

import { fakeSpeech, hear, live, sayWithAltM } from './fakeSpeech';
import { expectNoAxeViolations, logIn } from './helpers';

/**
 * The blog (A25): a post written, illustrated and published by keyboard alone and by voice
 * alone, with axe on the list, the editor and every dialog, and no sideways scrolling on phones.
 */
const picture = fileURLToPath(new URL('./fixtures/paper-sketch.jpg', import.meta.url));

const body = (page: Page) => page.getByRole('textbox', { name: 'Текст на публикацията' });
const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Форматиране' });

/** Opens the blog of the demo site and starts a new post from it, by keyboard. */
async function newPost(page: Page) {
  await page.goto('/p/demo-blog/blog');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Блогът на сайта „Моят блог“' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Нова публикация' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Публикация в блога' })).toBeVisible();
  await expect(body(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await logIn(page);
});

test('the list of posts has no axe violations and filters by state', async ({ page }) => {
  await page.goto('/p/demo-blog/blog');
  const table = page.getByRole('table', {
    name: 'Публикации в блога с тяхното състояние, категории и последна промяна',
  });
  await expect(table.getByRole('row')).toHaveCount(4);
  await expectNoAxeViolations(page);

  await page.getByRole('radio', { name: 'Чернови (1)' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Насрочени (1)' })).toBeChecked();
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(live(page)).toHaveText('Показана е 1 публикация.');
});

test('a post is written, illustrated and published by keyboard alone', async ({ page }) => {
  test.setTimeout(60_000);
  await newPost(page);
  await expectNoAxeViolations(page);

  // The title: what the post is about.
  const title = page.getByRole('textbox', { name: 'Заглавие на публикацията' });
  await title.focus();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Римският стадион нощем');

  // Tab goes to the toolbar (one stop), then to the text.
  await page.keyboard.press('Tab');
  await expect(toolbar(page).getByRole('button', { name: 'Заглавие', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(body(page)).toBeFocused();
  await page.keyboard.type('Вечер стадионът свети. ');
  await page.keyboard.press('Control+B');
  await page.keyboard.type('Влезте');
  await page.keyboard.press('Control+B');
  await page.keyboard.type(' откъм главната улица.');
  await expect(body(page).locator('strong')).toHaveText('Влезте');

  // A picture, from the toolbar: Shift+Tab back to it, the arrow keys to "Снимка". The test
  // takes the system's file chooser from here on, before any key can open it (a key is quicker
  // than Playwright starts to take it).
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Shift+Tab');
  await expect(toolbar(page).getByRole('button', { name: 'Заглавие', exact: true })).toBeFocused();
  const pictureButton = toolbar(page).getByRole('button', { name: 'Снимка', exact: true });
  while (!(await pictureButton.evaluate((button) => button === document.activeElement))) {
    await page.keyboard.press('ArrowRight');
  }
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Снимка в публикацията' });
  await expect(dialog.getByRole('button', { name: 'Избери снимка' })).toBeFocused();
  await page.keyboard.press('Enter');
  await (await chooser).setFiles(picture);
  const suggest = dialog.getByRole('button', { name: 'Предложи описание' });
  await expect(suggest).toBeEnabled();
  await expectNoAxeViolations(page);

  await suggest.focus();
  await page.keyboard.press('Enter');
  const alt = dialog.getByRole('textbox', { name: /^Описание на снимката/ });
  await expect(alt).toHaveValue('Снимка към „Римският стадион нощем“');
  await alt.focus();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Осветените седалки на стадиона под главната улица');
  await dialog.getByRole('button', { name: 'Сложи снимката' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(body(page)).toBeFocused();
  await expect(body(page).getByRole('img', { name: /^Осветените седалки/ })).toBeVisible();

  // A link with Ctrl+K on the selected words: the first line of the text. ProseMirror puts its
  // own selection back 20 ms after the text gets the focus, so keys that quick go again until
  // theirs stays (a person is never that quick).
  await expect(async () => {
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Shift+End');
    await page.waitForTimeout(40);
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(
      'Вечер стадионът свети. Влезте откъм главната улица.',
    );
  }).toPass();
  await page.keyboard.press('Control+K');
  const link = page.getByRole('dialog', { name: 'Нова връзка' });
  await expect(link.getByRole('textbox', { name: 'Адрес' })).toBeFocused();
  await expectNoAxeViolations(page);
  await page.keyboard.type('plovdiv.bg');
  await page.keyboard.press('Enter');
  await expect(link).toBeHidden();
  await expect(body(page).getByRole('link')).toHaveAttribute('href', 'https://plovdiv.bg');

  // The preview, then publishing.
  const preview = page.getByRole('button', { name: 'Преглед', exact: true });
  await preview.focus();
  await page.keyboard.press('Enter');
  const previewDialog = page.getByRole('dialog', { name: 'Преглед на публикацията' });
  await expect(previewDialog.getByRole('button', { name: 'Затвори прегледа' })).toBeFocused();
  await expect(
    previewDialog
      .frameLocator('iframe')
      .getByRole('heading', { level: 1, name: 'Римският стадион нощем' }),
  ).toBeVisible();
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(previewDialog).toBeHidden();
  await expect(preview).toBeFocused();

  await page.getByRole('button', { name: 'Публикувай сега' }).focus();
  await page.keyboard.press('Enter');
  await expect(live(page)).toHaveText('Публикувано: „Римският стадион нощем“.');
  await expect(page.getByText(/^Публикувана на /)).toBeVisible();
  await expectNoAxeViolations(page);

  // The list shows it published.
  await page.getByRole('link', { name: 'Всички публикации' }).click();
  const row = page.getByRole('row', { name: /Римският стадион нощем/ });
  await expect(row).toContainText(/Публикувана на /);
});

test('a post is scheduled by keyboard, with axe on the date field', async ({ page }) => {
  await page.goto('/p/demo-blog/blog/post-treasures');
  await expect(body(page)).toBeVisible();
  const schedule = page.getByRole('button', { name: 'Насрочи…' });
  await schedule.focus();
  await page.keyboard.press('Enter');
  await expect(schedule).toHaveAttribute('aria-expanded', 'true');
  await page.getByLabel('Дата и час на публикуване').fill('2030-01-01T10:00');
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Насрочи', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(live(page)).toHaveText(/^Готово\. Насрочена за 1 януари 2030 г\.\sв\s10:00\.$/);
  await expect(schedule).toBeFocused();
});

test('a post is written, illustrated and published by voice', async ({ page }) => {
  test.setTimeout(60_000);
  await fakeSpeech(page);
  await newPost(page);
  await body(page).click();

  // Dictation, with the punctuation said aloud.
  await sayWithAltM(page, 'диктувай', /^Диктовката започна/);
  await hear(page, 'вечер стадионът свети запетая влезте откъм главната улица точка');
  await expect(body(page)).toContainText('Вечер стадионът свети, влезте откъм главната улица.');
  await hear(page, 'спри диктовката');
  await expect(live(page)).toHaveText('Диктовката спря.');

  // A picture: the voice opens the window, suggests a description and puts the picture in. The
  // file itself is chosen in the system's window (with the system's own voice control).
  const chooser = page.waitForEvent('filechooser');
  await sayWithAltM(page, 'добави снимка', /^Отворих прозореца за снимка/);
  const dialog = page.getByRole('dialog', { name: 'Снимка в публикацията' });
  await dialog.getByRole('button', { name: 'Избери снимка' }).click();
  await (await chooser).setFiles(picture);
  await expect(dialog.getByRole('button', { name: 'Предложи описание' })).toBeEnabled();
  await sayWithAltM(page, 'предложи описание', /^Предложено описание: Снимка към/);
  await sayWithAltM(page, 'сложи снимката', /^Снимката е сложена с описание/);
  await expect(dialog).toBeHidden();

  // Publishing asks first.
  await sayWithAltM(page, 'публикувай', /^Да публикувам ли „Нова публикация“\?/);
  await sayWithAltM(page, 'да', /^Публикувано: „Нова публикация“\.$/);
  await expect(page.getByText(/^Публикувана на /)).toBeVisible();
});

test.describe('at 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('the list and the editor fit without sideways scrolling', async ({ page }) => {
    const fits = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      );
    await page.goto('/p/demo-blog/blog');
    await expect(page.getByRole('table')).toBeVisible();
    expect(await fits()).toBe(true);

    await page.goto('/p/demo-blog/blog/post-stadium');
    await expect(body(page)).toBeVisible();
    expect(await fits()).toBe(true);
    await expectNoAxeViolations(page);
  });
});
