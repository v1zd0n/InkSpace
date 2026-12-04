import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

import { demoAccount } from '../src/mocks/db';

export { demoAccount };

/** WCAG 2.0–2.2 level A and AA rules, plus axe best practices (landmarks, headings, skip link). */
const axeTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/**
 * Waits until what is appearing has appeared (dialogs popping in, messages fading in): axe
 * measures colours as they are on the screen, and text half faded in fails the contrast check.
 * Only running animations in time count – not endless ones (a spinner) or ones that move with
 * scrolling – and never for more than 3 s.
 */
async function animationsEnded(page: Page): Promise<void> {
  // A page that navigates meanwhile has nothing left to wait for; axe looks at the new one.
  await page
    .evaluate(() =>
      Promise.race([
        Promise.all(
          document
            .getAnimations()
            .filter(
              (animation) =>
                animation.timeline === document.timeline &&
                animation.playState === 'running' &&
                animation.effect?.getComputedTiming().endTime !== Infinity,
            )
            .map((animation) => animation.finished.catch(() => undefined)),
        ),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]),
    )
    .catch(() => undefined);
}

export async function expectNoAxeViolations(page: Page): Promise<void> {
  await animationsEnded(page);
  // The previews of the site and of a post run no scripts, so axe cannot look inside them (it
  // waits for them in vain). The blocks' own accessibility rules and the HTML validator check the
  // site; a post's text is checked in the editor, where it is the same.
  // label-content-name-mismatch was experimental until axe-core 4.14 and is left out as before:
  // it counts a control's whole text as its label, so it flags names that are the label with a
  // description beside it (library, sections, themes, time machine) and open tree items, whose
  // child items sit inside them. WCAG 2.5.3 asks only that the name contains the label.
  const results = await new AxeBuilder({ page })
    .withTags(axeTags)
    .disableRules(['label-content-name-mismatch'])
    .exclude('iframe.site-preview__frame')
    .exclude('iframe.post-preview__frame')
    .analyze();
  // Only the parts that explain a failure, so the report stays readable.
  const violations = results.violations.map(({ id, help, nodes }) => ({
    id,
    help,
    targets: nodes.map((node) => node.target.join(' ')),
  }));
  expect(violations).toEqual([]);
}

/** Logs in with the demo account of the mock API and waits for the project list. */
export async function logIn(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Имейл').fill(demoAccount.email);
  await page.getByLabel('Парола').fill(demoAccount.password);
  await page.getByRole('button', { name: 'Влез' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Моите проекти' })).toBeVisible();
}

/**
 * Presses Tab (or Shift+Tab) until `target` has focus, as a keyboard user would, and fails when
 * it cannot be reached in `limit` presses. Proves the control is in the Tab order, not only that
 * it exists.
 */
export async function tabTo(page: Page, target: Locator, { back = false, limit = 80 } = {}) {
  for (let presses = 0; presses < limit; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  await expect(target, `reachable with ${back ? 'Shift+Tab' : 'Tab'}`).toBeFocused();
}

/**
 * Opens a section beside the site in the editor – "Рисунка", "Скица", "Блокове", "Настройки" – by
 * its button in the column of buttons (with the keyboard, as anyone may), unless it is open, and
 * gives the section.
 */
export async function openSection(page: Page, name: string) {
  const button = page.getByRole('button', { name, exact: true });
  if ((await button.getAttribute('aria-expanded')) !== 'true') {
    await button.focus();
    await page.keyboard.press('Enter');
  }
  const section = page.getByRole('complementary', { name });
  await expect(section).toBeVisible();
  return section;
}
