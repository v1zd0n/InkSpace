import { expect, type Page, test } from '@playwright/test';

import { fakeSpeech, hear } from './fakeSpeech';
import { expectNoAxeViolations, logIn } from './helpers';

async function currentPage(page: Page) {
  return page.evaluate(async () => {
    const path = '/src/editor/editorStore.ts';
    const { useEditorStore } = (await import(path)) as typeof import('../src/editor/editorStore');
    return useEditorStore.getState().page!;
  });
}

test('real snail edits website colours, alignment and content by text and speech, and chats', async ({
  page,
}) => {
  test.skip(process.env.DRAWING_CHAT_LIVE_TEST !== '1', 'Explicit opt-in to real Free tier chat.');
  test.setTimeout(240_000);
  await fakeSpeech(page);
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await page.getByRole('button', { name: 'Попитай асистента' }).click();
  const input = page.getByRole('textbox', { name: 'Вашата молба' });
  const accept = async () => {
    const button = page
      .locator('.assistant-proposal')
      .getByRole('button', { name: 'Приеми', exact: true })
      .last();
    await expect
      .poll(
        async () => {
          const error = (await page.locator('.assistant__problem').allTextContents()).join('\n');
          if (error) {
            const status = await page.request.get('/__assistant/status');
            throw new Error(`${error} ${JSON.stringify(await status.json())}`);
          }
          return await button.isVisible();
        },
        { timeout: 120_000, intervals: [500, 1000] },
      )
      .toBe(true);
    await button.click();
    await expect(page.getByRole('button', { name: 'Изпрати', exact: true })).toBeEnabled();
  };
  await input.fill('Смени фона на хедъра на #1d4ed8 и текста му на бяло.');
  await input.press('Enter');
  await accept();
  expect((await currentPage(page)).root.children[0]!.style.base?.backgroundColor).toBe('#1d4ed8');

  await page.getByRole('button', { name: 'Говори на охлюва' }).click();
  const spoken = 'Премести главното заглавие вдясно.';
  await hear(page, spoken);
  await expect(page.getByRole('log').getByText(spoken, { exact: true })).toBeVisible();
  await accept();
  const title = (await currentPage(page)).root.children[0]!.children.find(
    (block) => block.type === 'heading',
  );
  expect(title?.style.base?.textAlign).toBe('right');

  await input.fill('Добави в първия раздел бутон с текст „Разгледай“ и адрес #statii.');
  await input.press('Enter');
  await accept();
  expect(
    (await currentPage(page)).root.children[0]!.children.some(
      (block) => block.type === 'button' && block.props.label === 'Разгледай',
    ),
  ).toBe(true);
  await page
    .locator('.assistant-proposal')
    .last()
    .getByRole('button', { name: 'Отмени', exact: true })
    .click();
  expect(
    (await currentPage(page)).root.children[0]!.children.some(
      (block) => block.props.label === 'Разгледай',
    ),
  ).toBe(false);

  const before = JSON.stringify(await currentPage(page));
  await input.fill('Здравей! Какво можеш да правиш?');
  await input.press('Enter');
  await expect(page.getByRole('button', { name: 'Спри', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Изпрати', exact: true })).toBeEnabled({
    timeout: 60_000,
  });
  const problems = await page.locator('.assistant__problem').allTextContents();
  const diagnostic = problems.length
    ? await (await page.request.get('/__assistant/status')).json()
    : null;
  expect(problems, JSON.stringify(diagnostic)).toEqual([]);
  expect(JSON.stringify(await currentPage(page))).toBe(before);
  await expectNoAxeViolations(page);
  await page.screenshot({
    path: test.info().outputPath('snail-website-conversation.png'),
    fullPage: true,
  });
});
