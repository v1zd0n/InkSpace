import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import { rewriteDescription } from '../api/describe';
import { login } from '../api/auth';
import { describePage } from '../editor/describe/describePage';
import { i18n } from '../i18n';
import { demoAccount } from './db';
import { naturalWording } from './describe';

const t = i18n.t.bind(i18n);

describe('the stand-in rewrite of a description', () => {
  it('keeps the facts in the same order and gives every part its own paragraph', () => {
    const plain = describePage(fixtures.blogHome, 'bg', t, 'detailed');
    const rewritten = naturalWording(plain, 'bg');
    const paragraphs = rewritten.split('\n\n');
    expect(paragraphs).toHaveLength(4);
    expect(paragraphs[0]).toBe(
      '„Блогът на Мария“ се състои от 3 части: секция „Начало“, секция „Последни статии“ и долна част „© 2026 Мария Петрова“. Общо на страницата има 5 заглавия, 4 текста, 1 снимка и 5 бутона. Главното заглавие гласи „Блогът на Мария“.',
    );
    expect(paragraphs[1]).toMatch(
      /^Първата част е секция „Начало“\. Започва с главно заглавие „Блогът на Мария“, а след това текст/,
    );
    expect(paragraphs[3]).toBe(
      'Третата част е долна част „© 2026 Мария Петрова“. Там има само бутон „Пишете ми“ за имейл.',
    );
  });

  it('says "със" before "с" and "з", and speaks English', () => {
    expect(naturalWording('Част 1 от 1: секция. В нея първо има снимка, после текст.', 'bg')).toBe(
      'Първата част е секция. Започва със снимка, а след това текст.',
    );
    expect(naturalWording('Част 9 от 9: секция. В нея още няма нищо.', 'bg')).toBe(
      'Част 9 е секция. Тя още е празна.',
    );
    expect(
      naturalWording(
        'The page “Blog” has 1 part: a section. Part 1 of 1: a section. It starts with the text “Hi”, then a decorative image.',
        'en',
      ),
    ).toBe(
      '“Blog” is made of 1 part: a section.\n\nThe first part is a section. It opens with the text “Hi”, followed by a decorative image.',
    );
  });

  it('answers through the API for a logged-in owner of the project', async () => {
    const request = { language: 'bg', level: 'summary' } as const;
    await expect(
      rewriteDescription('demo-blog', { ...request, text: 'Страницата „А“ е празна.' }),
    ).rejects.toMatchObject({ status: 401 });
    await login({ email: demoAccount.email, password: demoAccount.password });
    expect(
      await rewriteDescription('demo-blog', {
        text: 'Страницата „А“ има 1 част: секция. На нея има 1 текст.',
        language: 'bg',
        level: 'summary',
      }),
    ).toBe('„А“ се състои от 1 част: секция. Общо на страницата има 1 текст.');
    await expect(rewriteDescription('missing', { ...request, text: 'x' })).rejects.toMatchObject({
      status: 404,
    });
    await expect(rewriteDescription('demo-blog', { ...request, text: ' ' })).rejects.toMatchObject({
      status: 400,
    });
  });
});
