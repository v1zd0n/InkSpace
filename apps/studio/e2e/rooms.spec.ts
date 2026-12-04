import { type Browser, expect, type Page, test } from '@playwright/test';

import { logIn } from './helpers';

// The microphone is a fake one the browser makes, and asking for it is answered yes.
test.use({
  launchOptions: {
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  },
  permissions: ['microphone'],
});

const unique = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
const live = (page: Page) => page.locator('#ssb-live-polite');
const owner = 'Демо потребител';

/** Boris registers in a browser of his own and becomes the demo account's friend by its link. */
async function borisAsFriend(browser: Browser, demo: Page) {
  const tag = unique();
  const boris = { name: `Борис ${tag}`, username: `boris_${tag}`, email: `boris.${tag}@primer.bg` };
  await demo.goto('/friends');
  await demo.getByRole('button', { name: 'Създай линк' }).click();
  const link = new URL(await demo.getByLabel('Линк за покана').inputValue());

  const page = await (await browser.newContext({ permissions: ['microphone'] })).newPage();
  await page.goto('/register');
  await page.getByLabel('Име', { exact: true }).fill(boris.name);
  await page.getByLabel('Потребителско име').fill(boris.username);
  await page.getByLabel('Имейл').fill(boris.email);
  await page.getByLabel('Парола').fill('dobra-parola');
  await page.getByRole('button', { name: 'Създай профил' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Моите проекти' })).toBeVisible();
  await page.goto(link.pathname);
  await page.getByRole('button', { name: 'Приеми поканата' }).click();
  await expect(live(page)).toHaveText(`Вече сте приятели с ${owner}.`);
  return { boris, page };
}

test('two friends draw together: a room, the chat, the sketch both ways and the voice', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const demo = await (await browser.newContext({ permissions: ['microphone'] })).newPage();
  await logIn(demo);
  const { boris, page: guest } = await borisAsFriend(browser, demo);

  // The owner starts a room in the sketch of their blog and invites Boris.
  await demo.goto('/p/demo-blog/edit?mode=sketch');
  await demo.getByRole('button', { name: 'Рисувай заедно с приятели' }).click();
  const panel = demo.getByRole('region', { name: 'Заедно' });
  await panel.getByRole('button', { name: 'Започни' }).click();
  const room = demo.getByRole('region', { name: 'Рисунка за „Моят блог“' });
  await expect(room).toBeVisible();
  await room.getByRole('checkbox', { name: boris.name }).check();
  await room.getByRole('button', { name: 'Покани избраните' }).click();
  await expect(live(demo)).toHaveText(`Поканихте ${boris.name}.`);

  // Boris comes in from his bell.
  await guest.getByRole('button', { name: 'Известия, 1 ново' }).click({ timeout: 15_000 });
  await guest
    .getByRole('dialog', { name: 'Известия' })
    .getByRole('link', { name: 'Влез в „Рисунка за „Моят блог““' })
    .click();
  await expect(
    guest.getByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' }),
  ).toBeVisible();
  await expect(guest.getByText(`Домакин: ${owner}`)).toBeVisible();
  await expect(live(demo)).toHaveText(`${boris.name} влезе.`, { timeout: 15_000 });

  // The chat, both ways.
  await room.getByRole('textbox', { name: 'Съобщение' }).fill('Здрасти, Борис!');
  await room.getByRole('button', { name: 'Изпрати' }).click();
  const guestChat = guest.getByRole('region', { name: 'Чат' });
  await expect(guestChat.getByText('Здрасти, Борис!')).toBeVisible();
  await guestChat.getByRole('textbox', { name: 'Съобщение' }).fill('Здравей!');
  await guestChat.getByRole('button', { name: 'Изпрати' }).click();
  await expect(room.getByText('Здравей!')).toBeVisible();

  // The sketch, both ways: a shape of each, and whose it is in the description.
  const guestSketch = guest.getByRole('region', { name: 'Скицата' });
  await guestSketch
    .getByRole('region', { name: 'Готови фигури' })
    .getByRole('button', { name: 'Текст' })
    .click();
  await expect(demo.locator('.sketch-summary')).toContainText(`${boris.name} – 1`, {
    timeout: 15_000,
  });
  // The panel takes the place of the sections: closed, the sketch's tools are back.
  await room.getByRole('button', { name: 'Затвори „Заедно“' }).click();
  await demo
    .getByRole('region', { name: 'Готови фигури' })
    .getByRole('button', { name: 'Бутон' })
    .click();
  await expect(guest.locator('.sketch-summary')).toContainText(`${owner} – 1`, {
    timeout: 15_000,
  });
  await demo.getByRole('button', { name: 'Заедно: 2 души в стаята' }).click();

  // The voice: both join, and each hears the other.
  await room.getByRole('button', { name: 'Включи се в разговора' }).click();
  const hostVoice = room.getByRole('region', { name: 'Разговор' });
  await hostVoice.getByRole('button', { name: 'Настройки на разговора' }).click();
  const captions = hostVoice.getByRole('switch', { name: 'Живи надписи' });
  const captionNote = hostVoice.getByText('В Chrome разпознаването', { exact: false });
  await expect(captions).toBeVisible();
  await expect(captionNote).toBeVisible();
  const switchBox = (await captions.boundingBox())!;
  const noteBox = (await captionNote.boundingBox())!;
  expect(noteBox.y).toBeGreaterThanOrEqual(switchBox.y + switchBox.height);
  const guestVoice = guest.getByRole('region', { name: 'Разговор' });
  await guestVoice.getByRole('button', { name: 'Включи се в разговора' }).click();
  await guestVoice.getByRole('button', { name: 'Настройки на разговора' }).click();
  await expect(guestVoice.getByRole('slider', { name: `Сила на звука: ${owner}` })).toBeVisible({
    timeout: 30_000,
  });
  await expect(room.getByRole('slider', { name: `Сила на звука: ${boris.name}` })).toBeVisible({
    timeout: 30_000,
  });
  const participants = hostVoice.getByRole('list', { name: 'Участници в разговора' });
  const profiles = participants.getByRole('listitem');
  await expect(profiles).toHaveCount(2);
  const [first, second] = await Promise.all([
    profiles.nth(0).boundingBox(),
    profiles.nth(1).boundingBox(),
  ]);
  expect(second!.x).toBeGreaterThan(first!.x);
  expect(second!.y).toBe(first!.y);

  // The owner ends it for everyone.
  await room.getByRole('button', { name: 'Край на рисуването' }).click();
  await expect(
    guest.getByRole('complementary').getByText('Домакинът приключи рисуването.'),
  ).toBeVisible({ timeout: 15_000 });
});

test('both painters edit the same pixels and the owner keeps the painting', async ({ browser }) => {
  test.setTimeout(120_000);
  const demo = await (await browser.newContext()).newPage();
  await logIn(demo);
  const { boris, page: guest } = await borisAsFriend(browser, demo);

  await demo.goto('/p/demo-blog/edit?mode=paint', { waitUntil: 'domcontentloaded' });
  await expect(demo.getByText('Всичко е запазено в сайта.')).toBeVisible({ timeout: 20_000 });
  await demo.getByRole('button', { name: 'Рисувай заедно с приятели' }).click();
  await demo.getByRole('button', { name: 'Започни' }).click();
  const room = demo.getByRole('region', { name: 'Рисунка за „Моят блог“' });
  await room.getByRole('checkbox', { name: boris.name }).check();
  await room.getByRole('button', { name: 'Покани избраните' }).click();
  await expect(live(demo)).toHaveText(`Поканихте ${boris.name}.`);
  // The address keeps the room (a reload comes back into it).
  await expect(demo).toHaveURL(/[?&]room=/);
  const roomUrl = new URL(demo.url());
  const roomId = roomUrl.searchParams.get('room');
  expect(roomId).toBeTruthy();

  await guest.goto(`/rooms/${roomId}`, { waitUntil: 'domcontentloaded' });
  await guest.getByRole('tab', { name: 'Рисунката' }).click();
  const painting = guest.getByRole('region', { name: 'Рисунката' });
  // The owner's page is laid under the painting first.
  await expect(painting.locator('.paint-stage__surface')).not.toHaveAttribute('aria-busy', 'true');
  const cursor = painting.getByRole('button', { name: 'Курсор за рисуване' });
  await cursor.focus();
  await guest.keyboard.press('Space');
  for (let step = 0; step < 6; step += 1) await guest.keyboard.press('ArrowRight');
  await guest.keyboard.press('Space');
  await cursor.blur();

  const ownerCanvas = demo.locator('.paint-stage__canvas');
  const guestCanvas = painting.locator('.paint-stage__canvas');
  const pixel = (canvas: ReturnType<Page['locator']>, offset: number) =>
    canvas.evaluate((surface: HTMLCanvasElement, dx) => {
      const ctx = surface.getContext('2d')!;
      return [...ctx.getImageData(surface.width / 2 + dx, surface.height / 2, 1, 1).data];
    }, offset);
  const blue = [29, 111, 184, 255];
  await expect.poll(() => pixel(ownerCanvas, 20), { timeout: 20_000 }).toEqual(blue);
  const clickPixel = async (canvas: ReturnType<Page['locator']>, offset: number) => {
    const position = await canvas.evaluate((surface: HTMLCanvasElement, dx) => {
      const { width, height } = surface.getBoundingClientRect();
      return { x: (0.5 + dx / surface.width) * width, y: height / 2 };
    }, offset);
    await canvas.click({ position });
  };

  await clickPixel(ownerCanvas, 20);
  await expect.poll(() => pixel(guestCanvas, 20), { timeout: 10_000 }).toEqual([42, 37, 34, 255]);

  await painting.getByRole('radio', { name: 'Гума' }).check();
  await clickPixel(guestCanvas, 20);
  await expect.poll(async () => (await pixel(ownerCanvas, 20))[3]).toBe(0);

  await room.getByRole('button', { name: 'Край на рисуването' }).click();
  await expect(
    demo.getByText('Приключихте рисуването заедно.', { exact: true }).last(),
  ).toBeVisible();
  await expect.poll(() => pixel(ownerCanvas, 55)).toEqual(blue);
  await expect(
    guest.getByText('Домакинът приключи рисуването.', { exact: true }).last(),
  ).toBeVisible();
  await expect(painting.getByRole('button', { name: 'Изтегли картинката' })).toBeVisible();
  await expect.poll(() => pixel(guestCanvas, 55)).toEqual(blue);
  await demo.reload({ waitUntil: 'domcontentloaded' });
  await expect(demo.getByText('Всичко е запазено в сайта.')).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => pixel(ownerCanvas, 55)).toEqual(blue);
});
