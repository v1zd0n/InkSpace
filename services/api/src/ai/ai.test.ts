import { newBlock } from '@ssb/blocks';
import { describe, expect, it } from 'vitest';

import { addProjectMember } from '../projects/members.js';
import { createProject, registerUser, type TestUser, useTestApp } from '../test/helpers.js';
import {
  type AiHelper,
  naturalWording,
  standInAltText,
  standInHelper,
  standInPunctuation,
} from './standIn.js';

const image = 'data:image/png;base64,iVBORw0KGgo=';

describe('the stand-in rules', () => {
  it('words a page description more naturally, a paragraph per part, facts kept', () => {
    const text =
      'Страницата „Начало“ има 2 части: меню и секция. Главното заглавие е „Роза“. ' +
      'Част 1 от 2: меню. Част 2 от 2: секция. В нея първо има заглавие, после текст.';
    expect(naturalWording(text, 'bg')).toBe(
      '„Начало“ се състои от 2 части: меню и секция. Главното заглавие гласи „Роза“.\n\n' +
        'Първата част е меню.\n\n' +
        'Втората част е секция. Започва със заглавие, а след това текст.',
    );
    expect(naturalWording('The page “Home” has 1 part: a menu. Part 1 of 1: menu.', 'en')).toBe(
      '“Home” is made of 1 part: a menu.\n\nThe first part is menu.',
    );
  });

  it('puts capitals and a full stop into dictated text, keeping the words', () => {
    expect(standInPunctuation('  днес изпекохме хляб , утре   торти ? да')).toBe(
      'Днес изпекохме хляб, утре торти? Да.',
    );
    expect(standInPunctuation('Готово!')).toBe('Готово!');
  });

  it("starts a picture's description from the post's title or what a painting shows", () => {
    expect(standInAltText('Нов хляб\nТекст около снимката', 'bg')).toBe('Снимка към „Нов хляб“');
    expect(standInAltText('', 'en')).toBe('A picture');
    expect(standInAltText('Рисунка. На нея: 2 звезди. Цветове: жълто.', 'bg')).toBe(
      'Рисунка с 2 звезди в цветове жълто',
    );
  });

  it('improves a draft with the rules and says why, in the asked language', async () => {
    const draft = [
      newBlock('section', {
        id: 'top',
        children: [newBlock('text', { id: 't', props: { text: 'Добре дошли' } })],
      }),
      newBlock('section', {
        id: 'end',
        children: [newBlock('text', { id: 'c', props: { text: '© Роза' } })],
      }),
    ];
    const helper = standInHelper();
    expect(helper.kind).toBe('stand-in');
    const { blocks, notes } = await helper.improveSketch({ image, draft, language: 'bg' });
    expect(blocks.at(-1)?.type).toBe('footer');
    expect(blocks[0]?.children[0]?.type).toBe('heading');
    expect(notes).toContain(
      'Последната част, само с текст и бутони, е долната част на страницата.',
    );
    const english = await helper.improveSketch({ image, draft: [], language: 'en' });
    expect(english).toEqual({
      blocks: [],
      notes: ['The draft follows the rules of a page; I suggest no changes.'],
    });
  });
});

describe('AI helper endpoints', () => {
  const context = useTestApp();

  async function site() {
    const owner = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Цветарница');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    return { owner, viewer, base: `/api/projects/${project.id}` };
  }

  const post = (user: TestUser, url: string, payload: object) =>
    context.app.inject({ method: 'POST', url, cookies: user.cookies, payload });

  it('rewrites a page description for everybody on the team', async () => {
    const { viewer, base } = await site();
    const response = await post(viewer, `${base}/assistant/describe`, {
      text: 'Страницата „Начало“ има 1 част: меню. Част 1 от 1: меню.',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      text: '„Начало“ се състои от 1 част: меню.\n\nПървата част е меню.',
    });
    const empty = await post(viewer, `${base}/assistant/describe`, { text: '  ' });
    expect(empty.statusCode).toBe(400);
  });

  it('improves a drafted page for editors; the draft must be blocks', async () => {
    const { owner, viewer, base } = await site();
    const draft = [
      newBlock('section', {
        children: [newBlock('heading', { props: { text: 'Роза', level: 2 } })],
      }),
    ];
    const payload = { image, draft, blocks: [{ type: 'section' }], language: 'bg' };
    const improved = await post(owner, `${base}/sketch/improve`, payload);
    expect(improved.statusCode).toBe(200);
    expect(improved.json()).toMatchObject({
      notes: ['Страницата има едно главно заглавие: първото.'],
    });
    expect(improved.json().blocks[0].children[0].props.level).toBe(1);
    expect((await post(viewer, `${base}/sketch/improve`, payload)).statusCode).toBe(403);
    for (const bad of [
      { ...payload, image: 'https://example.com/x.png' },
      { ...payload, draft: [{ nonsense: true }] },
      { ...payload, blocks: [] },
    ]) {
      expect((await post(owner, `${base}/sketch/improve`, bad)).statusCode).toBe(400);
    }
  });

  it('suggests alt text and cleans dictated text for editors', async () => {
    const { owner, viewer, base } = await site();
    const alt = await post(owner, `${base}/assistant/alt-text`, {
      image: '/media/x.webp',
      context: 'Пролетни букети',
    });
    expect(alt.json()).toEqual({ alt: 'Снимка към „Пролетни букети“' });
    const clean = await post(owner, `${base}/assistant/clean-text`, {
      text: 'здравейте , как сте',
    });
    expect(clean.json()).toEqual({ text: 'Здравейте, как сте.' });
    expect((await post(viewer, `${base}/assistant/clean-text`, { text: 'а' })).statusCode).toBe(
      403,
    );
    const stranger = await registerUser(context.app);
    expect((await post(stranger, `${base}/assistant/clean-text`, { text: 'а' })).statusCode).toBe(
      404,
    );
  });
});

describe('AI helpers that fail', () => {
  const broken: AiHelper = {
    kind: 'model',
    rewriteDescription: () => Promise.reject(new Error('quota')),
    improveSketch: () => Promise.reject(new Error('quota')),
    altText: () => Promise.reject(new Error('quota')),
    cleanText: () => Promise.reject(new Error('quota')),
  };
  const context = useTestApp({ ai: broken });

  it('answer 503, so the studio keeps what it had', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Цветарница');
    const base = `/api/projects/${project.id}`;
    const describe = await context.app.inject({
      method: 'POST',
      url: `${base}/assistant/describe`,
      cookies: owner.cookies,
      payload: { text: 'Страницата' },
    });
    expect(describe.statusCode).toBe(503);
    expect(describe.json()).toMatchObject({ code: 'assistant_unavailable' });
    const improve = await context.app.inject({
      method: 'POST',
      url: `${base}/sketch/improve`,
      cookies: owner.cookies,
      payload: { image, draft: [], blocks: [{ type: 'section' }] },
    });
    expect(improve.json()).toMatchObject({ code: 'ai_unavailable' });
  });
});
