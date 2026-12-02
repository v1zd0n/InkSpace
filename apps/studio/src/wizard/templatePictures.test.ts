import { describe, expect, it } from 'vitest';

import { buildBlocks, defaultAnswers, type WizardAnswers } from './buildSite';
import { keepTemplatePainting, takeTemplatePainting, templateArtSlots } from './templatePictures';

const site = { name: 'Колелото', about: 'Велосипеден панаир в Пловдив.' };
const answersFor = (purpose: WizardAnswers['purpose'], extra: Partial<WizardAnswers> = {}) => ({
  ...defaultAnswers(purpose),
  ...site,
  ...extra,
});

describe('the pictures of a ready-made site, painted again for it', () => {
  it('are the scene first, then each cut-out once with the other places it stands', () => {
    const slots = templateArtSlots(buildBlocks(answersFor('event'), 'x'), site);
    expect(slots.map((slot) => [slot.slot, slot.blockId, slot.prop, slot.kind])).toEqual([
      ['scene', 'hero', 'backdrop', 'scene'],
      ['character', 'hero', 'character', 'cutout'],
      ['prop1', 'programme-tickets', 'src', 'cutout'],
    ]);
    // The owl of the opening stands again beside the questions: one picture, two places.
    expect(slots[1]!.more).toEqual([{ blockId: 'faq-owl', prop: 'src' }]);
    expect(slots[0]).toMatchObject({
      page: 0,
      kit: 'cartoon',
      space: 'center',
      palette: 'deep navy, coral red, warm gold and cream',
      adapt: site,
    });
    expect(slots[0]!.subject).toMatch(/night fair/);
  });

  it('leave out what the site does not have: a part left out, or a photo at the top', () => {
    const withoutQuestions = templateArtSlots(
      buildBlocks(answersFor('event', { sections: ['programme', 'place'] }), 'x'),
      site,
    );
    expect(withoutQuestions[1]!.more).toBeUndefined();

    const withPhoto = templateArtSlots(
      buildBlocks(answersFor('event', { photo: { src: '/media/a.jpg', alt: 'Площадът' } }), 'x'),
      site,
    );
    expect(withPhoto.map((slot) => [slot.slot, slot.blockId])).toEqual([
      ['character', 'faq-owl'],
      ['prop1', 'programme-tickets'],
    ]);
    expect(templateArtSlots(buildBlocks(answersFor('blank'), 'x'), site)).toEqual([]);
  });

  it('name the character and the objects of every template', () => {
    for (const purpose of ['blog', 'portfolio', 'business', 'organisation'] as const) {
      const slots = templateArtSlots(buildBlocks(answersFor(purpose), 'x'), site);
      expect(slots[0]?.slot, purpose).toBe('scene');
      expect(slots.length, purpose).toBe(3);
      expect(new Set(slots.map((slot) => slot.slot)).size, purpose).toBe(3);
    }
  });

  it('are kept for the new site until its editor opens, and taken once', () => {
    const slots = templateArtSlots(buildBlocks(answersFor('business'), 'x'), site);
    keepTemplatePainting('p1', slots);
    expect(takeTemplatePainting('p2')).toBeNull();
    keepTemplatePainting('p1', slots);
    expect(takeTemplatePainting('p1')).toEqual(slots);
    expect(takeTemplatePainting('p1')).toBeNull();
  });
});
