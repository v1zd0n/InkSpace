import { checkA11y, fonts, registry } from '@ssb/blocks';
import { createPage, validate } from '@ssb/schema';
import { describe, expect, it, vi } from 'vitest';

import { kits } from '../art/kits.js';
import { buildSite, capabilitiesOf, realAddress, realEmail, realPhone } from './build.js';
import { bulgarianForms, directionIds, directions, pickFont } from './directions.js';
import {
  fallbackSection,
  makeSite,
  patient,
  type SiteConceptData,
  type SiteModel,
  withOpening,
} from './maker.js';
import {
  checkPageWords,
  type Concept,
  conceptSchema,
  understandingSchema,
  withoutBlanks,
} from './plan.js';
import { applyRewrites, tasteIssues } from './taste.js';

/** WCAG contrast of two colours #rrggbb. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((start) => {
      const value = parseInt(hex.slice(start, start + 2), 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
}

const capabilities = capabilitiesOf(
  registry,
  fonts.map((font) => font.id),
);

const concept: Concept = conceptSchema.parse({
  world: { name: 'Нощният панаир', idea: 'Две вечери под гирляндите на стария град.' },
  direction: 'night-fair',
  pages: [
    {
      title: 'Начало',
      sections: [
        { key: 'nachalo', pattern: 'hero' },
        { key: 'lenta', pattern: 'band' },
        { key: 'programa', pattern: 'schedule' },
        { key: 'za-panaira', pattern: 'story' },
        { key: 'vaprosi', pattern: 'faq' },
        { key: 'kontakti', pattern: 'contact' },
      ],
    },
  ],
  art: {
    scene: 'A night fair in a small town square with a striped tent and festoon lights.',
    space: 'center',
    character: 'A friendly barn owl ticket-taker in a red cap.',
    props: ['A stack of paper tickets tied with string.'],
  },
});

const words = {
  sections: [
    {
      key: 'nachalo',
      content: {
        eyebrow: 'Капана · 7–8 ноември',
        title: 'Нощният панаир на Пловдив',
        accent: 'Пловдив',
        lead: 'Две вечери с музика, занаяти и улична храна под гирляндите.',
        cta: { label: 'Виж програмата', target: 'programa' },
      },
    },
    { key: 'lenta', content: { items: ['7–8 ноември', 'Капана', 'Вход свободен'] } },
    {
      key: 'programa',
      content: {
        eyebrow: 'Програмата',
        title: 'Как минават вечерите',
        accent: 'вечерите',
        items: [
          { time: 'Петък, 19:00', title: 'Откриване с духов оркестър' },
          { time: 'Събота, 12:00', title: 'Пазар на занаятите', text: 'В двора на къщата.' },
        ],
      },
    },
    {
      key: 'za-panaira',
      content: {
        eyebrow: 'Панаирът',
        title: 'Улиците се отварят за всички',
        paragraphs: ['Капана се събира около една маса.'],
        picture: 'prop1',
      },
    },
    {
      key: 'vaprosi',
      content: {
        eyebrow: 'Въпроси',
        title: 'Какво питат най-често',
        items: [
          { q: 'Има ли вход?', a: 'Не, панаирът е открит за всички.' },
          { q: 'Може ли с деца?', a: 'Да, има кът за рисуване.' },
        ],
      },
    },
    {
      key: 'kontakti',
      content: {
        eyebrow: 'Пишете ни',
        title: 'Искате щанд?',
        text: 'Пишете ни и ще ви върнем отговор.',
        form: true,
      },
    },
  ],
};

describe('the design directions', () => {
  it('keeps every text colour readable on the background (WCAG AA)', () => {
    for (const id of directionIds) {
      const { colors } = directions[id];
      for (const name of ['text', 'primary', 'secondary', 'accent'] as const)
        expect(contrast(colors[name], colors.background), `${id} ${name}`).toBeGreaterThanOrEqual(
          4.5,
        );
    }
  });

  it('gives a page two fonts that agree on the Bulgarian forms of the letters', () => {
    const now = new Set(fonts.map((font) => font.id));
    // Every font a direction names, as when the new fonts are in the studio.
    const later = new Set([
      ...now,
      ...directionIds.flatMap((id) => [
        ...directions[id].fonts.heading,
        ...directions[id].fonts.body,
      ]),
    ]);
    for (const id of directionIds) {
      for (const available of [now, later]) {
        const heading = pickFont(directions[id].fonts.heading, available);
        const body = pickFont(directions[id].fonts.body, available);
        expect(bulgarianForms.has(heading), `${id}: ${heading} and ${body}`).toBe(
          bulgarianForms.has(body),
        );
      }
    }
  });

  it('always ends its fonts with one the studio has, and paints in a style that exists', () => {
    const available = new Set(fonts.map((font) => font.id));
    for (const id of directionIds) {
      const direction = directions[id];
      expect(available.has(direction.fonts.heading.at(-1)!), id).toBe(true);
      expect(available.has(direction.fonts.body.at(-1)!), id).toBe(true);
      expect(kits[direction.kit]).toBeDefined();
    }
    expect(pickFont(['no-such-font', 'lora'], available)).toBe('lora');
  });
});

describe('the plan the model writes', () => {
  it('reads the brief and its questions', () => {
    const understanding = understandingSchema.parse({
      ready: false,
      brief: { name: 'Нощен панаир', kind: 'събитие' },
      questions: [{ id: 'kога', text: 'Кога е?', options: ['Петък', 'Събота'] }].map(
        (question) => ({
          ...question,
          id: 'koga',
        }),
      ),
    });
    expect(understanding.brief.facts).toEqual([]);
    expect(understanding.questions[0]?.options).toHaveLength(2);
  });

  it('keeps the sections whose words fit and drops the others', () => {
    const page = concept.pages[0]!;
    const broken = structuredClone(words);
    broken.sections[4]!.content = { title: 'Без въпроси' } as never;
    const { page: planned, problems } = checkPageWords(page, broken);
    expect(planned.sections.map((section) => section.key)).toEqual([
      'nachalo',
      'lenta',
      'programa',
      'za-panaira',
      'kontakti',
    ]);
    expect(problems[0]).toContain('vaprosi');
  });
});

describe('building the blocks of a site', () => {
  const planned = checkPageWords(concept.pages[0]!, words).page;
  const built = buildSite({
    brief: { name: 'Нощен панаир', kind: 'събитие', facts: [], contact: {} },
    concept,
    pages: [planned],
    direction: directions['night-fair'],
    capabilities,
    registry,
    year: 2026,
  });
  const page = createPage({ id: 'home', title: 'Начало', children: built.pages[0]!.blocks });

  it('gives a valid page with no accessibility errors', () => {
    expect(validate(page, registry).ok).toBe(true);
    expect(checkA11y(page, registry).filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(built.problems).toEqual([]);
  });

  it('opens with the scene (or a tall dark section where the studio has no scenes) and ends with the footer', () => {
    const types = page.root.children.map((block) => block.type);
    expect(types[0]).toBe('navigation');
    expect(types[1]).toBe(capabilities.scene ? 'scene' : 'section');
    expect(types.at(-1)).toBe('footer');
    expect(page.root.children[1]!.props.anchor).toBe('nachalo');
  });

  it('takes the colours and fonts of the direction, with fonts the studio has', () => {
    expect(built.tokens.colors).toEqual(directions['night-fair'].colors);
    const available = new Set(fonts.map((font) => font.id));
    expect(available.has(built.tokens.fonts!.heading!)).toBe(true);
  });

  it('leaves places for one big picture and up to three small ones', () => {
    expect(built.art[0]).toMatchObject({
      slot: 'scene',
      kind: 'scene',
      kit: 'cartoon',
      space: 'center',
    });
    expect(built.art.length).toBeLessThanOrEqual(4);
    expect(built.art.filter((slot) => slot.kind === 'scene')).toHaveLength(1);
  });

  it('leads the buttons to sections of the page', () => {
    const buttons: string[] = [];
    const visit = (block: {
      type: string;
      props: Record<string, unknown>;
      children: unknown[];
    }) => {
      if (block.type === 'button') buttons.push(String(block.props.href));
      block.children.forEach((child) => visit(child as never));
    };
    visit(page.root as never);
    expect(buttons).toEqual(['#programa']);
  });
});

describe('the taste check', () => {
  const planned = checkPageWords(concept.pages[0]!, words).page;

  it('finds what gives a text away as written by a machine or a template', () => {
    const page = structuredClone(planned);
    const hero = page.sections[0]!.content as { lead: string; cta?: { label: string } };
    hero.lead = 'Добре дошли на нашия сайт! Предлагаме индивидуален подход 🎉';
    hero.cta!.label = 'Научете повече';
    const reasons = tasteIssues([page]).map((issue) => `${issue.path}: ${issue.reason}`);
    expect(reasons).toContain('page 0/nachalo/lead: a welcome that says nothing');
    expect(reasons).toContain('page 0/nachalo/lead: a phrase every business uses');
    expect(reasons).toContain('page 0/nachalo/lead: emoji');
    expect(reasons).toContain('page 0/nachalo/cta/label: a button should say where it leads');
    expect(tasteIssues([planned])).toEqual([]);
  });

  it('puts the rewritten words only in the places it named', () => {
    const { pages, changed } = applyRewrites(
      [planned],
      { 'page 0/nachalo/lead': 'Две вечери под гирляндите.', 'page 0/nachalo/title': 'Друго' },
      new Set(['page 0/nachalo/lead']),
    );
    expect(changed).toBe(1);
    expect((pages[0]!.sections[0]!.content as { lead: string }).lead).toBe(
      'Две вечери под гирляндите.',
    );
    expect((pages[0]!.sections[0]!.content as { title: string }).title).toBe(
      'Нощният панаир на Пловдив',
    );
  });
});

describe('making a site in conversation', () => {
  const scripted = (
    answers: unknown[],
  ): SiteModel & { calls: { system: string; temperature?: number }[] } => {
    const calls: { system: string; temperature?: number }[] = [];
    return {
      calls,
      json: async ({ system, temperature }) => {
        calls.push({ system, ...(temperature !== undefined ? { temperature } : {}) });
        const answer = answers.shift();
        if (answer === undefined) throw new Error('no more answers');
        return answer;
      },
    };
  };

  it('asks up to three questions first when something essential is missing', async () => {
    const model = scripted([
      {
        ready: false,
        brief: { name: 'Панаир', kind: 'събитие' },
        questions: [
          { id: 'kade', text: 'Къде ще е панаирът?', options: ['В Капана', 'На площада'] },
        ],
      },
    ]);
    const result = await makeSite({
      conversation: [{ role: 'user', text: 'Искам сайт за панаир' }],
      language: 'bg',
      model,
      registry,
      capabilities,
    });
    expect(result.kind).toBe('questions');
    if (result.kind === 'questions')
      expect(result.questions[0]?.options).toEqual(['В Капана', 'На площада']);
    expect(model.calls).toHaveLength(1);
  });

  it('then finds the world, writes each page, checks its taste and builds a proposal', async () => {
    const phases: string[] = [];
    const concepts: SiteConceptData[] = [];
    const tasteless = structuredClone(words);
    (tasteless.sections[0]!.content as { lead: string }).lead = 'Добре дошли на нашия сайт.';
    const model = scripted([
      { ready: true, brief: { name: 'Нощен панаир', kind: 'събитие', place: 'Капана' } },
      concept,
      // Six sections are written three at a time: two answers for the page.
      tasteless,
      tasteless,
      { rewrites: { 'page 0/nachalo/lead': 'Две вечери под гирляндите на Капана.' } },
    ]);
    const result = await makeSite({
      conversation: [{ role: 'user', text: 'Направи ми сайт за нощния панаир в Капана' }],
      language: 'bg',
      model,
      registry,
      capabilities,
      onPhase: (phase) => phases.push(phase),
      onConcept: (found) => {
        // Before any word is written, so the studio can sketch the site meanwhile.
        expect(phases).toEqual(['brief', 'research', 'concept']);
        concepts.push(found);
      },
      year: 2026,
      id: () => 'site-1',
    });
    expect(phases).toEqual(['brief', 'research', 'concept', 'words', 'taste', 'build']);
    expect(concepts).toHaveLength(1);
    expect(concepts[0]).toMatchObject({
      name: 'Нощен панаир',
      direction: { id: 'night-fair' },
      landscape: { kind: 'fair', time: 'night', space: 'center' },
      tokens: { colors: directions['night-fair'].colors },
    });
    expect(concepts[0]!.pages[0]!.sections[0]).toEqual({ key: 'nachalo', pattern: 'hero' });
    if (result.kind === 'site') {
      expect(result.proposal.landscape).toEqual(concepts[0]!.landscape);
      expect(result.proposal.styles.map((style) => style.id)).toEqual([
        'retro-poster',
        'lantern-night',
      ]);
      expect(result.proposal.tokens).toEqual(concepts[0]!.tokens);
    }
    const wordCalls = model.calls.filter((call) => call.system.startsWith('Write the words'));
    expect(wordCalls).toHaveLength(2);
    expect(wordCalls[1]!.system).toContain('"key":"za-panaira"');
    expect(wordCalls[1]!.system).not.toContain('"key":"nachalo"');
    expect(model.calls[1]!.temperature).toBeGreaterThan(0);
    expect(result.kind).toBe('site');
    if (result.kind !== 'site') return;
    expect(result.proposal).toMatchObject({
      id: 'site-1',
      world: { name: 'Нощният панаир' },
      direction: { id: 'night-fair', name: 'Нощен панаир' },
      kit: { id: 'cartoon', name: 'Анимационен' },
    });
    expect(result.text).toContain('„Нощният панаир“');
    expect(JSON.stringify(result.proposal.pages)).toContain('Две вечери под гирляндите на Капана.');
    expect(JSON.stringify(result.proposal.pages)).not.toContain('Добре дошли');
  });
});

describe('a patient model', () => {
  it('waits and asks again while the free tier is busy, and gives up on other errors', async () => {
    const busy = Object.assign(new Error('drawing_quota'), { code: 'drawing_quota' });
    let calls = 0;
    const waits: number[] = [];
    const model = patient(
      {
        json: async () => {
          calls += 1;
          if (calls < 3) throw busy;
          return { ok: true };
        },
      },
      async (ms) => void waits.push(ms),
    );
    expect(await model.json({ system: '', user: '', maxTokens: 10 })).toEqual({ ok: true });
    expect(waits).toEqual([15_000, 25_000]);
    const broken = patient(
      { json: async () => Promise.reject(new Error('other')) },
      async () => undefined,
    );
    await expect(broken.json({ system: '', user: '', maxTokens: 10 })).rejects.toThrow('other');
  });
});

describe('what the model leaves blank or mixes up', () => {
  it('leaves out empty texts, buttons and lists before the words are checked', () => {
    expect(
      withoutBlanks({
        title: 'Хляб',
        eyebrow: '',
        cta2: { label: '', target: '' },
        items: ['', ' '],
      }),
    ).toEqual({ title: 'Хляб' });
    const page = { title: 'Начало', sections: [{ key: 'nachalo', pattern: 'hero' as const }] };
    const checked = checkPageWords(page, {
      sections: [
        {
          key: 'nachalo',
          content: {
            title: 'Хлябът на утрото',
            lead: 'От 6:30 всяка сутрин.',
            cta2: { label: '', target: '' },
          },
        },
      ],
    });
    expect(checked.problems).toEqual([]);
  });

  it('takes the first picture a story names, even from a list of choices', () => {
    const page = { title: 'X', sections: [{ key: 'story', pattern: 'story' as const }] };
    const checked = checkPageWords(page, {
      sections: [
        {
          key: 'story',
          content: { title: 'Как започнахме', paragraphs: ['Текст.'], picture: 'prop1|none' },
        },
      ],
    });
    expect((checked.page.sections[0]!.content as { picture: string }).picture).toBe('prop1');
  });

  it('keeps only real contact details', () => {
    expect(realEmail('Имейл')).toBeUndefined();
    expect(realEmail('zornitsa@primer.bg')).toBe('zornitsa@primer.bg');
    expect(realPhone('Телефон')).toBeUndefined();
    expect(realPhone('0888 123 456')).toBe('0888 123 456');
    expect(realAddress('Форма на сайта')).toBeUndefined();
    expect(realAddress('ул. Абаджийска 12, Пловдив')).toBe('ул. Абаджийска 12, Пловдив');
  });

  it('gives the home page its opening and keeps it out of the other pages', () => {
    const fixed = withOpening({
      ...concept,
      pages: [
        { title: 'Начало', sections: [{ key: 'za-nas', pattern: 'story' }] },
        {
          title: 'Меню',
          sections: [
            { key: 'menu', pattern: 'menu' },
            { key: 'x', pattern: 'hero' },
          ],
        },
      ],
    });
    expect(fixed.pages[0]!.sections.map((section) => section.pattern)).toEqual(['hero', 'story']);
    expect(fixed.pages[1]!.sections.map((section) => section.pattern)).toEqual(['menu']);
  });
});

describe('an opening that the model could not write', () => {
  it('is made from the brief, so the site is still made', async () => {
    const answers: unknown[] = [
      {
        ready: true,
        brief: {
          name: 'Зорница',
          kind: 'пекарна',
          place: 'Капана',
          offer: 'Хляб с квас всяка сутрин.',
        },
      },
      {
        ...concept,
        pages: [
          {
            title: 'Начало',
            sections: [
              { key: 'nachalo', pattern: 'hero' },
              { key: 'vaprosi', pattern: 'faq' },
            ],
          },
        ],
      },
      {
        sections: [
          { key: 'nachalo', content: { title: '' } },
          { key: 'vaprosi', content: words.sections[4]!.content },
        ],
      },
      {
        sections: [
          { key: 'nachalo', content: { lead: 'без заглавие' } },
          { key: 'vaprosi', content: words.sections[4]!.content },
        ],
      },
    ];
    const result = await makeSite({
      conversation: [{ role: 'user', text: 'Сайт за пекарна' }],
      language: 'bg',
      model: { json: async () => answers.shift() },
      registry,
      capabilities,
      wait: async () => undefined,
    });
    expect(result.kind).toBe('site');
    if (result.kind !== 'site') return;
    const opening = JSON.stringify(result.proposal.pages[0]!.blocks[1]);
    expect(opening).toContain('Зорница');
    expect(opening).toContain('Хляб с квас всяка сутрин.');
  });
});

describe('a page the model fails to write', () => {
  it('is asked again, and the site goes on without it rather than stopping', async () => {
    let attempts = 0;
    const answers: unknown[] = [
      { ready: true, brief: { name: 'Зорница', kind: 'пекарна' } },
      {
        ...concept,
        pages: [concept.pages[0]!, { title: 'Меню', sections: [{ key: 'menu', pattern: 'faq' }] }],
      },
    ];
    const model: SiteModel = {
      json: async ({ system }) => {
        if (!system.startsWith('Write the words')) return answers.shift();
        if (!system.includes('"Меню"')) return structuredClone(words);
        attempts += 1;
        throw Object.assign(new Error('cut off'), { code: 'drawing_invalid_art' });
      },
    };
    const result = await makeSite({
      conversation: [{ role: 'user', text: 'Сайт за пекарна' }],
      language: 'bg',
      model,
      registry,
      capabilities,
      wait: async () => undefined,
    });
    // The failed sections get one repair attempt.
    expect(attempts).toBe(2);
    expect(result.kind).toBe('site');
    if (result.kind === 'site')
      expect(result.proposal.pages.map((page) => page.title)).toEqual(['Начало']);
  });
});

describe('sections the model gets wrong', () => {
  it('repairs only the missing section', async () => {
    const asked: string[][] = [];
    const answers: unknown[] = [
      { ready: true, brief: { name: 'Нощен панаир', kind: 'събитие' } },
      concept,
    ];
    const model: SiteModel = {
      json: async ({ system }) => {
        if (!system.startsWith('Write the words')) return answers.shift() ?? { rewrites: {} };
        const list = JSON.parse(/The sections, in order: (.*)[.]$/m.exec(system)![1]!) as {
          key: string;
        }[];
        const keys = list.map((section) => section.key);
        asked.push(keys);
        // Together with other parts the questions come out wrong; alone they are right.
        return {
          sections: words.sections.filter(
            (section) =>
              keys.includes(section.key) && (section.key !== 'vaprosi' || keys.length === 1),
          ),
        };
      },
    };
    const result = await makeSite({
      conversation: [{ role: 'user', text: 'Сайт за панаир' }],
      language: 'bg',
      model,
      registry,
      capabilities,
      wait: async () => undefined,
    });
    expect(asked.at(-1)).toEqual(['vaprosi']);
    expect(result.kind).toBe('site');
    if (result.kind === 'site')
      expect(
        result.proposal.pages[0]!.blocks.some((block) => block.props.anchor === 'vaprosi'),
      ).toBe(true);
  });
});

describe('what the free model gets wrong', () => {
  it('mends a concept with a wrong style of pictures, direction or kind of section', () => {
    const mended = conceptSchema.parse({
      ...concept,
      direction: 'no-such-direction',
      kit: 'morning-street',
      pages: [
        {
          title: 'Начало',
          sections: [
            { key: 'nachalo', pattern: 'hero' },
            { key: 'galeria', pattern: 'gallery' },
            { key: 'kontakti', pattern: 'contact' },
          ],
        },
      ],
      art: { ...concept.art, space: 'top' },
    });
    expect(mended.direction).toBe('morning-street');
    expect(mended.kit).toBeUndefined();
    expect(mended.pages[0]!.sections.map((section) => section.key)).toEqual([
      'nachalo',
      'kontakti',
    ]);
    expect(mended.art.space).toBe('left');
  });

  it('makes from the brief what it could not write, so the site is still made', async () => {
    const answers: unknown[] = [
      {
        ready: true,
        brief: {
          name: 'Сила',
          kind: 'фитнес зала',
          place: 'София',
          offer: 'групови тренировки, личен треньор, сауна',
          facts: ['Отворено от 7:00'],
        },
      },
      {
        ...concept,
        pages: [
          {
            title: 'Начало',
            sections: [
              { key: 'nachalo', pattern: 'hero' },
              { key: 'za-nas', pattern: 'story' },
              { key: 'uslugi', pattern: 'services' },
              { key: 'vaprosi', pattern: 'faq' },
              { key: 'kontakti', pattern: 'contact' },
            ],
          },
        ],
      },
    ];
    const model: SiteModel = {
      json: async ({ system }) => {
        if (system.startsWith('Write the words'))
          throw Object.assign(new Error('cut off'), { code: 'drawing_invalid_art' });
        if (system.startsWith('Read the words') || answers.length === 0) return { rewrites: {} };
        return answers.shift();
      },
    };
    const result = await makeSite({
      conversation: [{ role: 'user', text: 'Сайт за фитнес зала' }],
      language: 'bg',
      model,
      registry,
      capabilities,
      wait: async () => undefined,
    });
    expect(result.kind).toBe('site');
    if (result.kind !== 'site') return;
    const page = JSON.stringify(result.proposal.pages[0]!.blocks);
    expect(page).toContain('Сила');
    expect(page).toContain('Групови тренировки');
    expect(page).toContain('Отворено от 7:00');
    expect(page).toContain('contact-form');
    // Questions cannot be made up from a brief: that part is left out.
    expect(page).not.toContain('"vaprosi"');
  });

  it('never makes up a part the brief has nothing for', () => {
    const brief = { name: 'Сила', kind: 'фитнес зала', facts: [], contact: {} };
    expect(fallbackSection('vaprosi', 'faq', brief, 'bg')).toBeNull();
    expect(fallbackSection('uslugi', 'services', brief, 'bg')).toBeNull();
    expect(fallbackSection('kontakti', 'contact', brief, 'en')?.content).toMatchObject({
      title: 'Contact',
      form: true,
    });
  });
});

describe('a brief and a concept in another shape', () => {
  it('reads lists as one text and leaves out questions it cannot use', () => {
    const understanding = understandingSchema.parse({
      ready: false,
      brief: { name: 'Сила', kind: 'фитнес зала', offer: ['сауна', 'личен треньор'], time: 7 },
      questions: [
        { id: 'kade', text: 'Къде сте?', options: ['София', 'Пловдив'] },
        { id: 'Bad Id', text: 'Кога?' },
      ],
    });
    expect(understanding.brief.offer).toBe('сауна, личен треньор');
    expect(understanding.brief.time).toBe('7');
    expect(understanding.questions.map((question) => question.id)).toEqual(['kade']);
  });

  it('asks once more, saying what did not fit, before it gives up', async () => {
    const users: string[] = [];
    const answers: unknown[] = [
      { ready: true, brief: { name: 'Зорница', kind: 'пекарна' } },
      { world: { name: 'Утринна фурна' } },
      concept,
    ];
    const result = await makeSite({
      conversation: [{ role: 'user', text: 'Сайт за пекарна' }],
      language: 'bg',
      model: {
        json: async ({ system, user }) => {
          users.push(user);
          if (system.startsWith('Write the words')) return structuredClone(words);
          if (answers.length === 0) return { rewrites: {} };
          return answers.shift();
        },
      },
      registry,
      capabilities,
      wait: async () => undefined,
    });
    expect(result.kind).toBe('site');
    expect(users[2]).toContain('Your last answer did not fit');
  });
});

describe('a brief without a name yet', () => {
  it('builds a sourced guide when the provider leaves the brief and sections blank', async () => {
    const research = vi.fn(async () => []);
    const result = await makeSite({
      conversation: [
        { role: 'user', text: 'Здравей' },
        { role: 'assistant', text: 'Как мога да помогна?' },
        { role: 'user', text: 'Искам сайт за забележителностите на Велико Търново' },
      ],
      language: 'bg',
      research,
      model: {
        json: async ({ system }) =>
          system.startsWith('You are the snail')
            ? { ready: false, brief: { name: '', kind: '', offer: '' } }
            : {},
      },
      registry,
      capabilities,
      wait: async () => undefined,
    });
    expect(research).toHaveBeenCalledWith('Велико Търново', 'bg');
    expect(result.kind).toBe('site');
    if (result.kind !== 'site') return;
    const blocks = result.proposal.pages[0]!.blocks;
    expect(blocks.map((block) => block.props.anchor)).toEqual(
      expect.arrayContaining(['fortresses', 'crafts', 'museums', 'walk', 'visit', 'site-sources']),
    );
    expect(JSON.stringify(blocks)).toContain('tickets.museumvt.com');
  });

  it('calls the site by what it is, while the snail asks for the name', () => {
    const understanding = understandingSchema.parse({
      ready: false,
      brief: { kind: 'ветеринарен кабинет', place: 'Бургас' },
      questions: [{ id: 'ime', text: 'Как се казва кабинетът?', options: ['Лапа', 'Вет+'] }],
    });
    expect(understanding.brief.name).toBe('Ветеринарен кабинет');
    expect(understanding.questions).toHaveLength(1);
  });
});
