import { expect, test } from '@playwright/test';

import { logIn, openSection } from './helpers';

// What screen readers get: names, roles and states of the main parts of the editor. A real
// screen reader check is still needed (docs/a11y-manual-checks.md); these tests keep what can be
// checked automatically from breaking.

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
});

test('the top bar names the project, the history, the view and the save status', async ({
  page,
}) => {
  await expect(page.getByRole('banner')).toMatchAriaSnapshot(`
    - banner:
      - link "Към моите проекти"
      - heading "Моят блог" [level=1]
      - navigation "Проект"
      - paragraph: Всичко е записано.
      - button "Достъпност"
      - group "История на промените":
        - button "Отмени" [disabled]
        - button "Повтори" [disabled]
      - group "Изглед":
        - radio "Компютър" [checked]
        - radio "Таблет"
        - radio "Телефон"
      - button "Публикувай"
  `);
});

test('the layers tree reads as a tree of sentences with levels and states', async ({ page }) => {
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  await tree.getByRole('treeitem', { name: /^Заглавие, ниво 1/ }).click();
  await expect(tree).toMatchAriaSnapshot(`
    - tree "Слоеве на страницата":
      - 'treeitem "Секция: Начало" [expanded] [level=1]':
        - group:
          - 'treeitem "Заглавие, ниво 1: Блогът на Мария" [level=2] [selected]'
          - 'treeitem /^Текст: Здравейте!/ [level=2]'
          - 'treeitem "Снимка: Мария пред Античния театър в Пловдив" [level=2]'
          - 'treeitem "Бутон: Прочетете последната статия" [level=2]'
  `);
});

test('the settings of a block are grouped and every field is labelled', async ({ page }) => {
  await page.getByRole('treeitem', { name: /^Заглавие, ниво 1/ }).click();
  await openSection(page, 'Настройки');
  await expect(page.getByRole('complementary', { name: 'Настройки' })).toMatchAriaSnapshot(`
    - complementary "Настройки":
      - heading "Настройки" [level=2]
      - tablist "Настройки":
        - tab "Блок" [selected]
        - tab "Тема на сайта"
      - tabpanel "Блок":
        - paragraph: "Избран блок: Заглавие"
        - group "Съдържание":
          - heading "Съдържание" [level=3]
          - textbox "Текст": Блогът на Мария
          - spinbutton "Ниво": "1"
          - slider "Ниво, плъзгач": "1"
        - group "Стил":
          - heading "Стил" [level=3]
          - group "Цвят на текста":
            - radio "По подразбиране" [checked]
            - group "Цветове от темата"
            - radio "Свой цвят"
            - paragraph: /^Контраст с фона:\\s\\d+,\\d+:1 – четим/
  `);
});

test('the dialog for moving a block names its fields and keeps focus inside', async ({ page }) => {
  await page.getByRole('treeitem', { name: /^Заглавие, ниво 1/ }).click();
  await page.getByRole('button', { name: 'Премести в…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toMatchAriaSnapshot(`
    - 'dialog "Премести „Заглавие, ниво 1: Блогът на Мария“"':
      - 'heading "Премести „Заглавие, ниво 1: Блогът на Мария“" [level=2]'
      - combobox "Къде"
      - combobox "Позиция"
      - button "Отказ"
      - button "Премести"
  `);
  for (let press = 0; press < 6; press += 1) {
    await page.keyboard.press('Tab');
    await expect(dialog.locator(':focus')).toHaveCount(1);
  }
});
