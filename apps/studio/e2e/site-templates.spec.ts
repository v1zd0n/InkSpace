import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { fontFaceCss, registry, renderDocument } from '@ssb/blocks';
import { createPage } from '@ssb/schema';
import { expect, test } from '@playwright/test';

import { presets } from '../src/editor/theme/themes';
import { buildBlocks, defaultAnswers, templateIds } from '../src/wizard/buildSite';
import { expectNoAxeViolations } from './helpers';

const resolveFont = createRequire(new URL('../package.json', import.meta.url));
const examples = {
  blog: {
    name: 'Между редовете',
    about: 'Истории за хора, места и малките неща, които правят живота по-интересен.',
  },
  portfolio: {
    name: 'Алекс Николов',
    about: 'Дизайн и дигитални преживявания с ясна идея и внимание към всеки детайл.',
  },
  business: {
    name: 'Студио Добра работа',
    about: 'Практични решения, лично отношение и грижа за нещата, които са важни за вас.',
  },
  organisation: {
    name: 'Заедно напред',
    about: 'Общност от хора, които превръщат добрите идеи в смислени действия.',
  },
  event: {
    name: 'Ден за нови идеи',
    about: 'Среща за любопитни хора, вдъхновяващи разговори и нови гледни точки.',
  },
};

test('the gallery previews the five editable website layouts', async ({ page }) => {
  await page.goto('/');
  const gallery = page.locator('.line');
  await gallery.scrollIntoViewIfNeeded();
  await expect(gallery.locator('.line__item')).toHaveCount(5);
  await expect(gallery.locator('.sheet__card').first()).toBeVisible();
  await page.screenshot({ path: '../../.local/site-templates-gallery.png' });
  await expectNoAxeViolations(page);
});

for (const id of templateIds)
  test(`${id}: desktop and phone, navigation, form and accessibility`, async ({ page }) => {
    test.setTimeout(60_000);
    const answers = { ...defaultAnswers(id), ...examples[id] };
    const tokens = presets[answers.palette];
    const head = `<style>${fontFaceCss([tokens.fonts.heading, tokens.fonts.body], (file) => `data:font/woff2;base64,${readFileSync(resolveFont.resolve(file.path)).toString('base64')}`)}</style>`;
    const document = renderDocument(
      createPage({
        id: 'home',
        title: answers.name,
        children: buildBlocks(answers, answers.about, 2026),
      }),
      { registry, tokens, settings: { name: answers.name, language: 'bg' }, head },
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    // Still pictures and contrast are checked without motion: content rising into view is
    // see-through for a moment. The motion itself is checked at the end.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setContent(document);
    await page.evaluate(() => globalThis.document.fonts.ready);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(answers.name);
    await expect(page.getByRole('navigation')).toBeVisible();
    await expectNoAxeViolations(page);
    await page.screenshot({ path: `../../.local/site-template-${id}-desktop.png`, fullPage: true });
    for (const width of [768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await expect
        .poll(() =>
          page.evaluate(() => globalThis.document.documentElement.scrollWidth <= window.innerWidth),
        )
        .toBe(true);
      await expectNoAxeViolations(page);
    }
    await page.screenshot({ path: `../../.local/site-template-${id}-mobile.png`, fullPage: true });
    await page.getByRole('navigation').getByRole('link', { name: 'Контакти' }).click();
    await expect(page.getByRole('textbox', { name: /^Имейл/ })).toBeInViewport();
    await page.getByRole('textbox', { name: /^Имейл/ }).fill('reader@example.com');

    // With motion: the drawings draw themselves and every part rises fully into view.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator('.t-illustration--appear').first()).toBeVisible();
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `../../.local/site-template-${id}-moving.png` });
    for (let y = 0; y < 20; y += 1) await page.mouse.wheel(0, 600);
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...globalThis.document.querySelectorAll('.t-section--rise > *')]
            .filter((part) => part.getBoundingClientRect().top < window.innerHeight)
            .every((part) => getComputedStyle(part).opacity === '1'),
        ),
      )
      .toBe(true);
    await page.mouse.wheel(0, -700);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `../../.local/site-template-${id}-scrolling.png` });
  });
