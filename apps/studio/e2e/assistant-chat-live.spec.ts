import { expect, test } from '@playwright/test';

import { logIn } from './helpers';

test('the real painting service streams all the way through the browser chat', async ({ page }) => {
  test.skip(
    process.env.DRAWING_CHAT_LIVE_TEST !== '1',
    'Explicit opt-in to real Free tier generation.',
  );
  test.setTimeout(16 * 60_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => {
    if (request.url().includes('assistant'))
      errors.push(`${new URL(request.url()).pathname}: ${request.failure()?.errorText}`);
  });
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await page.getByRole('button', { name: 'Попитай асистента' }).click();
  await page
    .getByRole('textbox', { name: 'Вашата молба' })
    .fill(process.env.DRAWING_CHAT_PROMPT ?? 'Нарисувай куче');
  await page.getByRole('button', { name: 'Изпрати', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Спри', exact: true })).toBeVisible();
  let last = '';
  let failure = '';
  await expect
    .poll(
      async () => {
        const state = await page.locator('.assistant__status').innerText();
        if (state !== last) {
          console.log(`Snail: ${state}`);
          last = state;
        }
        failure = (await page.locator('.assistant__problem').allTextContents()).join('\n');
        return !!failure || (await page.locator('.assistant-drawing__preview').count()) > 0;
      },
      { timeout: 15 * 60_000, intervals: [1000, 3000, 5000] },
    )
    .toBe(true);
  expect(failure, errors.join('\n')).toBe('');
  await expect(page.locator('.assistant__problem')).toHaveCount(0);
  expect(errors.filter((message) => message.includes('assistant'))).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('real-chat-painting.png'), fullPage: true });
});
