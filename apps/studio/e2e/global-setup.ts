import { chromium, type FullConfig } from '@playwright/test';

/**
 * Opens the studio once before the tests. A cold dev server needs a while to transform the
 * modules and to serve the mock service worker for the first time; without this, the first
 * tests that start in parallel can see a failed request.
 */
export default async function globalSetup(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) return;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`${baseURL}/login`);
  await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 60_000 });
  await browser.close();
}
