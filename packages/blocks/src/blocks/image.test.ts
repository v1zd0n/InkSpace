import { describe, expect, it } from 'vitest';

import { checkA11y } from '../a11y.js';
import { newBlock, registry } from '../index.js';
import { fragmentProblems, pageWith, render } from '../testing.js';

const image = (props: Record<string, unknown>) => newBlock('image', { id: 'photo', props });

describe('image block', () => {
  it('renders a figure with the image and its caption', () => {
    expect(
      render(image({ src: '/media/klas.jpg', alt: 'Учениците пред музея', caption: 'Юни 2026' })),
    ).toBe(
      '<figure class="t-image b-photo"><img src="/media/klas.jpg" alt="Учениците пред музея" loading="lazy" decoding="async"><figcaption>Юни 2026</figcaption></figure>',
    );
  });

  it('renders valid HTML', async () => {
    expect(
      await fragmentProblems(render(image({ src: '/a.jpg', alt: 'Котка на прозореца' }))),
    ).toEqual([]);
  });

  it('gives a decorative image an empty alt, so screen readers skip it', () => {
    expect(render(image({ src: '/a.jpg', alt: 'нещо', decorative: true }))).toContain('alt=""');
  });

  it('escapes user text and refuses unsafe addresses', () => {
    const escaped = render(image({ src: '/a.jpg', alt: '"><script>alert(1)</script>' }));
    expect(escaped).toContain('alt="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"');
    expect(render(image({ src: 'javascript:alert(1)', alt: 'x' }))).toBe('');
  });

  it('shows a placeholder in the editor until an image is chosen, and nothing when published', () => {
    expect(render(image({}), 'editor')).toContain('Тук ще има снимка');
    expect(render(image({}))).toBe('');
  });

  it('reports a missing description and a missing image', () => {
    const issues = checkA11y(
      pageWith(newBlock('section', { id: 's', children: [image({})] })),
      registry,
    );
    expect(issues).toContainEqual({ ruleId: 'image-alt', blockId: 'photo', severity: 'error' });
    expect(issues).toContainEqual({ ruleId: 'image-src', blockId: 'photo', severity: 'warning' });
  });

  it('accepts a decorative image without a description', () => {
    const page = pageWith(
      newBlock('section', { id: 's', children: [image({ src: '/a.jpg', decorative: true })] }),
    );
    expect(checkA11y(page, registry).filter((issue) => issue.blockId === 'photo')).toEqual([]);
  });
});
