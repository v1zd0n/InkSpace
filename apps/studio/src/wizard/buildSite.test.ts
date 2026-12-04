import { checkA11y, parseMenuLinks, registry, textFonts } from '@ssb/blocks';
import {
  applyOps,
  applySiteOps,
  type Block,
  createPage,
  defaultTokens,
  findBlock,
  validate,
  walk,
} from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { checkPairs, contrastLevel, presets } from '../editor/theme/themes';
import {
  artIds,
  blankTemplate,
  buildBlocks,
  defaultAnswers,
  isEmail,
  pageOperations,
  purposes,
  templateFor,
  templateIds,
  wizardTemplateIds,
  templates,
  templateTokens,
  themeOperation,
  type WizardAnswers,
  withArt,
  withPurpose,
} from './buildSite';
import manifest from './templates/art/manifest.json' with { type: 'json' };
import { templateArtUrls } from './templateArt';

const fallback = 'Няколко думи за сайта.';

function answersFor(purpose: WizardAnswers['purpose'], extra: Partial<WizardAnswers> = {}) {
  return {
    ...defaultAnswers(purpose),
    name: 'Пекарна „Слънце“',
    about: 'Печем хляб всяка сутрин от 1998 г.',
    email: 'hlyab@primer.bg',
    ...extra,
  };
}

const pageOf = (blocks: Block[]) => createPage({ id: 'home', title: 'Начало', children: blocks });

function texts(blocks: readonly Block[]): string {
  const all: string[] = [];
  for (const block of blocks) {
    walk(block, (child) => {
      for (const value of Object.values(child.props))
        if (typeof value === 'string') all.push(value);
    });
  }
  return all.join('\n');
}

describe('templates', () => {
  it('are valid pages with the optional sections declared by each template', () => {
    expect(Object.keys(templates)).toEqual([...wizardTemplateIds]);
    for (const template of Object.values(templates)) {
      const result = validate(pageOf(template.blocks), registry);
      expect(result.ok, result.ok ? template.id : JSON.stringify(result.issues)).toBe(true);
      const ids = template.blocks.map((block) => block.id);
      for (const section of template.sections) expect(ids).toContain(section);
    }
  });

  it('have a theme of their own that everyone can read, in fonts the studio has', () => {
    const known = new Set(textFonts.map((font) => font.id));
    for (const id of templateIds) {
      const tokens = templateTokens(id);
      expect(tokens, id).toBe(templates[id].theme);
      for (const { id: pair, check } of checkPairs(tokens))
        expect(contrastLevel(check), `${id}: ${pair}`).toBe('pass');
      expect(known.has(tokens.fonts.heading), tokens.fonts.heading).toBe(true);
      expect(known.has(tokens.fonts.body), tokens.fonts.body).toBe(true);
    }
    expect(templateTokens('blank')).toEqual(presets[blankTemplate.palette]);
  });

  it('open on a painted scene and take their pictures from the art made for them', () => {
    const made = new Set(manifest.images.map((image) => image.id));
    for (const id of templateIds) {
      const hero = templates[id].blocks.find((block) => block.id === 'hero');
      expect(hero, id).toMatchObject({ type: 'scene', props: { backdrop: `{{art:${id}-scene}}` } });
      const used = artIds(templates[id].blocks);
      expect(used.length, id).toBeGreaterThanOrEqual(3);
      for (const picture of used) {
        expect(made.has(picture), picture).toBe(true);
        expect(templateArtUrls[picture], picture).toBeTruthy();
      }
    }
  });

  it('write each handwritten word of a heading in the heading itself', () => {
    for (const template of Object.values(templates))
      for (const block of template.blocks)
        walk(block, (child) => {
          if (child.type !== 'heading' || !child.props.accent) return;
          expect(String(child.props.text)).toContain(String(child.props.accent));
          expect(child.props.accentStyle).toBeDefined();
        });
  });

  it('cover every purpose; a personal page uses the portfolio, a blank site none', () => {
    for (const purpose of purposes) expect(templateFor(purpose)).toBeDefined();
    expect(templateFor('personal')).toBe(templates.portfolio);
    expect(templateFor('blank')).toBe(blankTemplate);
    expect(blankTemplate.blocks).toEqual([]);
    expect(blankTemplate.sections).toEqual([]);
  });
});

describe('buildBlocks', () => {
  it('puts nothing on the page of a blank site, whatever was answered', () => {
    expect(buildBlocks(answersFor('blank'), fallback, 2026)).toEqual([]);
    expect(buildBlocks(answersFor('blank', { contact: true }), fallback, 2026)).toEqual([]);
  });

  it('fills in the name, the text and the year everywhere, with nothing left over', () => {
    for (const purpose of purposes) {
      const blocks = buildBlocks(answersFor(purpose), fallback, 2026);
      const all = texts(blocks);
      expect(all, purpose).not.toMatch(/{{\w+}}/);
      expect(all).toContain('Пекарна „Слънце“');
      expect(all).toContain('© 2026 Пекарна „Слънце“');
      expect(all).toContain('Печем хляб всяка сутрин');
    }
  });

  it('makes valid pages with one main heading and no accessibility errors', () => {
    for (const purpose of purposes) {
      const page = pageOf(buildBlocks(answersFor(purpose), fallback, 2026));
      expect(validate(page, registry), purpose).toMatchObject({ ok: true });
      const errors = checkA11y(page, registry).filter((issue) => issue.severity === 'error');
      expect(errors, purpose).toEqual([]);
      expect(checkA11y(page, registry).map((issue) => issue.ruleId)).not.toContain('page-one-h1');
    }
  });

  it('leaves out the sections people did not choose, and their menu links', () => {
    const blocks = buildBlocks(
      answersFor('business', { sections: ['services'], contact: false }),
      fallback,
    );
    expect(blocks.map((block) => block.id)).toEqual(['menu', 'hero', 'services', 'band', 'footer']);
    const menu = blocks[0]!;
    expect(parseMenuLinks(String(menu.props.links)).map((link) => link.label)).toEqual([
      'Начало',
      'Услуги',
    ]);
  });

  it('puts the photo with its description in the place of the painting at the top', () => {
    for (const id of templateIds) {
      const withPhoto = pageOf(
        buildBlocks(
          answersFor(id, { photo: { src: '/media/maria.jpg', alt: 'Мария пред театъра' } }),
          fallback,
        ),
      );
      const hero = findBlock(withPhoto, 'hero')?.block;
      expect(hero?.props).toMatchObject({
        backdrop: '/media/maria.jpg',
        backdropAlt: 'Мария пред театъра',
      });
      // The painted character belongs to the painting, not to a photo.
      expect(hero?.props.character).toBeUndefined();

      // Without a photo the painting of the template stays, as decoration.
      const withoutPhoto = pageOf(buildBlocks(answersFor(id), fallback));
      expect(findBlock(withoutPhoto, 'hero')?.block.props).toMatchObject({
        backdrop: `{{art:${id}-scene}}`,
      });
      expect(findBlock(withoutPhoto, 'hero')?.block.props.backdropAlt).toBeUndefined();
    }
  });

  it('counts the chapters again when parts are left out', () => {
    const eyebrows = (blocks: Block[]) => {
      const all: string[] = [];
      for (const block of blocks)
        walk(block, (child) => {
          if (typeof child.props.eyebrow === 'string' && /^[0-9]/.test(child.props.eyebrow))
            all.push(child.props.eyebrow);
        });
      return all;
    };
    expect(eyebrows(buildBlocks(answersFor('event'), fallback))).toEqual([
      '01 · Програма',
      '02 · Място',
      '03 · Въпроси',
      '04 · Контакти',
    ]);
    expect(eyebrows(buildBlocks(answersFor('event', { sections: ['faq'] }), fallback))).toEqual([
      '01 · Въпроси',
      '02 · Контакти',
    ]);
  });

  it('gives the pictures their addresses, and leaves out a sticker whose picture is missing', () => {
    const blocks = buildBlocks(answersFor('event'), fallback);
    expect(artIds(blocks)).toEqual(['event-scene', 'event-owl', 'event-tickets']);
    const placed = pageOf(withArt(blocks, (id) => `/media/${id}.webp`));
    expect(findBlock(placed, 'hero')?.block.props).toMatchObject({
      backdrop: '/media/event-scene.webp',
      character: '/media/event-owl.webp',
    });
    expect(findBlock(placed, 'faq-owl')?.block.props.src).toBe('/media/event-owl.webp');
    expect(texts(placed.root.children)).not.toContain('{{art:');
    expect(validate(placed, registry)).toMatchObject({ ok: true });

    const without = pageOf(withArt(blocks, (id) => (id === 'event-owl' ? undefined : `/${id}`)));
    expect(findBlock(without, 'faq-owl')).toBeUndefined();
    expect(findBlock(without, 'hero')?.block.props.character).toBeUndefined();
    expect(findBlock(without, 'programme-tickets')?.block.props.src).toBe('/event-tickets');
    expect(validate(without, registry)).toMatchObject({ ok: true });
  });

  it('keeps every internal menu link and call to action connected for every section choice', () => {
    for (const id of wizardTemplateIds) {
      const optional = templates[id].sections;
      for (let mask = 0; mask < 2 ** optional.length; mask++) {
        for (const contact of [false, true]) {
          const sections = optional.filter((_, index) => mask & (1 << index));
          const blocks = buildBlocks(answersFor(id, { sections, contact }), fallback);
          const anchors = new Set(['#main']);
          const links: string[] = [];
          for (const block of blocks)
            walk(block, (child) => {
              if (child.props.anchor) anchors.add(`#${String(child.props.anchor)}`);
              if (child.type === 'navigation')
                links.push(...parseMenuLinks(String(child.props.links)).map((link) => link.href));
              if (child.type === 'button') links.push(String(child.props.href));
            });
          for (const link of links) {
            if (link.startsWith('#'))
              expect(
                anchors.has(link),
                `${id}: ${link} with ${sections.join(',')}, contact=${contact}`,
              ).toBe(true);
          }
          expect(validate(pageOf(blocks), registry).ok, id).toBe(true);
        }
      }
    }
  });

  it('writes the answers about the kind of site into the template, after its own words or instead', () => {
    const briefs: Partial<Record<WizardAnswers['purpose'], Record<string, string>>> = {
      blog: { audience: 'За съседите', topics: 'Град, Хора, Храна', firstPost: 'За моста' },
      portfolio: { practice: 'Илюстратор', work: 'Три книги', contact: 'По имейл' },
      business: { services: 'Хляб и баници', proof: 'От 1998 г.', action: 'Поръчайте' },
      organisation: { cause: 'Чисти улици', outcome: 'Сто дървета', participation: 'Елате' },
      event: { dates: '7 ноември', venue: 'Капана', registration: 'Запишете се' },
      shop: { brand: 'Керамика на ръка' },
    };
    for (const [purpose, brief] of Object.entries(briefs)) {
      const all = texts(
        buildBlocks(answersFor(purpose as WizardAnswers['purpose'], { brief }), fallback),
      );
      for (const value of Object.values(brief)) expect(all, purpose).toContain(value.split(',')[0]);
    }
    const hero = findBlock(
      pageOf(buildBlocks(answersFor('blog', { brief: briefs.blog! }), fallback)),
      'hero-text',
    );
    expect(hero?.block.props.text).toBe('Печем хляб всяка сутрин от 1998 г.\n\nЗа съседите');
  });

  it('counts down to an event under its painted opening', () => {
    const start = '2031-06-05T10:00:00+03:00';
    const page = pageOf(buildBlocks(answersFor('event', { brief: { start } }), fallback));
    const section = page.root.children.find((block) => block.type === 'section');
    expect(section?.props.startsAt).toBe(start);
    expect(validate(page, registry)).toMatchObject({ ok: true });
  });

  it('puts the photo of a shop in its place, or leaves the place out', () => {
    const photo = { src: '/media/vaza.jpg', alt: 'Ваза на рафт' };
    const shown = pageOf(buildBlocks(answersFor('shop', { photo }), fallback));
    expect(findBlock(shown, 'photo')?.block.props).toMatchObject(photo);
    expect(findBlock(pageOf(buildBlocks(answersFor('shop'), fallback)), 'photo')).toBeUndefined();
  });

  it('uses a neutral sentence when nothing was written about the site', () => {
    expect(texts(buildBlocks(answersFor('event', { about: '  ' }), fallback))).toContain(fallback);
  });

  it('gives the same page for the same answers, and marks the blocks as made by the wizard', () => {
    const first = buildBlocks(answersFor('organisation'), fallback, 2026);
    expect(buildBlocks(answersFor('organisation'), fallback, 2026)).toEqual(first);
    expect(first[1]!.meta).toEqual({ source: 'wizard' });
    // The template itself is never changed.
    expect(texts(templates.organisation.blocks)).toContain('{{name}}');
  });
});

describe('operations and answers', () => {
  it('put the blocks on the empty home page and set the theme of the template', () => {
    const page = pageOf([]);
    const blocks = buildBlocks(answersFor('blog'), fallback);
    const { page: next } = applyOps(page, pageOperations(page, blocks));
    expect(next.root.children.map((block) => block.id)).toEqual(blocks.map((block) => block.id));
    expect(applySiteOps(defaultTokens, [themeOperation(answersFor('blog'))]).tokens).toEqual(
      templates.blog.theme,
    );
    // A blank site has no template: the palette.
    expect(
      applySiteOps(defaultTokens, [themeOperation({ ...answersFor('blank'), palette: 'calm' })])
        .tokens,
    ).toEqual(presets.calm);
  });

  it('take the palette and sections of a new purpose, and keep the rest', () => {
    const answers = { ...defaultAnswers('blog'), name: 'Мария' };
    const changed = withPurpose(answers, 'business');
    expect(changed).toMatchObject({
      purpose: 'business',
      name: 'Мария',
      sections: templates.business.sections,
    });
    expect(withPurpose(changed, 'business')).toBe(changed);
  });

  it('check an email address loosely', () => {
    expect(isEmail('hlyab@primer.bg')).toBe(true);
    expect(isEmail(' a@b.co ')).toBe(true);
    expect(isEmail('hlyab@primer')).toBe(false);
    expect(isEmail('без имейл')).toBe(false);
  });
});
