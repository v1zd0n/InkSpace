import { describe, expect, it } from 'vitest';

import { interactionsFor } from './interactions.js';

describe('the script of a page', () => {
  it('is there only for what needs it', () => {
    expect(interactionsFor('<section class="t-section"></section>')).toBe('');
    for (const part of ['data-countdown-at', 'data-collection-filter', 't-scene--parallax'])
      expect(interactionsFor(`<p class="${part}"></p>`), part).toContain('<script>');
  });

  it('moves a scene after the mouse only where there is one, and not with less motion', () => {
    const script = interactionsFor('<section class="t-scene--parallax"></section>');
    expect(script).toContain('(pointer: fine)');
    expect(script).toContain('prefers-reduced-motion: reduce');
    // It is a whole script: it parses.
    const code = script.replace(/<\/?script>/g, '');
    expect(() => new Function(code)).not.toThrow();
  });
});
