import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { fontFaceCss, registry, renderDocument, siteFontIds } from '@ssb/blocks';
import { createPage } from '@ssb/schema';
import { expect, test } from '@playwright/test';

import {
  buildBlocks,
  defaultAnswers,
  templateTokens,
  wizardTemplateIds,
  withArt,
} from '../src/wizard/buildSite';
import { expectNoAxeViolations } from './helpers';

/** The pictures of the templates, served from their folder at a made-up address. */
const artHost = 'https://art.test';
const artFolder = new URL('../src/wizard/templates/art/', import.meta.url);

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
  shop: {
    name: 'Тихи форми',
    about: 'Керамика за всеки ден и дигитални инструкции за начинаещи.',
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

for (const id of wizardTemplateIds)
  test(`${id}: desktop and phone, navigation, form and accessibility`, async ({ page }) => {
    test.setTimeout(60_000);
    const eventBrief =
      id === 'event'
        ? {
            brief: {
              start: '2031-06-05T10:00:00+03:00',
              programme: '10:00 Откриване | Екипът на събитието',
            },
          }
        : {};
    const answers = { ...defaultAnswers(id), ...examples[id], ...eventBrief };
    const tokens = templateTokens(id);
    const home = createPage({
      id: 'home',
      title: answers.name,
      children: withArt(
        buildBlocks(answers, answers.about, 2026),
        (picture) => `${artHost}/${picture}.webp`,
      ),
    });
    // Every font of the site, the handwritten one of the headings too.
    const head = `<style>${fontFaceCss(siteFontIds(tokens, [home], registry), (file) => `data:font/woff2;base64,${readFileSync(resolveFont.resolve(file.path)).toString('base64')}`)}</style>`;
    const document = renderDocument(home, {
      registry,
      tokens,
      settings: { name: answers.name, language: 'bg' },
      head,
    });
    await page.route(`${artHost}/*`, (route) =>
      route.fulfill({
        contentType: 'image/webp',
        body: readFileSync(new URL(new URL(route.request().url()).pathname.slice(1), artFolder)),
      }),
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    // Still pictures and contrast are checked without motion: content rising into view is
    // see-through for a moment. The motion itself is checked at the end.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setContent(document);
    await page.evaluate(() => globalThis.document.fonts.ready);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(answers.name);
    // The painting of the world and every cut-out loaded.
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...globalThis.document.images].every(
            (image) => image.complete && image.naturalWidth > 0,
          ),
        ),
      )
      .toBe(true);
    await expect(page.getByRole('navigation')).toBeVisible();
    if (id === 'blog' || id === 'portfolio') {
      const filter = page.getByLabel('Покажи категория');
      const visibleItems = page
        .locator('.t-columns')
        .filter({ has: filter })
        .locator('> .t-column:visible');
      await expect(visibleItems).toHaveCount(3);
      await filter.selectOption({ index: 1 });
      await expect(visibleItems).toHaveCount(1);
      await filter.selectOption({ index: 0 });
      await expect(visibleItems).toHaveCount(3);
    }
    if (id === 'event') {
      await expect(page.locator('time[data-countdown-at]')).toHaveText(/\d+ д · \d+ ч · \d+ мин/);
      await page.getByText('10:00 Откриване').click();
      await expect(page.getByText('Екипът на събитието')).toBeVisible();
    }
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

    // With motion: the plaque and the character come in once, and every part rises fully into view.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => window.scrollTo(0, 0));
    // The shop opens with a plain section; the five worlds open with a scene.
    if (id !== 'shop') {
      await expect(page.locator('.t-scene__plaque')).toBeVisible();
      await page.waitForTimeout(5000);
      await expect
        .poll(() =>
          page.evaluate(() =>
            [
              ...globalThis.document.querySelectorAll('.t-scene__plaque, .t-scene__character'),
            ].every((part) => getComputedStyle(part).opacity === '1'),
          ),
        )
        .toBe(true);
      await page.screenshot({ path: `../../.local/site-template-${id}-moving.png` });
    }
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
