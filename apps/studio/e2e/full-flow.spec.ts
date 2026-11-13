import { expect, type Locator, type Page, test } from '@playwright/test';

import { demoAccount, expectNoAxeViolations, openSection } from './helpers';

/**
 * Presses Tab (or Shift+Tab) until `target` has focus, as a keyboard user would, and fails when
 * it cannot be reached in `limit` presses. Proves the control is in the Tab order, not only that
 * it exists.
 */
async function tabTo(page: Page, target: Locator, { back = false, limit = 80 } = {}) {
  for (let presses = 0; presses < limit; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  await expect(target, `reachable with ${back ? 'Shift+Tab' : 'Tab'}`).toBeFocused();
}

test('the whole way from the wizard to reading form messages, by keyboard only', async ({
  page,
}) => {
  test.setTimeout(180_000);

  // Log in.
  await page.goto('/login');
  await tabTo(page, page.getByLabel('Имейл'));
  await page.keyboard.type(demoAccount.email);
  await page.keyboard.press('Tab');
  await page.keyboard.type(demoAccount.password);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Моите проекти' })).toBeFocused();

  // A new site with the wizard.
  await tabTo(page, page.getByRole('link', { name: 'Нов сайт' }).first());
  await page.keyboard.press('Enter');
  // Each new question takes focus, so a screen reader reads it first.
  const ask = (text: string) =>
    expect(page.getByRole('heading', { level: 2, name: text })).toBeFocused();
  // The first question comes with the page, whose heading takes focus.
  await expect(page.getByRole('heading', { level: 2, name: 'За какво е сайтът?' })).toBeVisible();
  await tabTo(page, page.getByRole('radio', { name: /^Блог/ }));
  await page.keyboard.press('Enter');
  await ask('Как се казва?');
  await tabTo(page, page.getByRole('textbox', { name: 'Име на сайта' }));
  await page.keyboard.type('Блогът на Ани');
  await page.keyboard.press('Enter');
  await ask('Разкажете с няколко изречения');
  await tabTo(page, page.getByRole('textbox').first());
  await page.keyboard.type('Пиша за книги и разходки.');
  for (const next of [
    'Искате ли снимка най-горе?',
    'Кои цветове ви харесват?',
    'Какво да има в сайта?',
    'Да има ли форма за контакт?',
  ]) {
    await tabTo(page, page.getByRole('button', { name: 'Напред' }));
    await page.keyboard.press('Enter');
    await ask(next);
  }
  await tabTo(page, page.getByRole('textbox', { name: 'Имейл, на който да идват съобщенията' }));
  await page.keyboard.type('ani@primer.bg');
  await page.keyboard.press('Enter');
  await ask('Всичко наред ли е?');
  await tabTo(page, page.getByRole('button', { name: 'Създай сайта' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Сайтът ви е готов' })).toBeVisible();

  // Edit: choose the main heading in the layers tree and change its text.
  await tabTo(page, page.getByRole('link', { name: 'Редактирай' }));
  await page.keyboard.press('Enter');
  // The editor starts painting; the blocks are a button beside it.
  await expect(
    page.getByRole('heading', { level: 1, name: 'Рисунка за „Блогът на Ани“' }),
  ).toBeFocused();
  await openSection(page, 'Блокове');
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  await tabTo(page, tree.locator('[role="treeitem"][tabindex="0"]'));
  const heading = tree.getByRole('treeitem', { name: /^Заглавие, ниво 1/ });
  for (
    let step = 0;
    step < 10 && !(await heading.evaluate((el) => el === document.activeElement));
    step += 1
  ) {
    await page.keyboard.press('ArrowDown');
  }
  await expect(heading).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(heading).toHaveAttribute('aria-selected', 'true');
  const text = (await openSection(page, 'Настройки')).getByRole('textbox', { name: 'Текст' });
  await tabTo(page, text);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Книги и разходки');
  await expect(text).toHaveValue('Книги и разходки');
  await expect(
    page
      .frameLocator('iframe[title^="Преглед на страницата"]')
      .getByRole('heading', { level: 1, name: 'Книги и разходки' }),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  // Publish: the changes are saved first, then the address is in a dialog.
  await tabTo(page, page.getByRole('button', { name: 'Публикувай' }), { back: true });
  await page.keyboard.press('Enter');
  const published = page.getByRole('dialog', { name: 'Сайтът е публикуван' });
  // First the check: what it finds is listed, and publishing anyway is one step back from
  // "Ще оправя първо", where focus starts.
  const readiness = page.getByRole('dialog', { name: 'Готов ли е сайтът?' });
  await expect(readiness.or(published)).toBeVisible();
  if (await readiness.isVisible()) {
    await expect(readiness.getByRole('button', { name: 'Ще оправя първо' })).toBeFocused();
    await expectNoAxeViolations(page);
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
  }
  await expect(published).toBeVisible();
  // The address: a made-up one, or the demo site's when `pnpm dev` builds it (127.0.0.1:4000).
  await expect(published.getByRole('link', { name: /^https?:\/\// })).toBeFocused();
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(published).toBeHidden();
  await expect(page.getByRole('button', { name: 'Публикувай' })).toBeFocused();

  // Read the messages people sent through the contact form.
  await tabTo(
    page,
    page.getByRole('navigation', { name: 'Проект' }).getByRole('link', { name: 'Управление' }),
    {
      back: true,
    },
  );
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Управление на „Блогът на Ани“' }),
  ).toBeFocused();
  await tabTo(
    page,
    page
      .getByRole('navigation', { name: 'Части на управлението' })
      .getByRole('link', { name: 'Форми' }),
  );
  await page.keyboard.press('Enter');
  const messages = page.getByRole('table', { name: /^Съобщения от формата/ });
  await expect(messages).toBeVisible();
  await expect(messages.getByRole('row')).toHaveCount(4);
  await expect(messages.getByRole('rowheader').first()).toBeVisible();
  await expectNoAxeViolations(page);
});
