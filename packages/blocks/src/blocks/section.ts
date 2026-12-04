import { z } from 'zod';

import { atmosphereHtml, atmospheres } from '../atmosphere.js';
import { defineBlock } from '../defineBlock.js';
import { edgeClass, edgeCss, edges } from '../edges.js';

/**
 * Colours of a section that need no picking: the page's own background, a soft tint of the main
 * colour, the main colour, or the text colour as a dark band. The tokens keep every pair
 * readable (text and main colour have at least 4.5:1 against the background), and links and
 * buttons inside take the right colours with them.
 */
export const sectionTones = ['plain', 'soft', 'brand', 'dark'] as const;
export const sectionOverlays = ['none', 'dark', 'light'] as const;
export const sectionHeights = ['auto', 'tall', 'screen'] as const;
/** How the content comes in while scrolling: as it is, or rising softly into place. */
export const sectionMotions = ['none', 'rise'] as const;
/** A surface under the content: film grain, paper fibres, dots or a fine grid. */
export const sectionTextures = ['none', 'grain', 'paper', 'dots', 'grid'] as const;

const noise = (frequency: number, opacity: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${opacity} 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`,
  )}")`;

export default defineBlock({
  type: 'section',
  category: 'structure',
  props: z.object({
    label: z.string().max(80).optional().describe('label'),
    tone: z.enum(sectionTones).optional().describe('tone'),
    image: z.string().max(2048).optional().describe('image').meta({ control: 'image' }),
    overlay: z.enum(sectionOverlays).optional().describe('overlay'),
    height: z.enum(sectionHeights).optional().describe('height'),
    entrance: z.enum(['lift', 'pan', 'scale']).optional().describe('entrance'),
    startsAt: z.iso.datetime({ offset: true }).optional().describe('startsAt'),
    motion: z.enum(sectionMotions).optional().describe('motion'),
    edge: z.enum(edges).optional().describe('edge'),
    texture: z.enum(sectionTextures).optional().describe('texture'),
    atmosphere: z.enum(atmospheres).optional().describe('atmosphere'),
    drawing: z
      .string()
      .max(2048)
      .optional()
      .describe('drawing')
      .meta({ control: 'image', group: 'advanced' }),
    anchor: z
      .string()
      .max(40)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      // "main" is the id of the page's main content.
      .refine((value) => value !== 'main')
      .optional()
      .describe('anchor')
      .meta({ group: 'advanced' }),
  }),
  defaults: {},
  allowedChildren: ['@content', 'columns', 'spacer'],
  styles: [
    'backgroundColor',
    'color',
    'textAlign',
    'paddingBlock',
    'paddingInline',
    'maxWidth',
    'hidden',
  ],
  render: (block, ctx) => {
    const { label, anchor } = block.props;
    const tone = block.props.tone ?? 'plain';
    const height = block.props.height ?? 'auto';
    // Nothing moves while the page is edited.
    const motion = ctx.mode === 'editor' ? 'none' : (block.props.motion ?? 'none');
    const src = block.props.image?.trim() ? ctx.url(block.props.image.trim()) : null;
    const overlay = src ? (block.props.overlay ?? 'dark') : 'none';
    const texture = block.props.texture ?? 'none';
    const air = atmosphereHtml(block.props.atmosphere);
    const id = anchor ? ` id="${ctx.esc(anchor)}"` : '';
    // A named section becomes a region landmark that screen reader users can jump to.
    const name = label?.trim() ? ` aria-label="${ctx.esc(label.trim())}"` : '';
    const classes = [
      tone !== 'plain' ? `t-section--${tone}` : '',
      height !== 'auto' ? `t-section--${height}` : '',
      src ? 't-section--image' : '',
      overlay !== 'none' ? `t-section--overlay-${overlay}` : '',
      block.props.entrance ? `t-section--entrance-${block.props.entrance}` : '',
      motion !== 'none' ? `t-section--${motion}` : '',
      edgeClass(block.props.edge),
      texture !== 'none' ? `t-section--texture-${texture}` : '',
      air ? 't-section--air' : '',
      air && ctx.mode !== 'editor' ? 't-motion' : '',
    ].filter(Boolean);
    // The picture behind the content is decoration: the words in front of it carry the meaning.
    const picture = src
      ? `<img class="t-section__image" src="${ctx.esc(src)}" alt="" loading="lazy" decoding="async">`
      : '';
    // What was drawn over the section in the studio's paint mode: decoration on top of it. Not
    // lazy: it has no size before it loads, and a browser never loads a lazy picture of no size.
    const drawingSrc = block.props.drawing?.trim() ? ctx.url(block.props.drawing.trim()) : null;
    const drawing = drawingSrc
      ? `<img class="t-section__drawing" src="${ctx.esc(drawingSrc)}" alt="" decoding="async">`
      : '';
    if (drawing) classes.push('t-section--drawn');
    // A tall section centres its content in a wrapper, so the blocks inside keep their own flow
    // (buttons stay side by side).
    const content =
      height === 'auto'
        ? ctx.children(block)
        : `<div class="t-section__inner">${ctx.children(block)}</div>`;
    const eventTime = block.props.startsAt;
    const starts = ctx.strings.countdown;
    const countdown = eventTime
      ? `<p class="t-event-start"><strong>${ctx.esc(starts.starts)}:</strong> <time datetime="${ctx.esc(eventTime)}" data-countdown-at data-countdown-units="${ctx.esc([starts.days, starts.hours, starts.minutes].join('|'))}">${ctx.esc(eventTime.replace('T', ' '))}</time></p>`
      : '';
    return `<section class="${ctx.cls(block, ...classes)}"${id}${name}${ctx.attrs(block)}>${picture}${air}${countdown}${content}${drawing}</section>`;
  },
  css: [
    ':where(.t-section) { position: relative; padding: var(--space-8) var(--space-4); }',
    ':where(.t-section > *) { max-width: 70rem; margin-inline: auto; }',
    // An edge is cut out of the part's own colour, so a plain part with an edge needs one (the
    // tones below give theirs).
    ':where(.t-section.t-edge) { background-color: var(--color-background); }',
    ':where(.t-section--soft) { background-color: color-mix(in srgb, var(--color-primary) 9%, var(--color-background)); }',
    ':where(.t-section--brand) { color: var(--color-background); background-color: var(--color-primary); }',
    ':where(.t-section--dark) { color: var(--color-background); background-color: var(--color-text); }',
    // On a coloured band links and buttons turn round: light on the band, the band's colour on light.
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(a:not(.t-button)) { color: inherit; }',
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(.t-button--primary) { color: var(--color-text); background: var(--color-background); border-color: var(--color-background); }',
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(.t-button--secondary) { color: var(--color-background); border-color: var(--color-background); }',
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(:focus-visible) { outline-color: var(--color-background); }',
    // Capped heights: a frame that grows with its content (a preview) must not grow without end.
    ':where(.t-section--tall) { display: flex; flex-direction: column; justify-content: center; min-height: clamp(26rem, 64vh, 44rem); }',
    ':where(.t-section--screen) { display: flex; flex-direction: column; justify-content: center; min-height: clamp(30rem, 100svh, 64rem); }',
    ':where(.t-section__inner) { width: 100%; }',
    ':where(.t-event-start) { width: 100%; margin-block: 0 var(--space-4); font-weight: 700; font-variant-numeric: tabular-nums; }',
    ':where(.t-section--entrance-scale:not(.t-section--image)) { background-image: radial-gradient(ellipse at 85% 4%, color-mix(in srgb, var(--color-primary) 36%, transparent), transparent 60%), repeating-linear-gradient(136deg, transparent 0 25px, color-mix(in srgb, currentColor 5%, transparent) 25px 26px); }',
    ':where(.t-section--entrance-pan:not(.t-section--image)) { background-image: radial-gradient(ellipse at 90% 60%, color-mix(in srgb, var(--color-accent) 22%, transparent), transparent 48%); }',
    ':where(.t-section--entrance-lift:not(.t-section--image)) { background-image: linear-gradient(155deg, color-mix(in srgb, var(--color-primary) 14%, transparent), transparent 66%); }',
    '@media (prefers-reduced-motion: no-preference) { :where(.t-section--entrance-lift) .t-section__inner { animation: ssb-section-lift 700ms cubic-bezier(.2,.7,.2,1) both; } :where(.t-section--entrance-scale) .t-section__inner { animation: ssb-section-scale 600ms cubic-bezier(.2,.7,.2,1) both; } :where(.t-section--entrance-pan) .t-section__image { animation: ssb-section-pan 1.1s cubic-bezier(.2,.7,.2,1) both; } }',
    '@keyframes ssb-section-lift { from { opacity: 0; transform: translateY(1.25rem); } }',
    '@keyframes ssb-section-scale { from { opacity: 0; transform: scale(.96); } }',
    '@keyframes ssb-section-pan { from { transform: scale(1.1) translateX(2%); } }',
    // A large opening section speaks louder: a bigger title and a bigger first paragraph under it.
    ':where(.t-section--tall, .t-section--screen) :where(h1.t-heading, .t-heading--group > h1) { font-size: clamp(2.5rem, 6vw, 4.5rem); letter-spacing: -0.02em; }',
    ':where(.t-section--tall, .t-section--screen) :where(h1.t-heading + .t-text, .t-heading--group:has(> h1) + .t-text) { font-size: var(--text-lg); text-wrap: balance; }',
    ':where(.t-section--image) { isolation: isolate; overflow: hidden; }',
    ':where(.t-section--image > .t-section__image) { position: absolute; inset: 0; z-index: -2; width: 100%; max-width: none; height: 100%; object-fit: cover; }',
    ':where(.t-section--overlay-dark) { color: #ffffff; }',
    ':where(.t-section--overlay-dark)::before { content: ""; position: absolute; inset: 0; z-index: -1; background: linear-gradient(180deg, rgb(0 0 0 / 55%), rgb(0 0 0 / 70%)); }',
    ':where(.t-section--overlay-dark) :where(.t-button--primary) { color: #111111; background: #ffffff; border-color: #ffffff; }',
    ':where(.t-section--overlay-dark) :where(.t-button--secondary) { color: #ffffff; border-color: #ffffff; }',
    // A drawing is made on the page 1280 px wide, from the top of the section: it keeps that size
    // and stays centred like the content, so it sits where it was drawn on every wider screen; on
    // narrower ones its sides are cut, and on phones it shrinks to the width of the section.
    ':where(.t-section--drawn) { overflow-x: clip; }',
    ':where(.t-section--drawn > .t-section__drawing) { position: absolute; top: 0; left: 50%; z-index: 1; width: 1280px; max-width: none; height: auto; margin: 0; translate: -50% 0; pointer-events: none; }',
    '@media (max-width: 767px) { :where(.t-section--drawn > .t-section__drawing) { width: 100%; } }',
    ':where(.t-section--overlay-light) { color: #111111; }',
    // Rising: each part fades in and moves up a little as it comes up the screen. The scroll is
    // the clock, so nothing moves by itself; on paper, with less motion or in older browsers the
    // content simply stands there.
    '@media screen and (prefers-reduced-motion: no-preference) { @supports (animation-timeline: view()) {',
    '@keyframes t-section-rise { from { opacity: 0; translate: 0 2.5rem; } to { opacity: 1; translate: 0 0; } }',
    ':where(.t-section--rise > :not(.t-section__image, .t-section__drawing)) { animation: t-section-rise linear both; animation-timeline: view(); animation-range: entry 0% entry 180px; }',
    '} }',
    ':where(.t-section--overlay-light)::before { content: ""; position: absolute; inset: 0; z-index: -1; background: rgb(255 255 255 / 80%); }',
    // A surface under the content, over the section's colour (and its picture).
    ':where(.t-section[class*="t-section--texture-"]) { isolation: isolate; }',
    ':where(.t-section[class*="t-section--texture-"])::after { content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none; }',
    `:where(.t-section--texture-grain)::after { background-image: ${noise(0.95, 0.45)}; opacity: 0.3; mix-blend-mode: multiply; }`,
    `:where(.t-section--texture-paper)::after { background-image: ${noise(0.75, 0.22)}; opacity: 0.55; mix-blend-mode: multiply; }`,
    ':where(.t-section--texture-dots)::after { background-image: radial-gradient(color-mix(in srgb, currentColor 20%, transparent) 0 1.3px, transparent 1.8px); background-size: 18px 18px; }',
    ':where(.t-section--texture-grid)::after { background-image: linear-gradient(color-mix(in srgb, currentColor 9%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, currentColor 9%, transparent) 1px, transparent 1px); background-size: 24px 24px; }',
    // With air in it, the content stays in front of the particles (see ../atmosphere.ts, whose
    // styles come with the scene block).
    ':where(.t-section--air) { isolation: isolate; overflow: hidden; }',
    ':where(.t-section--air > :not(.t-atmo, .t-section__image, .t-section__drawing)) { position: relative; z-index: 1; }',
    edgeCss,
  ].join('\n'),
  a11y: [
    {
      id: 'section-image-contrast',
      check: (block) =>
        block.props.image?.trim() && block.props.overlay === 'none'
          ? { severity: 'warning' }
          : null,
    },
  ],
  sketch: [{ shape: 'rectangle', size: 'large', score: 0.5 }],
  docs: {
    purpose: 'A part of the page that groups related content, such as "About me" or "Contact".',
    whenToUse:
      'Start each topic of the page with a section and put a heading first inside it. Use a tone or a picture behind it to set parts apart; a large first section with a picture makes a striking start. An edge (a wave, torn paper, hills) makes the page read as layers of one world; a texture gives a surface (grain, paper); air (snow, fireflies…) belongs to a section only when it belongs to the world of the site.',
    example: { label: 'За мен', anchor: 'za-men', tone: 'soft' },
  },
  labels: {
    bg: {
      name: 'Секция',
      description: 'Част от страницата за една тема, например „За мен“.',
      props: {
        label: {
          label: 'Име на секцията',
          help: 'Чете се от екранните четци. Например „За мен“.',
        },
        tone: {
          label: 'Цвят на фона',
          help: 'Цветовете идват от темата и винаги се четат добре.',
          options: {
            plain: 'Като страницата',
            soft: 'Светъл',
            brand: 'Основният цвят',
            dark: 'Тъмен',
          },
        },
        image: {
          label: 'Снимка на фона',
          help: 'Стои зад съдържанието като украса. Например /media/gora.jpg.',
        },
        overlay: {
          label: 'Затъмняване на снимката',
          help: 'Текстът върху снимка се чете добре само върху затъмнена или изсветлена снимка.',
          options: { none: 'Без', dark: 'Тъмно (бял текст)', light: 'Светло (тъмен текст)' },
        },
        height: {
          label: 'Височина',
          options: { auto: 'Колкото съдържанието', tall: 'Висока', screen: 'Цял екран' },
        },
        entrance: {
          label: 'Анимация при отваряне',
          options: { lift: 'Повдигане', pan: 'Движение на фона', scale: 'Приближаване' },
        },
        startsAt: {
          label: 'Начало на събитието',
          help: 'Дата, час и часова зона във формат ISO 8601.',
        },
        motion: {
          label: 'Движение при превъртане',
          help: 'Съдържанието леко изплува, докато се превърта до него. Не се движи за хората, които са поискали по-малко движение.',
          options: { none: 'Без движение', rise: 'Изплуване' },
        },
        edge: {
          label: 'Долен ръб',
          help: 'Ръбът застъпва следващата част, като лист хартия или хълм.',
          options: {
            none: 'Прав',
            wave: 'Вълна',
            torn: 'Скъсана хартия',
            scallop: 'Фестон',
            zigzag: 'Зигзаг',
            hills: 'Хълмове',
          },
        },
        texture: {
          label: 'Повърхност',
          options: {
            none: 'Гладка',
            grain: 'Зърно',
            paper: 'Хартия',
            dots: 'Точки',
            grid: 'Мрежа',
          },
        },
        atmosphere: {
          label: 'Въздух',
          help: 'Влиза за няколко секунди и после се движи само при превъртане.',
          options: {
            none: 'Без',
            snow: 'Сняг',
            sparkles: 'Искри',
            fireflies: 'Светулки',
            petals: 'Листенца',
            confetti: 'Конфети',
            leaves: 'Листа',
            stars: 'Звезди',
          },
        },
        drawing: {
          label: 'Рисунка върху секцията',
          help: 'Рисува се в режим „Рисунка“ направо върху страницата. Тук може да се махне.',
        },
        anchor: {
          label: 'Адрес на секцията',
          help: 'Например kontakt. Тогава бутон с адрес #kontakt води тук.',
        },
      },
    },
    en: {
      name: 'Section',
      description: 'A part of the page for one topic, such as “About me”.',
      props: {
        label: { label: 'Section name', help: 'Read by screen readers. For example “About me”.' },
        tone: {
          label: 'Background colour',
          help: 'The colours come from the theme and always read well.',
          options: {
            plain: 'Like the page',
            soft: 'Light',
            brand: 'The main colour',
            dark: 'Dark',
          },
        },
        image: {
          label: 'Background picture',
          help: 'It stays behind the content as decoration. For example /media/mountain.jpg.',
        },
        overlay: {
          label: 'Shading of the picture',
          help: 'Text over a picture reads well only on a darkened or lightened picture.',
          options: { none: 'None', dark: 'Dark (white text)', light: 'Light (dark text)' },
        },
        height: {
          label: 'Height',
          options: { auto: 'As tall as its content', tall: 'Tall', screen: 'Full screen' },
        },
        entrance: {
          label: 'Entrance animation',
          options: { lift: 'Lift', pan: 'Background pan', scale: 'Scale' },
        },
        startsAt: { label: 'Event start', help: 'Date, time and time zone in ISO 8601 format.' },
        motion: {
          label: 'Motion while scrolling',
          help: 'The content rises softly into place while it is scrolled to. It stays still for people who asked for less motion.',
          options: { none: 'No motion', rise: 'Rise' },
        },
        edge: {
          label: 'Bottom edge',
          help: 'The edge laps over the next part, like a sheet of paper or a hill.',
          options: {
            none: 'Straight',
            wave: 'Wave',
            torn: 'Torn paper',
            scallop: 'Scallops',
            zigzag: 'Zigzag',
            hills: 'Hills',
          },
        },
        texture: {
          label: 'Surface',
          options: { none: 'Smooth', grain: 'Grain', paper: 'Paper', dots: 'Dots', grid: 'Grid' },
        },
        atmosphere: {
          label: 'Air',
          help: 'It drifts in for a few seconds, then moves only while scrolling.',
          options: {
            none: 'None',
            snow: 'Snow',
            sparkles: 'Sparkles',
            fireflies: 'Fireflies',
            petals: 'Petals',
            confetti: 'Confetti',
            leaves: 'Leaves',
            stars: 'Stars',
          },
        },
        drawing: {
          label: 'Drawing over the section',
          help: 'Painted in the Painting mode right on the page. It can be removed here.',
        },
        anchor: {
          label: 'Section address',
          help: 'For example contact. A button with the address #contact then leads here.',
        },
      },
    },
  },
});
