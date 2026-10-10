import { describe, expect, it } from 'vitest';

import { a11yMessage, checkA11y } from './a11y.js';
import { newBlock, registry } from './index.js';
import { pageWith } from './testing.js';

const h1 = (id: string) => newBlock('heading', { id, props: { text: 'Заглавие', level: 1 } });

describe('checkA11y', () => {
  it('finds nothing on a page that follows the rules', () => {
    const page = pageWith(
      newBlock('section', {
        id: 'hero',
        children: [
          h1('title'),
          newBlock('text', { id: 'intro', props: { text: 'Здравейте!' } }),
          newBlock('image', { id: 'photo', props: { src: '/a.jpg', alt: 'Портрет на Мария' } }),
          newBlock('button', { id: 'cta', props: { label: 'Свържи се с мен', href: '#kontakt' } }),
        ],
      }),
    );
    expect(checkA11y(page, registry)).toEqual([]);
  });

  it('wants exactly one main heading on a page', () => {
    const none = pageWith(newBlock('section', { id: 's' }));
    const two = pageWith(newBlock('section', { id: 's', children: [h1('a'), h1('b')] }));
    expect(checkA11y(none, registry)).toContainEqual({
      ruleId: 'page-one-h1',
      blockId: 'root',
      severity: 'warning',
      params: { count: 0 },
    });
    expect(checkA11y(two, registry)).toContainEqual({
      ruleId: 'page-one-h1',
      blockId: 'root',
      severity: 'warning',
      params: { count: 2 },
    });
  });

  it('skips blocks of unknown types and blocks with invalid props', () => {
    const page = pageWith(
      newBlock('section', {
        id: 's',
        children: [h1('title'), { id: 'x', type: 'carousel', props: {}, style: {}, children: [] }],
      }),
    );
    expect(checkA11y(page, registry)).toEqual([]);
  });
});

describe('a11yMessage', () => {
  it('explains an issue in Bulgarian or English with its params', () => {
    const issue = {
      ruleId: 'heading-order',
      blockId: 'h',
      severity: 'warning' as const,
      params: { expected: 2, actual: 4 },
    };
    expect(a11yMessage(issue, 'bg')).toBe(
      'Заглавието е ниво 4. Използвайте ниво 2 или по-малко, за да не се пропуска ниво.',
    );
    expect(a11yMessage(issue, 'en')).toBe(
      'This heading is level 4. Use level 2 or lower so no level is skipped.',
    );
  });

  it('falls back to the rule id for unknown rules', () => {
    expect(a11yMessage({ ruleId: 'custom', blockId: 'x', severity: 'warning' }, 'bg')).toBe(
      'custom',
    );
  });
});
