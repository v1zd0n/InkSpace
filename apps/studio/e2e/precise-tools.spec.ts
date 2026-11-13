import { expect, test } from '@playwright/test';
import { logIn, expectNoAxeViolations } from './helpers';

test('command search works with keyboard and opens the image library', async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  await page.getByRole('heading', { level: 1, name: 'Моят блог' }).waitFor();
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Намери действие' });
  await palette.getByRole('searchbox').fill('Отвори Изображения');
  await expectNoAxeViolations(page);
  await palette.getByRole('searchbox').press('Enter');
  await expect(page.getByRole('dialog', { name: 'Библиотека' })).toBeVisible();
});

test('restoring cutout pixels is a preview until accepted and can be undone on the painting', async ({
  page,
}) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit');
  await expect(page.getByRole('main', { name: 'Платно за рисуване' })).toBeVisible();
  await page.evaluate(async () => {
    const modulePath = '/src/paint/drawings/paintBridge.ts';
    const { usePaintBridge } = await import(modulePath);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 64, 64);
    const sourceDataUrl = canvas.toDataURL();
    ctx.clearRect(0, 0, 32, 64);
    const image = {
      dataUrl: canvas.toDataURL(),
      sourceDataUrl,
      width: 64,
      height: 64,
      prompt: 'test',
      model: 'test',
      background: 'transparent',
    };
    const engine = usePaintBridge.getState().engine;
    await engine.prepareDrawingImage({ image });
    engine.addDrawing({
      id: 'repair',
      name: 'Repair sample',
      image,
      style: { kind: 'illustration' },
      strokes: [],
      rotation: 0,
      box: { x: 20, y: 20, width: 200, height: 200 },
    });
  });
  await page.getByRole('button', { name: 'Поправи прозрачността' }).click();
  const dialog = page.getByRole('dialog', { name: 'Поправи прозрачността' });
  await dialog.getByRole('button', { name: 'Възстанови', exact: true }).click();
  await dialog.getByLabel('X', { exact: true }).fill('16');
  await dialog.getByLabel('Y', { exact: true }).fill('32');
  await dialog.getByRole('button', { name: 'Приложи четката тук' }).click();
  expect(
    await dialog
      .locator('canvas')
      .evaluate(
        (canvas: HTMLCanvasElement) => canvas.getContext('2d')!.getImageData(16, 32, 1, 1).data[3],
      ),
  ).toBe(255);
  await expectNoAxeViolations(page);
  await dialog.getByRole('button', { name: 'Отмени щриха' }).click();
  expect(
    await dialog
      .locator('canvas')
      .evaluate(
        (canvas: HTMLCanvasElement) => canvas.getContext('2d')!.getImageData(16, 32, 1, 1).data[3],
      ),
  ).toBe(0);
  await dialog.getByRole('button', { name: 'Приложи четката тук' }).click();
  await dialog.getByRole('button', { name: 'Приеми промяната' }).click();
  await expect(dialog).not.toBeVisible();
});
