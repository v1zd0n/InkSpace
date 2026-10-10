import { type Block, createBlock, createPage, defaultTokens, type Page } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { baseCss, generateCss, styleDeclarations, tokenCss } from './css.js';
import { registry } from './index.js';

function pageWith(...children: Block[]): Page {
  return createPage({ id: 'home', title: 'Начало', children });
}

describe('tokenCss', () => {
  it('turns every token into a CSS custom property', () => {
    const css = tokenCss(defaultTokens);
    expect(css).toContain('--color-primary: #1d4ed8;');
    expect(css).toContain('--color-background: #ffffff;');
    expect(css).toContain('--font-heading: system-ui');
    expect(css).toContain('--space-1: 0.25rem;');
    expect(css).toContain('--space-10: 6rem;');
    expect(css).toContain('--radius-md: 8px;');
    expect(css).toContain('--text-3xl:');
  });

  it('refuses tokens that do not match the format', () => {
    const tokens = {
      ...defaultTokens,
      colors: { ...defaultTokens.colors, text: 'red; } body { display: none' },
    };
    expect(() => tokenCss(tokens)).toThrow();
  });
});

describe('styleDeclarations', () => {
  it('maps style values to CSS, tokens to custom properties', () => {
    expect(
      styleDeclarations({
        color: 'token:text',
        backgroundColor: '#fdf6e3',
        fontFamily: 'token:heading',
        fontSize: 'xl',
        fontWeight: 'bold',
        textAlign: 'center',
        padding: 'token:space-6',
        paddingBlock: 'token:space-8',
        paddingInline: 'token:space-4',
        gap: 'token:space-3',
        borderRadius: 'token:radius-lg',
        maxWidth: 'narrow',
        span: 4,
      }),
    ).toEqual([
      'color: var(--color-text)',
      'background-color: #fdf6e3',
      'font-family: var(--font-heading)',
      'font-size: var(--text-xl)',
      'font-weight: 700',
      'text-align: center',
      'padding: var(--space-6)',
      'padding-block: var(--space-8)',
      'padding-inline: var(--space-4)',
      'gap: var(--space-3)',
      'border-radius: var(--radius-lg)',
      'max-width: 40rem',
      'margin-inline: auto',
      'grid-column: span 4',
    ]);
  });
});

describe('generateCss', () => {
  const page = pageWith(
    createBlock('section', {
      id: 'hero',
      style: { base: { padding: 'token:space-8' }, mobile: { padding: 'token:space-4' } },
      children: [
        createBlock('heading', {
          id: 'title',
          props: { text: 'Здравей', level: 1 },
          style: { base: { textAlign: 'center' }, tablet: { textAlign: 'left' } },
        }),
      ],
    }),
  );
  const css = generateCss(page, { tokens: defaultTokens, registry });

  it('starts with the token variables and the base styles', () => {
    expect(css.indexOf(':root')).toBe(0);
    expect(css).toContain('.skip-link');
    expect(css).toContain('prefers-reduced-motion');
  });

  it('gives element defaults zero specificity, so block type styles always win', () => {
    // A plain `a { color }` made the text of primary buttons invisible (blue on blue).
    for (const selector of ['a', 'p', 'img', 'h1, h2, h3, h4, h5, h6']) {
      expect(baseCss).toContain(`:where(${selector}) {`);
      const lines = baseCss.split('\n');
      expect(lines.some((line) => line.startsWith(`${selector} {`))).toBe(false);
    }
    expect(css.indexOf(':where(a)')).toBeLessThan(css.indexOf(':where(.t-button--primary)'));
  });

  it('includes the styles of every block type, with zero specificity', () => {
    expect(css).toContain(':where(.t-columns)');
    expect(css).not.toMatch(/^\.t-/m);
  });

  it('writes each block style for its breakpoint, smaller screens later', () => {
    const base = css.indexOf('.b-title { text-align: center; }');
    const tablet = css.indexOf('@media (max-width: 1024px)');
    const tabletRule = css.indexOf('.b-title { text-align: left; }');
    // The columns block's own CSS also has a phone media query; look after the tablet rules.
    const mobile = css.indexOf('@media (max-width: 600px)', tabletRule);
    const mobileRule = css.indexOf('.b-hero { padding: var(--space-4); }');
    expect(base).toBeGreaterThan(0);
    expect(tablet).toBeGreaterThan(base);
    expect(tabletRule).toBeGreaterThan(tablet);
    expect(mobile).toBeGreaterThan(tabletRule);
    expect(mobileRule).toBeGreaterThan(mobile);
  });

  it('hides blocks only in the range of their breakpoint', () => {
    const hidden = pageWith(
      createBlock('spacer', { id: 'gap', style: { mobile: { hidden: true } } }),
      createBlock('spacer', {
        id: 'wide',
        style: { base: { hidden: true }, mobile: { hidden: false } },
      }),
    );
    const out = generateCss(hidden, { tokens: defaultTokens, registry });
    expect(out).toContain('@media (min-width: 1025px) {\n  .b-wide { display: none; }\n}');
    expect(out).toContain(
      '@media (min-width: 601px) and (max-width: 1024px) {\n  .b-wide { display: none; }\n}',
    );
    // On phones only "gap" is hidden; "wide" is shown again.
    expect(out).toContain('@media (max-width: 600px) {\n  .b-gap { display: none; }\n}');
  });

  it('keeps column spans for desktop and tablet, and stacks columns on phones by default', () => {
    const columns = pageWith(
      createBlock('columns', {
        id: 'cols',
        children: [
          createBlock('column', { id: 'left', style: { base: { span: 8 }, tablet: { span: 6 } } }),
          createBlock('column', { id: 'right', style: { base: { span: 4 }, mobile: { span: 6 } } }),
        ],
      }),
    );
    const out = generateCss(columns, { tokens: defaultTokens, registry });
    expect(out).toContain(
      '@media (min-width: 601px) {\n  .b-left { grid-column: span 8; }\n  .b-right { grid-column: span 4; }\n}',
    );
    expect(out).toContain(
      '@media (min-width: 601px) and (max-width: 1024px) {\n  .b-left { grid-column: span 6; }\n}',
    );
    expect(out).toContain('@media (max-width: 600px) {\n  .b-right { grid-column: span 6; }\n}');
    expect(out).toContain(':where(.t-columns > .t-column)');
  });

  it('gives no styles to blocks whose id is not safe in a selector', () => {
    const unsafeId = pageWith(
      createBlock('spacer', { id: 'x{}</style>', style: { base: { padding: 'token:space-2' } } }),
    );
    expect(generateCss(unsafeId, { tokens: defaultTokens, registry })).not.toContain('</style>');
  });

  it('leaves out style values that are not allowed', () => {
    const unsafe = pageWith(
      createBlock('spacer', {
        id: 'bad',
        style: { base: { color: 'red; } body { display: none' } as never },
      }),
    );
    const out = generateCss(unsafe, { tokens: defaultTokens, registry });
    expect(out).not.toContain('body { display: none');
    expect(out).not.toContain('.b-bad');
  });

  it('gives the same CSS for the same page', () => {
    expect(generateCss(page, { tokens: defaultTokens, registry })).toBe(css);
  });
});
