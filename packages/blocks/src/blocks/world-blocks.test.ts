import { defaultTokens } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { checkA11y } from '../a11y.js';
import { atmosphereCss, atmosphereHtml, atmospheres } from '../atmosphere.js';
import { generateCss } from '../css.js';
import { edgeClass, edgeCss, edges } from '../edges.js';
import { newBlock, parseMarquee, registry } from '../index.js';
import { documentProblems, fragmentProblems, pageWith, render, renderSite } from '../testing.js';

const title = (text = 'Нощният панаир', level = 1) =>
  newBlock('heading', { id: 'h', props: { text, level } });

const scene = (props: Record<string, unknown> = {}, children = [title()]) =>
  newBlock('scene', {
    id: 'start',
    props: { backdrop: '/media/panair.webp', label: 'Начало', ...props },
    children,
  });

describe('scene block', () => {
  it('lays the painting, the air and the layers behind a plaque with the words', () => {
    const html = render(
      scene({
        midground: '/media/shatri.webp',
        foreground: '/media/trева.webp',
        character: '/media/buhal.webp',
        plaque: 'marquee',
        composition: 'center',
        atmosphere: 'sparkles',
      }),
    );
    expect(html).toContain(
      '<section class="t-scene b-start t-scene--center t-scene--screen t-scene--plaque-marquee t-scene--focus-center t-scene--on-dark t-motion t-scene--parallax" aria-label="Начало">',
    );
    expect(html).toContain(
      '<img class="t-scene__backdrop" src="/media/panair.webp" alt="" fetchpriority="high" decoding="async">',
    );
    expect(html).toContain('<span class="t-atmo t-atmo--sparkles" aria-hidden="true"></span>');
    expect(html).toContain(
      'class="t-scene__layer t-scene__layer--mid" src="/media/shatri.webp" alt=""',
    );
    expect(html).toContain(
      '<div class="t-scene__plaque"><h1 class="t-heading b-h">Нощният панаир</h1></div>',
    );
    expect(html).toContain('<img class="t-scene__character" src="/media/buhal.webp" alt=""');
    // The words come before the character, so they are read first.
    expect(html.indexOf('t-scene__plaque')).toBeLessThan(html.indexOf('t-scene__character'));
  });

  it('renders valid HTML, also as the start of a whole page', async () => {
    expect(await fragmentProblems(render(scene({ character: '/media/buhal.webp' })))).toEqual([]);
    const page = pageWith(
      scene(),
      newBlock('section', { id: 's', children: [title('Програма', 2)] }),
    );
    expect(await documentProblems(renderSite(page))).toEqual([]);
  });

  it('describes the painting only when it is given words', () => {
    expect(render(scene({ backdropAlt: 'Площад с шатра <нощем>' }))).toContain(
      'alt="Площад с шатра &lt;нощем&gt;"',
    );
  });

  it('drops pictures with unsafe addresses and paints a sky without a painting', () => {
    const html = render(scene({ backdrop: 'javascript:alert(1)', character: 'javascript:x' }));
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('t-scene__backdrop');
    expect(html).toContain('t-scene--sky');
  });

  it('keeps still in the editor: no motion, no parallax', () => {
    const html = render(scene({ atmosphere: 'snow' }), 'editor');
    expect(html).not.toContain('t-motion');
    expect(html).not.toContain('t-scene--parallax');
    expect(html).toContain('data-block-id="start"');
  });

  it('puts light words on the dark plaques only', () => {
    expect(render(scene({ plaque: 'glass' }))).toContain('t-scene--on-dark');
    expect(render(scene({ plaque: 'none' }))).toContain('t-scene--on-dark');
    expect(render(scene({ plaque: 'paper' }))).not.toContain('t-scene--on-dark');
    expect(render(scene({ plaque: 'sign' }))).not.toContain('t-scene--on-dark');
  });

  it('asks for a heading, and may open a page', () => {
    const issues = checkA11y(pageWith(scene({}, [])), registry);
    expect(issues).toContainEqual({
      ruleId: 'scene-heading',
      blockId: 'start',
      severity: 'warning',
    });
    expect(checkA11y(pageWith(scene()), registry).map((issue) => issue.ruleId)).not.toContain(
      'scene-heading',
    );
    expect(registry.canContain('page', 'scene')).toBe(true);
    expect(registry.canContain('section', 'scene')).toBe(false);
    expect(registry.canContain('scene', 'heading')).toBe(true);
    expect(registry.canContain('scene', 'contact-form')).toBe(false);
  });
});

describe('the air of a scene or a section', () => {
  it('is an empty element hidden from screen readers, or nothing', () => {
    expect(atmosphereHtml('fireflies')).toBe(
      '<span class="t-atmo t-atmo--fireflies" aria-hidden="true"></span>',
    );
    expect(atmosphereHtml('none')).toBe('');
    expect(atmosphereHtml(undefined)).toBe('');
  });

  it('has a field of particles for every kind, moving only for people who did not ask for less', () => {
    for (const kind of atmospheres.filter((kind) => kind !== 'none')) {
      expect(atmosphereCss).toContain(`:where(.t-atmo--${kind})::before { background-image:`);
      expect(atmosphereCss).toContain(`:where(.t-motion .t-atmo--${kind})::before { animation:`);
    }
    const motion = atmosphereCss.indexOf(
      '@media screen and (prefers-reduced-motion: no-preference)',
    );
    expect(motion).toBeGreaterThan(0);
    expect(atmosphereCss.indexOf('animation:')).toBeGreaterThan(motion);
  });
});

describe('edges', () => {
  it('cuts each edge out of the bottom of its part with a mask of its own', () => {
    expect(edgeClass('wave')).toBe('t-edge t-edge--wave');
    expect(edgeClass('none')).toBe('');
    for (const edge of edges.filter((edge) => edge !== 'none')) {
      expect(edgeCss).toContain(`:where(.t-edge--${edge}) { -webkit-mask:`);
    }
    // The pictures of the shapes are written into the CSS safely: no bare brackets inside.
    const shapes = [...edgeCss.matchAll(/data:image\/svg\+xml,([^"]*)"\)/g)].map(
      (match) => match[1],
    );
    expect(shapes).toHaveLength(2 * (edges.length - 1));
    for (const shape of shapes) expect(shape).not.toMatch(/[<>]/);
  });
});

describe('section looks', () => {
  const section = (props: Record<string, unknown>, mode: 'editor' | 'publish' = 'publish') =>
    render(newBlock('section', { id: 's', props, children: [title('Програма', 2)] }), mode);

  it('adds an edge, a surface and air', () => {
    const html = section({ edge: 'torn', texture: 'paper', atmosphere: 'petals' });
    expect(html).toContain(
      'class="t-section b-s t-edge t-edge--torn t-section--texture-paper t-section--air t-motion"',
    );
    expect(html).toContain('<span class="t-atmo t-atmo--petals" aria-hidden="true"></span>');
    expect(section({ atmosphere: 'petals' }, 'editor')).not.toContain('t-motion');
  });

  it('gives a plain part with an edge the page colour, so its edge is seen over the next part', () => {
    const css = String(registry.get('section')?.css);
    const plain = css.indexOf(
      ':where(.t-section.t-edge) { background-color: var(--color-background); }',
    );
    expect(plain).toBeGreaterThan(-1);
    // The tones come after it and keep their own colour.
    expect(css.indexOf(':where(.t-section--soft)')).toBeGreaterThan(plain);
    expect(css.indexOf(':where(.t-section--dark)')).toBeGreaterThan(plain);
  });

  it('stays as it was without them', () => {
    expect(section({})).toBe(
      '<section class="t-section b-s"><h2 class="t-heading b-h">Програма</h2></section>',
    );
  });
});

describe('sticker block', () => {
  const sticker = (props: Record<string, unknown>, mode: 'editor' | 'publish' = 'publish') =>
    render(newBlock('sticker', { id: 'owl', props: { src: '/media/buhal.webp', ...props } }), mode);

  it('lets the card it peeks over keep to its words instead of filling the column', () => {
    expect(registry.get('sticker')?.css).toContain(
      ':where(.t-sticker--peek + .t-card) { height: auto; }',
    );
    // Both rules weigh nothing, so the sticker's must come after the card's to win.
    const order = registry.all().map((definition) => definition.type);
    expect(order.indexOf('sticker')).toBeGreaterThan(order.indexOf('card'));
  });

  it('shows a cut-out as decoration by default, in its pose, size and place', async () => {
    const html = sticker({ pose: 'peek', size: 'l', align: 'right', motion: 'pop' });
    expect(html).toBe(
      '<div class="t-sticker b-owl t-sticker--peek t-sticker--l t-sticker--right t-sticker--pop"><img src="/media/buhal.webp" alt="" loading="lazy" decoding="async"></div>',
    );
    expect(await fragmentProblems(html)).toEqual([]);
    expect(sticker({ motion: 'float' }, 'editor')).not.toContain('t-sticker--float');
  });

  it('is described when it is not decoration, and must be', () => {
    expect(sticker({ decorative: false, alt: 'Бухал с <билет>' })).toContain(
      'alt="Бухал с &lt;билет&gt;"',
    );
    const page = pageWith(
      newBlock('section', {
        id: 's',
        children: [newBlock('sticker', { id: 'x', props: { src: '/a.webp', decorative: false } })],
      }),
    );
    expect(checkA11y(page, registry)).toContainEqual({
      ruleId: 'sticker-alt',
      blockId: 'x',
      severity: 'error',
    });
  });

  it('is left out of the site without a picture, and shows a place for one in the editor', () => {
    expect(sticker({ src: '' })).toBe('');
    expect(sticker({ src: 'javascript:alert(1)' }, 'editor')).toContain('t-sticker--empty');
  });
});

describe('marquee block', () => {
  const band = (props: Record<string, unknown>, mode: 'editor' | 'publish' = 'publish') =>
    render(newBlock('marquee', { id: 'band', props }), mode);

  it('reads one short line per item', () => {
    expect(parseMarquee(' 7–8 ноември \n\nВход свободен\n ')).toEqual([
      '7–8 ноември',
      'Вход свободен',
    ]);
  });

  it('says the words once and hides the band that repeats them', async () => {
    const html = band({ text: 'Шатри\nМузика <на живо>', tone: 'dark', tilt: true });
    expect(html).toContain(
      '<ul class="visually-hidden"><li>Шатри</li><li>Музика &lt;на живо&gt;</li></ul>',
    );
    expect(html).toContain('<div class="t-marquee__band" aria-hidden="true">');
    expect(html).toContain('class="t-marquee b-band t-marquee--dark t-marquee--tilt t-motion"');
    expect(html.match(/<span>Шатри<\/span>/g)?.length).toBeGreaterThanOrEqual(12);
    expect(await fragmentProblems(html)).toEqual([]);
  });

  it('stands still in the editor, and may stand between sections', () => {
    expect(band({ text: 'А' }, 'editor')).not.toContain('t-motion');
    expect(registry.canContain('page', 'marquee')).toBe(true);
    expect(registry.canContain('section', 'marquee')).toBe(true);
  });
});

describe('card looks', () => {
  const card = (look?: string) =>
    render(
      newBlock('card', {
        id: 'c',
        props: { variant: 'raised', ...(look ? { look } : {}) },
        children: [title('Билет', 3)],
      }),
    );

  it('makes a card an object of the world, and leaves an ordinary card as it was', () => {
    expect(card('ticket')).toContain('class="t-card b-c t-card--raised t-card--ticket"');
    expect(card('none')).toContain('class="t-card b-c t-card--raised"');
    expect(card()).toBe(
      '<div class="t-card b-c t-card--raised"><h3 class="t-heading b-h">Билет</h3></div>',
    );
  });
});

describe('the stylesheet of a page with a world', () => {
  it('never lets anything move on and on by itself (WCAG 2.2.2)', () => {
    const css = generateCss(pageWith(scene()), { tokens: defaultTokens, registry });
    expect(css).not.toMatch(/\binfinite\b/);
  });

  it('never lets a band or an edge scroll the page sideways', () => {
    expect(registry.get('page')?.css).toContain('overflow-x: clip');
  });
});
