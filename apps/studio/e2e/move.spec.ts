import { expect, type Locator, type Page, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

const previewTitle = 'Преглед на страницата „Блогът на Мария“';
const buttonItem = 'Бутон: Прочетете последната статия';
const titleItem = 'Заглавие, ниво 1: Блогът на Мария';

// Tall enough that the tree rows and the top of the preview used below are on screen together.
test.use({ viewport: { width: 1280, height: 1000 } });

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
});

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where a block of the preview is on screen: its place inside the frame times the frame's scale. */
async function previewBox(page: Page, blockId: string): Promise<Box> {
  const outer = await page.locator(`iframe[title="${previewTitle}"]`).boundingBox();
  const inner = await page
    .frameLocator(`iframe[title="${previewTitle}"]`)
    .locator(`[data-block-id="${blockId}"]`)
    .evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height, frameWidth: window.innerWidth };
    });
  if (!outer) throw new Error('No preview');
  const scale = outer.width / inner.frameWidth;
  return {
    x: outer.x + inner.x * scale,
    y: outer.y + inner.y * scale,
    width: inner.width * scale,
    height: inner.height * scale,
  };
}

/** Presses the mouse on `from`, moves in small steps to a point of `to`, and keeps it held. */
async function dragTo(
  page: Page,
  from: Locator,
  to: Locator | (() => Promise<Box>),
  yRatio: number,
) {
  await from.scrollIntoViewIfNeeded();
  const start = await from.boundingBox();
  if (!start) throw new Error('Nothing to drag');
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2 + 10, { steps: 3 });
  // Measured once the drag has begun (selecting the block may scroll the list a little), so the
  // target is where it is now.
  const end = typeof to === 'function' ? await to() : await to.boundingBox();
  if (!end) throw new Error('Nowhere to drag to');
  await page.mouse.move(end.x + Math.min(40, end.width / 2), end.y + end.height * yRatio, {
    steps: 12,
  });
}

test('a block dragged in the layers tree moves, and the preview follows', async ({ page }) => {
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);

  await dragTo(
    page,
    tree.getByRole('treeitem', { name: buttonItem }).locator('.tree__row'),
    tree.getByRole('treeitem', { name: titleItem }).locator('.tree__row'),
    0.1,
  );
  await expect(page.locator('.drag-preview')).toContainText(`Преди „${titleItem}“.`);
  await page.mouse.up();

  const hero = tree.getByRole('treeitem', { name: 'Секция: Начало' }).getByRole('treeitem');
  await expect(hero.first()).toHaveAccessibleName(buttonItem);
  await expect(preview.locator('[data-block-id="hero"] > *').first()).toHaveAttribute(
    'data-block-id',
    'hero-cta',
  );
});

test('places a block may not go are explained, and dropping there changes nothing', async ({
  page,
}) => {
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  const column = tree.getByRole('treeitem', { name: 'Колона' }).first();
  // A long way up the tree: the settings folded, so the blocks have the whole height, and a
  // row of the first section that is not at the very top (there the list scrolls by itself).
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  const target = tree.getByRole('treeitem', { name: /^Снимка: / }).locator('.tree__row');

  await dragTo(page, column.locator('.tree__row').first(), target, 0.1);
  await expect(page.locator('.drag-preview')).toContainText(
    'Тук не може. „Колона“ не може да е в „Секция“. Може да е само в: Колони.',
  );
  await expect(target).toHaveAttribute('data-drop', 'invalid');
  await page.mouse.up();

  await expect(tree.getByRole('treeitem', { name: 'Колона' })).toHaveCount(3);
  await expect(
    tree.getByRole('treeitem', { name: 'Секция: Начало' }).getByRole('treeitem'),
  ).toHaveCount(4);
});

test('a block can be dragged by its handle over the preview', async ({ page }) => {
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  const preview = page.frameLocator(`iframe[title="${previewTitle}"]`);
  // On a tablet the whole hero (title, photo and button) fits, so nothing scrolls away.
  await page.getByRole('radio', { name: 'Таблет' }).check();
  // The photo moves the blocks under it when it arrives, so wait for it before measuring.
  await expect
    .poll(() =>
      preview
        .locator('img')
        .first()
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  await tree.getByRole('treeitem', { name: buttonItem }).click();

  const handle = page.locator('.preview-layer__handle');
  await expect(handle).toBeVisible();
  await dragTo(page, handle, () => previewBox(page, 'hero-title'), 0);
  // Like a person, move down over the title until the drop label says "before the title" (in
  // the shrunk frame the drop boxes can be measured a few pixels off).
  const title = await previewBox(page, 'hero-title');
  const status = page.locator('.drag-preview');
  for (let dy = 0; dy < title.height / 2; dy += 2) {
    await page.mouse.move(title.x + 40, title.y + dy);
    if ((await status.textContent())?.includes(`Преди „${titleItem}“.`)) break;
  }
  await expect(status).toContainText(`Преди „${titleItem}“.`);
  await page.mouse.up();

  await expect(preview.locator('[data-block-id="hero"] > *').first()).toHaveAttribute(
    'data-block-id',
    'hero-cta',
  );
  await expect(
    tree.getByRole('treeitem', { name: 'Секция: Начало' }).getByRole('treeitem').first(),
  ).toHaveAccessibleName(buttonItem);
});

test('blocks move by keyboard: Alt + arrows and the "Move to…" dialog', async ({ page }) => {
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  await tree.getByRole('treeitem', { name: titleItem }).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(tree.getByRole('treeitem', { name: titleItem })).toBeFocused();
  await expect(tree.getByRole('treeitem', { name: titleItem })).toHaveAttribute(
    'aria-posinset',
    '2',
  );
  await expect(page.locator('#ssb-live-polite')).toContainText('Позиция 2 от 4');

  await page.keyboard.press('Enter');
  const opener = page.getByRole('button', { name: 'Премести в…' });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: `Премести „${titleItem}“` });
  await expect(dialog.getByRole('combobox', { name: 'Къде' })).toBeFocused();
  await expectNoAxeViolations(page);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  await page.keyboard.press('Enter');
  await dialog
    .getByRole('combobox', { name: 'Къде' })
    .selectOption({ label: 'Секция: Последни статии' });
  await dialog.getByRole('button', { name: 'Премести' }).click();
  await expect(
    tree
      .getByRole('treeitem', { name: 'Секция: Последни статии' })
      .getByRole('treeitem', { name: titleItem }),
  ).toBeVisible();
});
