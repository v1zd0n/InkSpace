import { checkA11y, parseMenuLinks, registry } from '@ssb/blocks';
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

import { presets } from '../editor/theme/themes';
import {
  blankTemplate,
  buildBlocks,
  defaultAnswers,
  isEmail,
  pageOperations,
  paletteOperation,
  purposes,
  templateFor,
  wizardTemplateIds,
  templates,
  type WizardAnswers,
  withPurpose,
} from './buildSite';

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
    expect(blocks.map((block) => block.id)).toEqual(['menu', 'hero', 'services', 'footer']);
    const menu = blocks[0]!;
    expect(parseMenuLinks(String(menu.props.links)).map((link) => link.label)).toEqual([
      'Начало',
      'Услуги',
    ]);
  });

  it('puts the photo with its description at the top, or no photo at all', () => {
    const withPhoto = buildBlocks(
      answersFor('blog', { photo: { src: '/media/maria.jpg', alt: 'Мария пред театъра' } }),
      fallback,
    );
    const photo = findBlock(pageOf(withPhoto), 'photo')?.block;
    expect(photo?.props).toMatchObject({ src: '/media/maria.jpg', alt: 'Мария пред театъра' });
    expect(findBlock(pageOf(buildBlocks(answersFor('blog'), fallback)), 'photo')).toBeUndefined();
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
  it('put the blocks on the empty home page and set the palette', () => {
    const page = pageOf([]);
    const blocks = buildBlocks(answersFor('blog'), fallback);
    const { page: next } = applyOps(page, pageOperations(page, blocks));
    expect(next.root.children.map((block) => block.id)).toEqual(blocks.map((block) => block.id));
    expect(applySiteOps(defaultTokens, [paletteOperation('calm')]).tokens).toEqual(presets.calm);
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
