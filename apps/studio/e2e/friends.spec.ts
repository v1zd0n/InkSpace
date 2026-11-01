import { type Browser, expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations } from './helpers';

/** A new person of the stand-in Supabase (it keeps its accounts while the dev server runs). */
interface Person {
  name: string;
  username: string;
  email: string;
}

const unique = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;

function person(name: string, handle: string): Person {
  const tag = unique();
  return { name, username: `${handle}_${tag}`, email: `${handle}.${tag}@primer.bg` };
}

/** Registers someone in a new browser of their own and leaves them on their projects. */
async function register(browser: Browser, who: Person, path = '/register'): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(path);
  await fillRegistration(page, who);
  return page;
}

async function fillRegistration(page: Page, who: Person) {
  await page.getByLabel('Име', { exact: true }).fill(who.name);
  await page.getByLabel('Потребителско име').fill(who.username);
  await page.getByLabel('Имейл').fill(who.email);
  await page.getByLabel('Парола').fill('dobra-parola');
  await page.getByRole('button', { name: 'Създай профил' }).click();
}

const live = (page: Page) => page.locator('#ssb-live-polite');

test('two people become friends: a search, a request, a notification and a yes', async ({
  browser,
}) => {
  const ana = person('Ана Тестова', 'ana');
  const boris = person('Борис Тестов', 'boris');
  const anaPage = await register(browser, ana);
  await expect(anaPage.getByRole('heading', { level: 1, name: 'Моите проекти' })).toBeVisible();
  const borisPage = await register(browser, boris);
  await expect(borisPage.getByRole('heading', { level: 1, name: 'Моите проекти' })).toBeVisible();

  // Ana finds Boris by his username and asks.
  await anaPage.goto('/friends');
  await anaPage.getByLabel('Потребителско име или име').fill(boris.username);
  await anaPage.getByRole('button', { name: 'Търси' }).click();
  await expect(live(anaPage)).toHaveText('Намерихме 1 човек.');
  await expectNoAxeViolations(anaPage);
  await anaPage.getByRole('button', { name: `Добави ${boris.name} за приятел` }).click();
  await expect(live(anaPage)).toHaveText(`Изпратихте покана за приятелство на ${boris.name}.`);

  // Boris hears of it on his bell, and says yes from there.
  const bell = borisPage.getByRole('button', { name: 'Известия, 1 ново' });
  await expect(bell).toBeVisible({ timeout: 15_000 });
  await bell.click();
  const dialog = borisPage.getByRole('dialog', { name: 'Известия' });
  await expect(dialog.getByText(`${ana.name} иска да сте приятели.`)).toBeVisible();
  await expectNoAxeViolations(borisPage);
  await dialog.getByRole('button', { name: `Приеми поканата на ${ana.name}` }).click();
  await expect(live(borisPage)).toHaveText(`Вече сте приятели с ${ana.name}.`);

  // Ana sees her new friend, here now (Boris's studio is open).
  await expect(anaPage.getByRole('button', { name: 'Известия, 1 ново' })).toBeVisible({
    timeout: 15_000,
  });
  await anaPage.goto('/friends');
  const friends = anaPage.getByRole('list', { name: 'Вашите приятели' });
  await expect(friends.getByRole('link', { name: boris.name })).toBeVisible();
  await expect(friends.getByText('На линия')).toBeVisible();
  await expectNoAxeViolations(anaPage);
});

test('an invite link brings a new person in as a friend after they make an account', async ({
  browser,
}) => {
  const ana = person('Ана Канеща', 'ana');
  const anaPage = await register(browser, ana);
  await expect(anaPage.getByRole('heading', { level: 1, name: 'Моите проекти' })).toBeVisible();
  await anaPage.goto('/friends');
  await anaPage.getByRole('button', { name: 'Създай линк' }).click();
  const link = anaPage.getByLabel('Линк за покана');
  await expect(link).toBeFocused();
  const url = new URL(await link.inputValue());

  // Someone without an account opens it, makes one and comes back to accept.
  const cveta = person('Цвета Нова', 'cveta');
  const cvetaPage = await (await browser.newContext()).newPage();
  await cvetaPage.goto(url.pathname);
  await expect(
    cvetaPage.getByRole('heading', { level: 1, name: `${ana.name} ви кани за приятел` }),
  ).toBeVisible();
  await expectNoAxeViolations(cvetaPage);
  await cvetaPage.getByRole('link', { name: 'Създайте профил' }).click();
  await fillRegistration(cvetaPage, cveta);
  await expect(cvetaPage).toHaveURL(url.pathname);
  await cvetaPage.getByRole('button', { name: 'Приеми поканата' }).click();
  await expect(cvetaPage).toHaveURL('/friends');
  await expect(live(cvetaPage)).toHaveText(`Вече сте приятели с ${ana.name}.`);
  await expect(
    cvetaPage.getByRole('list', { name: 'Вашите приятели' }).getByRole('link', { name: ana.name }),
  ).toBeVisible();
});
