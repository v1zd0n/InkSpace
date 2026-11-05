import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

/**
 * "Опиши страницата" (A24). The system's voice differs between machines (and CI has none), so a
 * stand-in takes its place: what it is asked to say goes to `window.__said`, and
 * `window.__endSpeech()` ends the last part, like a voice that finished reading.
 */
async function fakeVoice(page: Page) {
  await page.addInitScript(() => {
    class FakeUtterance {
      lang = '';
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(readonly text: string) {}
    }
    const said: FakeUtterance[] = [];
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ lang: 'bg-BG', name: 'Български', default: true }],
        speak: (utterance: FakeUtterance) => said.push(utterance),
        cancel: () => said.at(-1)?.onerror?.(),
      },
    });
    Object.assign(window, {
      SpeechSynthesisUtterance: FakeUtterance,
      __said: said,
      __endSpeech: () => said.at(-1)?.onend?.(),
    });
  });
}

const said = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __said: { text: string }[] }).__said.map((item) => item.text),
  );

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Описание на страницата' });

test.beforeEach(async ({ page }) => {
  await fakeVoice(page);
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
});

test('Alt+O describes the page, short or part by part, without axe violations', async ({
  page,
}) => {
  await page.keyboard.press('Alt+KeyO');
  await expect(dialog(page)).toBeVisible();
  const short = page.getByRole('radio', { name: 'Кратко' });
  await expect(short).toBeFocused();
  await expect(dialog(page)).toContainText(
    'Страницата „Блогът на Мария“ има 3 части: секция „Начало“, секция „Последни статии“ и долна част „© 2026 Мария Петрова“.',
  );
  await expectNoAxeViolations(page);

  // A radio group: the arrow keys choose.
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Подробно' })).toBeChecked();
  await expect(dialog(page)).toContainText(
    'Част 3 от 3: долна част „© 2026 Мария Петрова“. В нея има само бутон „Пишете ми“ за имейл.',
  );
  await expect(page.locator('#ssb-live-polite')).toContainText('Част 1 от 3: секция „Начало“');
  await expectNoAxeViolations(page);

  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
});

test('reads the description aloud, stops, and rewrites it in more natural words', async ({
  page,
}) => {
  const opener = page.getByRole('button', { name: 'Опиши страницата' });
  await opener.click();
  await dialog(page).getByRole('button', { name: 'Прочети на глас' }).click();
  await expect.poll(() => said(page)).not.toEqual([]);
  expect((await said(page)).join(' ')).toMatch(/^Страницата „Блогът на Мария“ има 3 части/);
  await page.evaluate(() => (window as unknown as { __endSpeech(): void }).__endSpeech());
  await expect(dialog(page).getByRole('button', { name: 'Прочети на глас' })).toBeVisible();

  await dialog(page).getByRole('button', { name: 'Прочети на глас' }).click();
  await dialog(page).getByRole('button', { name: 'Спри четенето' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Прочети на глас' })).toBeVisible();

  await dialog(page)
    .getByRole('switch', { name: 'По-естествен език (с изкуствен интелект)' })
    .check();
  await expect(dialog(page)).toContainText('„Блогът на Мария“ се състои от 3 части');
  await expect(dialog(page)).toContainText('Пренаписано от изкуствен интелект.');
  await expectNoAxeViolations(page);

  await dialog(page).getByRole('button', { name: 'Затвори' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(opener).toBeFocused();
});

test.describe('at 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('the description fits without sideways scrolling', async ({ page }) => {
    await page.getByRole('button', { name: 'Опиши страницата' }).click();
    await page.getByRole('radio', { name: 'Подробно' }).check();
    await expect(dialog(page)).toContainText('Част 2 от 3');
    const fits = await dialog(page).evaluate(
      (element) =>
        element.scrollWidth <= element.clientWidth &&
        element.getBoundingClientRect().right <= document.documentElement.clientWidth,
    );
    expect(fits).toBe(true);
  });
});
