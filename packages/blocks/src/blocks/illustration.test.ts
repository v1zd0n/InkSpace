import { describe, expect, it } from 'vitest';

import { checkA11y } from '../a11y.js';
import { illustrationIds, illustrationSvg, newBlock, registry } from '../index.js';
import { fragmentProblems, pageWith, render } from '../testing.js';

const drawing = (props: Record<string, unknown> = {}) =>
  newBlock('illustration', { id: 'art', props: { art: 'coffee', ...props } });

describe('a drawing', () => {
  it('draws every picture of the set as valid, inline SVG hidden from screen readers', async () => {
    for (const id of illustrationIds) {
      const svg = illustrationSvg(id);
      expect(svg).toMatch(/^<svg class="t-art" viewBox="0 0 320 240" aria-hidden="true"/);
      // Strokes are drawn in one after another: each knows its turn.
      expect(svg).toContain('pathLength="1" style="--d:0"');
      expect(await fragmentProblems(`<div>${svg}</div>`)).toEqual([]);
    }
  });

  it('is decoration by default, and says what it shows when it is not', () => {
    expect(render(drawing())).toMatch(
      /^<div class="t-illustration b-art t-illustration--scroll"><svg [^>]*aria-hidden="true"/,
    );
    const meaningful = render(drawing({ decorative: false, alt: 'Чаша „кафе“ & <пара>' }));
    expect(meaningful).toContain('role="img" aria-label="Чаша „кафе“ &amp; &lt;пара&gt;"');
    expect(meaningful).not.toContain('aria-hidden');
  });

  it('moves as chosen, but never while the page is edited', () => {
    expect(render(drawing({ motion: 'appear' }))).toContain(
      'class="t-illustration b-art t-illustration--appear"',
    );
    expect(render(drawing({ motion: 'none' }))).toContain('class="t-illustration b-art"');
    expect(render(drawing({ motion: 'appear' }), 'editor')).toContain(
      'class="t-illustration b-art" data-block-id="art"',
    );
  });

  it('keeps every motion for people who did not ask for less, and short', () => {
    const css = registry.get('illustration')?.css ?? '';
    const motion = css.slice(css.indexOf('prefers-reduced-motion: no-preference'));
    expect(motion).toContain('@keyframes t-art-draw');
    expect(css.indexOf('@keyframes t-art-draw')).toBeGreaterThan(
      css.indexOf('prefers-reduced-motion: no-preference'),
    );
    // Played twice, each part has stopped within five seconds (WCAG 2.2.2).
    const played = [...css.matchAll(/t-art-\w+ (\d+(?:\.\d+)?)s ease-in-out (\d+(?:\.\d+)?)s 2/g)];
    expect(played).toHaveLength(5);
    for (const [, duration, delay] of played) {
      expect(Number(delay) + 2 * Number(duration)).toBeLessThan(5);
    }
    expect(css).not.toContain('infinite');
  });

  it('asks for a description only when it is more than decoration', () => {
    const issues = (props: Record<string, unknown>) =>
      checkA11y(pageWith(drawing(props)), registry).map((issue) => issue.ruleId);
    expect(issues({ decorative: false, alt: ' ' })).toContain('illustration-alt');
    expect(issues({ decorative: false, alt: 'Чаша' })).not.toContain('illustration-alt');
    expect(issues({})).not.toContain('illustration-alt');
  });

  it('can only name a picture of the set', () => {
    expect(
      registry.get('illustration')?.props.safeParse({ ...drawing().props, art: '<script>' })
        .success,
    ).toBe(false);
  });
});

describe('a section that rises into view', () => {
  it('rises only when asked, and not while the page is edited', () => {
    const section = newBlock('section', { id: 's', props: { motion: 'rise' } });
    expect(render(section)).toBe('<section class="t-section b-s t-section--rise"></section>');
    expect(render(section, 'editor')).toBe(
      '<section class="t-section b-s" data-block-id="s" data-block-type="section"></section>',
    );
    expect(render(newBlock('section', { id: 's' }))).toBe(
      '<section class="t-section b-s"></section>',
    );
  });
});
