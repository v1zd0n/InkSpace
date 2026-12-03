import { expect, test } from '@playwright/test';

import { logIn } from './helpers';

// The browser stops an idle service worker (a tab left in the background); the one it starts
// again has forgotten the page, and the mock API's requests reached the dev server (404).
test('the mock API comes back after the browser stops its service worker', async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.stopAllWorkers');

  const statuses: number[] = [];
  page.on('response', (response) => {
    if (response.url().includes('/assistant/chat')) statuses.push(response.status());
  });
  await page.getByRole('button', { name: 'Попитай асистента' }).click();
  await page.getByRole('textbox', { name: 'Вашата молба' }).fill('Добави форма за контакт');
  await page.keyboard.press('Enter');

  const log = page.getByRole('log', { name: 'Разговор с асистента' });
  await expect(log.getByRole('region', { name: 'Предложена промяна' })).toBeVisible();
  expect(statuses.at(-1)).toBe(200);
});
