import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

/**
 * Speech recognition needs a microphone and (in Chrome) Google's servers, so the tests put a
 * stand-in in its place: `window.__hear(text)` makes the latest recognizer hear a phrase. The
 * rest – parsing, the commands, the announcements – is the real studio.
 */
async function fakeSpeech(page: Page) {
  await page.addInitScript(() => {
    type Handler = ((event: unknown) => void) | null;
    class FakeRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: Handler = null;
      onerror: Handler = null;
      onend: (() => void) | null = null;
      listening = false;
      start() {
        this.listening = true;
        (window as unknown as { __recognizer: FakeRecognition }).__recognizer = this;
      }
      stop() {
        if (!this.listening) return;
        this.listening = false;
        this.onend?.();
      }
      abort() {
        this.listening = false;
      }
    }
    Object.assign(window, {
      // Chromium has both names; the studio takes the unprefixed one first.
      SpeechRecognition: FakeRecognition,
      webkitSpeechRecognition: FakeRecognition,
      __hear: (text: string) => {
        const recognizer = (window as unknown as { __recognizer?: FakeRecognition }).__recognizer;
        if (!recognizer?.listening) throw new Error('Nobody is listening');
        const result = Object.assign([{ transcript: text }], { isFinal: true });
        recognizer.onresult?.({ resultIndex: 0, results: [result] });
        if (!recognizer.continuous) recognizer.stop();
      },
    });
  });
}

const live = (page: Page) => page.locator('#ssb-live-polite');

/** Holds Alt+M, says `text`, lets go, and waits for the answer. */
async function sayWithAltM(page: Page, text: string, answer: RegExp) {
  await page.keyboard.down('Alt');
  await page.keyboard.down('KeyM');
  await page.evaluate(
    (words) => (window as unknown as { __hear(t: string): void }).__hear(words),
    text,
  );
  await page.keyboard.up('KeyM');
  await page.keyboard.up('Alt');
  await expect(live(page)).toHaveText(answer);
}

test.beforeEach(async ({ page }) => {
  await fakeSpeech(page);
  await logIn(page);
  await page.goto('/p/demo-blog/edit');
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
    ['да', /^Сайтът е публикуван на адрес https:\/\/demo-blog\.example\.$/],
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
