import { type CDPSession, expect, type Locator, test } from '@playwright/test';

import { logIn } from './helpers';

// A tablet: touch screen, no mouse. Tall enough for the rows used below.
test.use({ hasTouch: true, isMobile: false, viewport: { width: 1280, height: 1000 } });

async function centre(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Not on screen');
  return { x: box.x + box.width / 2, y: box.y + box.height * 0.2 };
}

/** A finger: press, hold (the touch sensor waits 200 ms), move in steps, lift. */
async function touchDrag(
  cdp: CDPSession,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  await new Promise((resolve) => setTimeout(resolve, 350));
  for (let step = 1; step <= 12; step += 1) {
    const point = {
      x: from.x + ((to.x - from.x) * step) / 12,
      y: from.y + ((to.y - from.y) * step) / 12,
    };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('a block can be moved with a finger in the layers tree', async ({ page }) => {
  await logIn(page);
  await page.goto('/p/demo-blog/edit?mode=blocks');
  const tree = page.getByRole('tree', { name: 'Слоеве на страницата' });
  const cta = tree.getByRole('treeitem', { name: 'Бутон: Прочетете последната статия' });
  const title = tree.getByRole('treeitem', { name: /^Заглавие, ниво 1: / });
  const cdp = await page.context().newCDPSession(page);

  await touchDrag(
    cdp,
    await centre(cta.locator('.tree__row')),
    await centre(title.locator('.tree__row')),
  );

  const hero = tree.getByRole('treeitem', { name: 'Секция: Начало' }).getByRole('treeitem');
  await expect(hero.first()).toHaveAccessibleName('Бутон: Прочетете последната статия');
});
