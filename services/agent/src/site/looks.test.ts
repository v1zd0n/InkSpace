import { checkA11y, fonts, illustrationIds, registry } from '@ssb/blocks';
import { type Block, createPage, validate, walk } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { buildSite, capabilitiesOf } from './build.js';
import { directionIds, directions } from './directions.js';
import {
  directionLand,
  directionNeighbours,
  directionTokens,
  otherStyles,
  patternDrawings,
} from './looks.js';
import { type Concept, conceptSchema, type PlannedPage } from './plan.js';

const available = new Set(fonts.map((font) => font.id));
const capabilities = capabilitiesOf(registry, [...available]);

describe('what comes with a direction', () => {
  it('has a land, and two other directions to show the site in', () => {
    for (const id of directionIds) {
      expect(directionLand[id], id).toBeTruthy();
      expect(new Set([id, ...directionNeighbours[id]]).size, id).toBe(3);
    }
  });

  it('offers each other style with its whole theme, named in the language of the site', () => {
    const styles = otherStyles(directions['morning-street'], available, 'bg');
    expect(styles.map((style) => style.id)).toEqual(['ceramic', 'retro-poster']);
    expect(styles[0]!.name).toBe(directions.ceramic.name.bg);
    expect(styles[0]!.tokens).toEqual(directionTokens(directions.ceramic, available));
  });

  it('draws only drawings the studio has', () => {
    for (const drawing of Object.values(patternDrawings))
      expect(illustrationIds).toContain(drawing);
  });

  it('leaves a land the model made up to the direction', () => {
    const concept = {
      world: { name: 'Утро', idea: 'Улица по изгрев.' },
      direction: 'morning-street',
      pages: [{ title: 'Начало', sections: [{ key: 'nachalo', pattern: 'hero' }] }],
      art: { scene: 'A quiet street at dawn.' },
    };
    expect(conceptSchema.parse({ ...concept, land: { kind: 'moon', time: 'noon' } }).land).toBe(
      undefined,
    );
    expect(conceptSchema.parse({ ...concept, land: { kind: 'sea', time: 'dawn' } }).land).toEqual({
      kind: 'sea',
      time: 'dawn',
    });
  });
});

describe('a site in a world', () => {
  const concept = conceptSchema.parse({
    world: { name: 'Утринна улица', idea: 'Улицата се събужда с хляба.' },
    direction: 'morning-street',
    pages: [{ title: 'Начало', sections: [{ key: 'nachalo', pattern: 'hero' }] }],
    art: {
      scene: 'A cobbled street at dawn with a bakery window.',
      space: 'left',
      character: 'A ginger cat sitting upright.',
      props: ['A basket of bread.'],
    },
  }) as Concept;
  const page: PlannedPage = {
    title: 'Начало',
    sections: [
      { key: 'nachalo', pattern: 'hero', content: { title: 'Слънце', lead: 'Хляб от 6:30.' } },
      { key: 'lenta', pattern: 'band', content: { items: ['Хляб', 'Баници', 'Козунаци'] } },
      {
        key: 'istoria',
        pattern: 'story',
        content: { title: 'Откъде идваме', paragraphs: ['Печем от 1998 г.'], picture: 'prop1' },
      },
      {
        key: 'vaprosi',
        pattern: 'faq',
        content: {
          title: 'Въпроси',
          items: [
            { q: 'Кога отваряте?', a: 'В 6:30.' },
            { q: 'Има ли паркинг?', a: 'На площада.' },
          ],
        },
      },
      {
        key: 'kontakti',
        pattern: 'contact',
        content: { title: 'Елате', text: 'На ъгъла сме.', form: true },
      },
    ],
  } as unknown as PlannedPage;
  const built = buildSite({
    brief: { name: 'Слънце', kind: 'пекарна', facts: [], contact: {} },
    concept,
    pages: [page],
    direction: directions['morning-street'],
    capabilities,
    registry,
    year: 2026,
  });
  const all: Block[] = [];
  for (const block of built.pages[0]!.blocks) walk(block, (child) => void all.push(child));

  it('is made of the scene, the band, the cut-outs and the drawings', () => {
    const types = new Set(all.map((block) => block.type));
    for (const type of ['scene', 'marquee', 'sticker', 'illustration'])
      expect(types, type).toContain(type);
    const drawings = all.filter((block) => block.type === 'illustration');
    expect(drawings.map((block) => block.props.art)).toEqual(['notebook']);
  });

  it('shows its character once more where people are asked to come', () => {
    const character = built.art.find((slot) => slot.slot === 'character');
    expect(character?.more).toHaveLength(1);
    const again = all.find((block) => block.id === character?.more?.[0]?.blockId);
    expect(again).toMatchObject({ type: 'sticker', props: { decorative: true, motion: 'float' } });
    expect(built.art.map((slot) => slot.slot)).toEqual(['scene', 'character', 'prop1']);
  });

  it('is a valid page without accessibility errors', () => {
    const home = createPage({ id: 'home', title: 'Начало', children: built.pages[0]!.blocks });
    expect(validate(home, registry).ok).toBe(true);
    expect(checkA11y(home, registry).filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(built.problems).toEqual([]);
    expect(built.tokens).toEqual(directionTokens(directions['morning-street'], available));
  });
});
