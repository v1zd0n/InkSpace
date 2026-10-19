import { readFile } from 'node:fs/promises';

import { expect, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

/** Draws a closed box on the pad with the mouse, in pad units (the shape pad is 600 wide). */
async function drawBox(page: Page) {
  const sheet = await page.locator('.sketch-board__sheet').boundingBox();
  if (!sheet) throw new Error('No sheet');
  const scale = sheet.width / 600;
  const at = (x: number, y: number) => ({ x: sheet.x + x * scale, y: sheet.y + y * scale });
  const corners = [at(100, 100), at(450, 100), at(450, 300), at(100, 300), at(100, 100)];
  await page.mouse.move(corners[0]!.x, corners[0]!.y);
  await page.mouse.down();
  for (const corner of corners.slice(1)) await page.mouse.move(corner.x, corner.y, { steps: 12 });
  await page.mouse.up();
}

test('a drawing is collected, downloaded, labelled and downloaded as a test set file', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await logIn(page);
  await page.goto('/lab/collect');
  await expect(page.getByRole('heading', { level: 1, name: 'Събиране на рисунки' })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole('checkbox', { name: /Съгласен\/съгласна съм/ }).check();
  await page.getByRole('button', { name: 'Започни' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Рисунка 1 от 18' })).toBeFocused();
  await expectNoAxeViolations(page);

  await drawBox(page);
  await page.getByRole('button', { name: 'Запази и продължи' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Рисунка 2 от 18' })).toBeFocused();
  for (let task = 2; task <= 18; task += 1) {
    await page.getByRole('button', { name: 'Пропусни' }).click();
  }
  await expect(page.getByText(/Запазена е 1 рисунка с код p\d{3}\./)).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Изтегли файла' }).click(),
  ]);
  const session = JSON.parse(await readFile((await download.path())!, 'utf8')) as {
    shapes: { id: string; kind: string; source: string; strokes: unknown[] }[];
  };
  expect(session.shapes).toHaveLength(1);
  expect(session.shapes[0]).toMatchObject({ kind: 'rectangle', source: 'person' });

  // The session is also kept in this browser, so the labelling page has it already.
  await page.goto('/lab/label');
  await expect(page.getByRole('heading', { level: 2, name: 'Рисунка 1 от 1' })).toBeVisible();
  await expect(page.getByText(/^Програмата вижда: Правоъгълник/)).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Потвърди' }).click();
  await expect(page.getByText('Файлове: 1. Рисунки: 1. Проверени: 1.')).toBeVisible();

  const [labelled] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Изтегли 1 проверена рисунка' }).click(),
  ]);
  const set = JSON.parse(await readFile((await labelled.path())!, 'utf8')) as {
    version: number;
    shapes: { id: string; kind: string }[];
  };
  expect(set.version).toBe(1);
  expect(set.shapes.map((item) => item.kind)).toEqual(['rectangle']);
  expect(set.shapes[0]?.id).toBe(session.shapes[0]?.id);
});
