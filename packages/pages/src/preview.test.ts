import { createBlock, createPage, defaultTokens } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { projectPreview } from './preview.js';

const section = (...children: ReturnType<typeof createBlock>[]) =>
  createBlock('section', { children });

describe('projectPreview', () => {
  it('draws the home page part by part, in the colours of the theme', () => {
    const home = createPage({
      id: 'home',
      title: 'Начало',
      children: [
        createBlock('navigation'),
        section(createBlock('heading', { props: { text: 'Пекарна', level: 1 } })),
        createBlock('spacer'),
        section(createBlock('text')),
        createBlock('columns', { children: [createBlock('column'), createBlock('column')] }),
        section(createBlock('gallery')),
        section(createBlock('contact-form')),
        createBlock('footer'),
      ],
    });
    expect(projectPreview(defaultTokens, home)).toEqual({
      colours: { background: '#ffffff', text: '#1a1d21', primary: '#1d4ed8' },
      blocks: ['navigation', 'hero', 'text', 'columns', 'picture', 'form'],
    });
  });

  it('calls only the first part after the menu a banner, and leaves empty parts out', () => {
    const home = createPage({
      id: 'home',
      title: 'Начало',
      children: [
        section(),
        section(createBlock('text'), createBlock('button')),
        section(createBlock('heading', { props: { level: 1 } })),
        createBlock('divider'),
        createBlock('footer'),
      ],
    });
    expect(projectPreview(defaultTokens, home).blocks).toEqual(['hero', 'text', 'footer']);
  });

  it('counts a drawing beside words as a picture', () => {
    const home = createPage({
      id: 'home',
      title: 'Начало',
      children: [
        section(createBlock('text')),
        section(createBlock('text'), createBlock('illustration')),
      ],
    });
    expect(projectPreview(defaultTokens, home).blocks).toEqual(['text', 'picture']);
  });

  it('sees a painted scene as the banner, and a cut-out beside words as a picture', () => {
    const scene = createBlock('scene', {
      children: [createBlock('heading', { props: { text: 'Панаирът', level: 1 } })],
    });
    const home = createPage({
      id: 'home',
      title: 'Начало',
      children: [scene, section(createBlock('text'), createBlock('sticker'))],
    });
    expect(projectPreview(defaultTokens, home).blocks).toEqual(['hero', 'picture']);
  });

  it('has no parts without a home page', () => {
    expect(projectPreview(defaultTokens, null).blocks).toEqual([]);
  });
});
