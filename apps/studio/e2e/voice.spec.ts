import { expect, test } from '@playwright/test';

import { fakeSpeech, live, sayWithAltM } from './fakeSpeech';
import { expectNoAxeViolations, logIn, openSection } from './helpers';

test.beforeEach(async ({ page }) => {
  await fakeSpeech(page);
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
});

test('more than 20 commands work by voice, each with its answer in words', async ({ page }) => {
  test.setTimeout(120_000);
  const script: [string, RegExp][] = [
    ['първи блок', /^Избрано: Секция: Начало/],
    ['следващ блок', /^Избрано: Заглавие, ниво 1/],
    ['направи текста по-голям', /„Размер на текста“ .*: Голям\.$/],
    ['направи текста по-малък', /„Размер на текста“ .*: Нормален\.$/],
    ['направи го синьо', /„Цвят на текста“ .*: син\.$/],
    ['центрирай', /„Подравняване“ .*: В средата\.$/],
    ['удебели', /„Дебелина на буквите“ .*: Удебелени\.$/],
    ['отмени', /^Отменено: /],
    ['повтори', /^Повторено: /],
    ['добави снимка', /^Добавен: Снимка\./],
    ['премести нагоре', /^Преместено: Снимка/],
    ['премести надолу', /^Преместено: Снимка/],
    ['изтрий', /^Изтрито: Снимка.*отмени/],
    ['предишен блок', /^Избрано: /],
    ['последния блок', /^Избрано: Бутон: Пишете ми/],
    ['иди на заглавието', /^Избрано: Заглавие, ниво 1/],
    ['къде съм', /Позиция 1 от 4 в „Секция: Начало“\.$/],
    ['опиши страницата', /^Страницата „Блогът на Мария“ има 3 части/],
    ['опиши подробно', /Част 3 от 3: долна част „© 2026 Мария Петрова“/],
    ['покажи на телефон', /^Изглед: Телефон\.$/],
    ['покажи на компютър', /^Изглед: Компютър\.$/],
    ['запази', /^Всичко е записано\.$/],
    ['помощ', /^Можете да кажете например/],
    ['публикувай', /^Да публикувам ли сайта\?/],
    // The address: a made-up one, or the demo site's, which the dev server builds (127.0.0.1:4000).
    [
      'да',
      /^Сайтът е публикуван на адрес (https:\/\/demo-blog\.example|http:\/\/127\.0\.0\.1:4000\/demo-blog\/)\.$/,
    ],
  ];
  for (const [text, answer] of script) await sayWithAltM(page, text, answer);
  expect(script.length).toBeGreaterThanOrEqual(20);
});

test('the voice button works by keyboard: Space held talks, Enter listens once', async ({
  page,
}) => {
  const button = page.getByRole('button', { name: 'Гласова команда' });
  await button.focus();
  await page.keyboard.down('Space');
  await expect(page.getByRole('button', { name: 'Слушам – кажете команда' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.evaluate(() =>
    (window as unknown as { __hear(t: string): void }).__hear('първи блок'),
  );
  await page.keyboard.up('Space');
  await expect(live(page)).toHaveText(/^Избрано: Секция: Начало/);

  await page.getByRole('button', { name: 'Гласова команда' }).focus();
  await page.keyboard.press('Enter');
  await page.evaluate(() =>
    (window as unknown as { __hear(t: string): void }).__hear('опиши страницата'),
  );
  await expect(live(page)).toHaveText(/^Страницата/);
});

test('the Voice tab has no axe violations and runs typed commands', async ({ page }) => {
  await openSection(page, 'Настройки');
  await page.getByRole('tab', { name: 'Глас' }).click();
  await page.getByText('Какво можете да кажете', { exact: true }).click();
  await expect(page.getByRole('table', { name: 'Гласови команди и какво правят' })).toBeVisible();
  await expectNoAxeViolations(page);

  const typed = page.getByRole('textbox', { name: 'Напишете команда' });
  await typed.fill('последния блок');
  await page.keyboard.press('Enter');
  await expect(live(page)).toHaveText(/^Избрано: Бутон: Пишете ми/);
  await expect(page.getByText('Чух: „последния блок“')).toBeVisible();
});
