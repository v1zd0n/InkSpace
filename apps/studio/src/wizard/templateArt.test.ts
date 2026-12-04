import { beforeEach, describe, expect, it } from 'vitest';

import { defaultAnswers, templateIds } from './buildSite';
import { queueTemplateArt, readTemplateArt, templateArtFile } from './templateArt';

describe('the pictures of a new site', () => {
  beforeEach(() => sessionStorage.clear());

  it('are not queued for a template that brings its own', () => {
    for (const id of templateIds) {
      queueTemplateArt('p1', 'home', { ...defaultAnswers(id), name: 'Сайт' });
      expect(readTemplateArt('p1'), id).toBeNull();
    }
  });

  it('are queued for a template without pictures', () => {
    queueTemplateArt('p1', 'home', { ...defaultAnswers('shop'), name: 'Тихи форми' });
    const request = readTemplateArt('p1');
    expect(request?.homeId).toBe('home');
    expect(request?.slots[0]).toMatchObject({ slot: 'scene', blockId: 'hero', prop: 'image' });
    expect(request?.slots[0]?.subject).toContain('Тихи форми');
  });

  it('cannot be copied when there is no such picture', async () => {
    await expect(templateArtFile('missing')).rejects.toThrow(/no template picture/);
  });
});
