import { z } from 'zod';

import { atmosphereCss, atmosphereHtml, atmospheres } from '../atmosphere.js';
import { defineBlock } from '../defineBlock.js';

/** Where the title stands in the scene; the character stands on the other side. */
export const sceneCompositions = ['left', 'center', 'right'] as const;
/**
 * What the title is written on: straight on the painting over a shade, a sheet of paper, frosted
 * glass, a hanging sign, a marquee with light bulbs or a ticket.
 */
export const scenePlaques = ['none', 'paper', 'glass', 'sign', 'marquee', 'ticket'] as const;
export const sceneHeights = ['tall', 'screen'] as const;
/** Which part of the painting stays in view on a narrow screen. */
export const sceneFocus = ['center', 'left', 'right', 'top', 'bottom'] as const;
export const sceneDepths = ['none', 'parallax'] as const;

const picture = (description: string) =>
  z.string().max(2048).optional().describe(description).meta({ control: 'image' });

/** Plaques the text stands on in light letters (the others are light with the page's text). */
const darkPlaques = new Set(['none', 'glass', 'marquee']);

/**
 * The opening of a site as a world, after the way hackathon and award sites are built: a
 * painting fills the screen, cut-out layers (a midground, a foreground and a character) lie over
 * it, and the title stands on a plaque that belongs to the world. The layers move apart a little
 * while the page is scrolled (parallax), the character peeks in once and the air of the scene
 * drifts in; nothing moves in the editor, on paper or with less motion. Every picture is
 * decoration (the words on the plaque carry the meaning), unless the painting is described.
 */
export default defineBlock({
  type: 'scene',
  category: 'structure',
  props: z.object({
    label: z.string().max(80).optional().describe('label'),
    backdrop: picture('backdrop'),
    backdropAlt: z.string().max(300).optional().describe('backdropAlt'),
    focus: z.enum(sceneFocus).optional().describe('focus'),
    midground: picture('midground'),
    foreground: picture('foreground'),
    character: picture('character'),
    composition: z.enum(sceneCompositions).optional().describe('composition'),
    plaque: z.enum(scenePlaques).optional().describe('plaque'),
    atmosphere: z.enum(atmospheres).optional().describe('atmosphere'),
    height: z.enum(sceneHeights).optional().describe('height'),
    depth: z.enum(sceneDepths).optional().describe('depth'),
    anchor: z
      .string()
      .max(40)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .refine((value) => value !== 'main')
      .optional()
      .describe('anchor')
      .meta({ group: 'advanced' }),
  }),
  defaults: { plaque: 'paper', composition: 'left', height: 'screen', depth: 'parallax' },
  allowedChildren: ['heading', 'text', 'button', 'spacer', 'divider', 'stats'],
  styles: ['paddingBlock', 'paddingInline', 'textAlign', 'hidden'],
  render: (block, ctx) => {
    const { label, anchor } = block.props;
    const composition = block.props.composition ?? 'left';
    const plaque = block.props.plaque ?? 'paper';
    const height = block.props.height ?? 'screen';
    const focus = block.props.focus ?? 'center';
    const still = ctx.mode === 'editor';
    const src = (value: string | undefined) => (value?.trim() ? ctx.url(value.trim()) : null);
    const backdrop = src(block.props.backdrop);
    const layer = (value: string | undefined, kind: string) => {
      const url = src(value);
      return url
        ? `<img class="t-scene__layer t-scene__layer--${kind}" src="${ctx.esc(url)}" alt="" decoding="async">`
        : '';
    };
    const character = src(block.props.character);
    const classes = [
      `t-scene--${composition}`,
      `t-scene--${height}`,
      `t-scene--plaque-${plaque}`,
      `t-scene--focus-${focus}`,
      darkPlaques.has(plaque) ? 't-scene--on-dark' : '',
      backdrop ? '' : 't-scene--sky',
      still ? '' : 't-motion',
      !still && (block.props.depth ?? 'parallax') === 'parallax' ? 't-scene--parallax' : '',
    ].filter(Boolean);
    const id = anchor ? ` id="${ctx.esc(anchor)}"` : '';
    const name = label?.trim() ? ` aria-label="${ctx.esc(label.trim())}"` : '';
    const alt = block.props.backdropAlt?.trim() ?? '';
    // The opening picture is what people see first: it loads at once and before the rest.
    const painting = backdrop
      ? `<img class="t-scene__backdrop" src="${ctx.esc(backdrop)}" alt="${ctx.esc(alt)}" fetchpriority="high" decoding="async">`
      : '';
    return (
      `<section class="${ctx.cls(block, ...classes)}"${id}${name}${ctx.attrs(block)}>` +
      `<div class="t-scene__world">${painting}${atmosphereHtml(block.props.atmosphere)}` +
      `${layer(block.props.midground, 'mid')}${layer(block.props.foreground, 'front')}</div>` +
      `<div class="t-scene__stage"><div class="t-scene__plaque">${ctx.children(block)}</div>` +
      (character
        ? `<img class="t-scene__character" src="${ctx.esc(character)}" alt="" decoding="async">`
        : '') +
      `</div></section>`
    );
  },
  css: [
    ':where(.t-scene) { position: relative; isolation: isolate; display: flex; align-items: center; overflow: hidden; padding: var(--space-10) var(--space-4); color: var(--color-text); }',
    ':where(.t-scene--tall) { min-height: clamp(32rem, 82svh, 52rem); }',
    ':where(.t-scene--screen) { min-height: clamp(34rem, 100svh, 70rem); }',
    // Without a painting: a soft sky in the colours of the theme.
    ':where(.t-scene--sky) { background: linear-gradient(180deg, color-mix(in srgb, var(--color-primary) 28%, var(--color-background)), color-mix(in srgb, var(--color-accent) 18%, var(--color-background))); }',
    ':where(.t-scene__world) { position: absolute; inset: 0; z-index: -1; }',
    ':where(.t-scene__backdrop) { position: absolute; inset: 0; width: 100%; max-width: none; height: 100%; object-fit: cover; }',
    ':where(.t-scene--focus-left .t-scene__backdrop) { object-position: 20% 50%; }',
    ':where(.t-scene--focus-right .t-scene__backdrop) { object-position: 80% 50%; }',
    ':where(.t-scene--focus-top .t-scene__backdrop) { object-position: 50% 15%; }',
    ':where(.t-scene--focus-bottom .t-scene__backdrop) { object-position: 50% 85%; }',
    ':where(.t-scene__layer) { position: absolute; left: 0; bottom: 0; width: 100%; max-width: none; height: auto; max-height: 70%; object-fit: cover; object-position: 50% 100%; }',
    ':where(.t-scene__layer--front) { z-index: 1; max-height: 34%; }',
    // The stage keeps the plaque and the character inside the width of the content.
    ':where(.t-scene__stage) { position: relative; z-index: 2; display: grid; grid-template-columns: minmax(0, 1fr); align-items: center; min-inline-size: 0; width: 100%; max-width: 72rem; margin-inline: auto; min-height: 22rem; }',
    ':where(.t-scene--left .t-scene__stage) { justify-items: start; }',
    ':where(.t-scene--center .t-scene__stage) { justify-items: center; text-align: center; }',
    ':where(.t-scene--right .t-scene__stage) { justify-items: end; }',
    ':where(.t-scene__plaque) { position: relative; z-index: 1; width: min(100%, 40rem); min-inline-size: 0; container-type: inline-size; padding: var(--space-8); }',
    ':where(.t-scene__plaque > :last-child) { margin-bottom: 0; }',
    ':where(.t-scene__plaque > :is(h1, .t-heading--group:has(> h1))) { font-size: clamp(1.65rem, 10cqi, 4.25rem); }',
    ':where(.t-scene__plaque h1) { line-height: 1.1; letter-spacing: -0.02em; }',
    ':where(.t-scene__plaque h1 + .t-text, .t-heading--group:has(> h1) + .t-text) { font-size: var(--text-lg); text-wrap: balance; }',
    ':where(.t-scene--center .t-scene__plaque .t-button) { margin-inline: auto; }',
    // The plaques.
    ':where(.t-scene--plaque-paper .t-scene__plaque) { background: var(--color-background); border-radius: var(--radius-sm); box-shadow: 0 2px 0 rgb(0 0 0 / 6%), 0 24px 48px -18px rgb(0 0 0 / 45%); rotate: -1.2deg; }',
    ':where(.t-scene--plaque-paper .t-scene__plaque)::before, :where(.t-scene--plaque-paper .t-scene__plaque)::after { content: ""; position: absolute; top: -0.9rem; width: 6.5rem; height: 1.8rem; background: color-mix(in srgb, var(--color-accent) 45%, rgb(255 255 255 / 55%)); opacity: 0.85; }',
    ':where(.t-scene--plaque-paper .t-scene__plaque)::before { left: 1.5rem; rotate: -4deg; }',
    ':where(.t-scene--plaque-paper .t-scene__plaque)::after { right: 1.5rem; rotate: 5deg; }',
    ':where(.t-scene--plaque-none .t-scene__stage)::before { content: ""; position: absolute; inset: -30% -40%; z-index: 0; background: radial-gradient(closest-side, rgb(0 0 0 / 72%), rgb(0 0 0 / 60%) 70%, transparent); }',
    ':where(.t-scene--plaque-none .t-scene__plaque) { padding: var(--space-4); text-shadow: 0 1px 2px rgb(0 0 0 / 80%), 0 2px 18px rgb(0 0 0 / 55%); }',
    ':where(.t-scene--plaque-glass .t-scene__plaque) { background: rgb(16 12 28 / 84%); border: 1px solid rgb(255 255 255 / 22%); border-radius: var(--radius-lg); box-shadow: 0 30px 60px -24px rgb(0 0 0 / 60%); backdrop-filter: blur(12px) saturate(1.2); }',
    ':where(.t-scene--plaque-sign .t-scene__plaque) { margin-top: 3rem; color: var(--color-background); background: var(--color-primary); border: 6px double color-mix(in srgb, var(--color-background) 55%, transparent); border-radius: var(--radius-md); box-shadow: 0 26px 50px -20px rgb(0 0 0 / 55%); }',
    // The two ropes the sign hangs on.
    ':where(.t-scene--plaque-sign .t-scene__plaque)::before, :where(.t-scene--plaque-sign .t-scene__plaque)::after { content: ""; position: absolute; bottom: 100%; width: 3px; height: 3.4rem; background: color-mix(in srgb, var(--color-text) 70%, transparent); }',
    ':where(.t-scene--plaque-sign .t-scene__plaque)::before { left: 18%; }',
    ':where(.t-scene--plaque-sign .t-scene__plaque)::after { right: 18%; }',
    ':where(.t-scene--plaque-sign) :where(.t-button--primary) { color: var(--color-primary); background: var(--color-background); border-color: var(--color-background); }',
    ':where(.t-scene--plaque-sign) :where(.t-button--secondary) { color: var(--color-background); border-color: var(--color-background); }',
    ':where(.t-scene--plaque-sign) :where(.t-heading__eyebrow, .t-heading__accent--script, .t-heading__accent--elegant) { color: inherit; }',
    // A marquee: a dark board in a frame of light bulbs.
    ':where(.t-scene--plaque-marquee .t-scene__plaque) { margin: 1.2rem; background: color-mix(in srgb, var(--color-text) 92%, #000); border-radius: 1.4rem; box-shadow: 0 0 0 0.9rem color-mix(in srgb, var(--color-primary) 85%, #000), 0 30px 70px -20px rgb(0 0 0 / 70%); }',
    ':where(.t-scene--plaque-marquee .t-scene__plaque)::before { content: ""; position: absolute; inset: -0.9rem; border-radius: 1.9rem; padding: 0.9rem; background: radial-gradient(circle, rgb(255 236 170) 0 0.22rem, rgb(255 200 90 / 55%) 0.3rem, transparent 0.42rem) 0 0 / 1.3rem 1.3rem; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); pointer-events: none; }',
    ':where(.t-scene--plaque-ticket .t-scene__plaque) { background: radial-gradient(circle at 0 50%, transparent 1.1rem, var(--color-background) 1.15rem) left / 51% 100% no-repeat, radial-gradient(circle at 100% 50%, transparent 1.1rem, var(--color-background) 1.15rem) right / 51% 100% no-repeat; filter: drop-shadow(0 20px 30px rgb(0 0 0 / 35%)); padding-inline: var(--space-10); }',
    ':where(.t-scene--plaque-ticket .t-scene__plaque)::after { content: ""; position: absolute; top: var(--space-4); bottom: var(--space-4); right: 2.2rem; border-right: 2px dashed color-mix(in srgb, var(--color-text) 30%, transparent); }',
    // Light letters on the dark plaques, and the buttons turned round for them.
    ':where(.t-scene--on-dark .t-scene__plaque) { color: #ffffff; }',
    ':where(.t-scene--on-dark) :where(a:not(.t-button)) { color: inherit; }',
    ':where(.t-scene--on-dark) :where(.t-button--primary) { color: #111111; background: #ffffff; border-color: #ffffff; }',
    ':where(.t-scene--on-dark) :where(.t-button--secondary) { color: #ffffff; border-color: #ffffff; }',
    ':where(.t-scene--on-dark) :where(:focus-visible) { outline-color: #ffffff; }',
    ':where(.t-scene--on-dark) :where(.t-heading__eyebrow) { color: inherit; }',
    // The handwritten word in a light tint of the accent: the accent itself is made for light pages.
    ':where(.t-scene--on-dark) :where(.t-heading__accent--script, .t-heading__accent--elegant) { color: color-mix(in srgb, var(--color-accent) 38%, #ffffff); }',
    // The character stands on the ground, on the other side of the title.
    ':where(.t-scene__character) { position: absolute; bottom: calc(var(--space-10) * -1); z-index: 2; width: clamp(9rem, 24vw, 21rem); max-width: none; height: auto; pointer-events: none; }',
    ':where(.t-scene--left .t-scene__character) { right: 0; }',
    // In the middle the character stands behind the plaque and peeks out beside it.
    ':where(.t-scene--center .t-scene__character) { right: max(0rem, calc(50% - 31rem)); z-index: 0; }',
    ':where(.t-scene--right .t-scene__character) { left: 0; }',
    // Phones: the plaque across the width, the character smaller in its corner.
    '@media (max-width: 640px) { :where(.t-scene__stage) { justify-items: stretch; padding-bottom: 7rem; } :where(.t-scene__plaque) { width: 100%; padding: var(--space-6); rotate: none; } :where(.t-scene__character) { width: 8.5rem; } :where(.t-scene--plaque-marquee .t-scene__plaque) { width: calc(100% - 2.4rem); justify-self: center; } }',
    // Motion: only on screens, only for people who did not ask for less, never in the editor.
    '@media screen and (prefers-reduced-motion: no-preference) {',
    '@keyframes t-scene-peek { from { opacity: 0; translate: 0 35%; } to { opacity: 1; translate: 0 0; } }',
    '@keyframes t-scene-arrive { from { opacity: 0; translate: 0 1.5rem; } to { opacity: 1; translate: 0 0; } }',
    '@keyframes t-scene-bulbs { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }',
    ':where(.t-motion .t-scene__character) { animation: t-scene-peek 0.9s cubic-bezier(0.2, 0.8, 0.3, 1.2) 0.5s both; }',
    ':where(.t-motion .t-scene__plaque) { animation: t-scene-arrive 0.8s ease-out 0.1s both; }',
    ':where(.t-motion.t-scene--plaque-marquee .t-scene__plaque)::before { animation: t-scene-bulbs 0.7s steps(2, jump-none) 0.9s 3; }',
    // Parallax: as the scene goes up the screen, the painting falls behind and the near layers
    // pass in front of it. The scroll is the clock.
    '@supports (animation-timeline: view()) {',
    '@keyframes t-scene-far { to { translate: 0 18%; } }',
    '@keyframes t-scene-mid { to { translate: 0 9%; } }',
    '@keyframes t-scene-near { to { translate: 0 -12%; } }',
    ':where(.t-scene--parallax .t-scene__backdrop) { animation: t-scene-far linear both; animation-timeline: view(); animation-range: exit 0% exit 100%; }',
    ':where(.t-scene--parallax .t-scene__layer--mid) { animation: t-scene-mid linear both; animation-timeline: view(); animation-range: exit 0% exit 100%; }',
    ':where(.t-scene--parallax .t-scene__layer--front) { animation: t-scene-near linear both; animation-timeline: view(); animation-range: exit 0% exit 100%; }',
    '}',
    '}',
    // After the mouse (interactions.ts): far layers lean away from it, near ones towards it. The
    // scroll moves 'translate', the mouse 'transform', so the two add up. A little bigger than
    // their place, so no edge shows.
    '@media (prefers-reduced-motion: no-preference) {',
    ':where(.t-scene--follow) :where(.t-scene__backdrop, .t-scene__layer, .t-scene__character) { transition: transform 0.35s ease-out; }',
    ':where(.t-scene--follow .t-scene__backdrop) { transform: translate(calc(var(--scene-x, 0) * -14px), calc(var(--scene-y, 0) * -8px)) scale(1.03); }',
    ':where(.t-scene--follow .t-scene__layer--mid) { transform: translate(calc(var(--scene-x, 0) * 18px), calc(var(--scene-y, 0) * 6px)) scale(1.03); transform-origin: 50% 100%; }',
    ':where(.t-scene--follow .t-scene__layer--front) { transform: translate(calc(var(--scene-x, 0) * 44px), calc(var(--scene-y, 0) * 10px)) scale(1.06); transform-origin: 50% 100%; }',
    ':where(.t-scene--follow .t-scene__character) { transform: translate(calc(var(--scene-x, 0) * 26px), calc(var(--scene-y, 0) * 8px)); }',
    '}',
    atmosphereCss,
  ].join('\n'),
  a11y: [
    {
      // The scene says what the site is: without a heading it is only a picture.
      id: 'scene-heading',
      check: (block) =>
        block.children.some((child) => child.type === 'heading') ? null : { severity: 'warning' },
    },
  ],
  sketch: [],
  docs: {
    purpose:
      'The opening of a site as a world: a painting across the screen, cut-out layers and a character over it, and the title on a plaque that belongs to the world (paper, glass, a sign, a marquee, a ticket).',
    whenToUse:
      'Once per page, as its first block, when the site has a painted scene: put the h1, one sentence and one or two buttons in it. Choose the plaque that fits the world (a marquee for a fair, a sign for a shop, glass for a night scene, paper for a cosy one) and an air only when it belongs to the scene.',
    example: {
      label: 'Начало',
      plaque: 'marquee',
      composition: 'center',
      atmosphere: 'sparkles',
      height: 'screen',
    },
  },
  labels: {
    bg: {
      name: 'Сцена',
      description: 'Началото на сайта като свят: рисувана картина, герой и заглавие на табела.',
      props: {
        label: { label: 'Име на сцената', help: 'Чете се от екранните четци. Например „Начало“.' },
        backdrop: {
          label: 'Рисуваната картина',
          help: 'Запълва целия екран зад заглавието. Например /media/panair.webp.',
        },
        backdropAlt: {
          label: 'Описание на картината',
          help: 'Само ако картината казва нещо важно. Иначе остава украса.',
        },
        focus: {
          label: 'Коя част да се вижда на телефон',
          options: {
            center: 'Средата',
            left: 'Лявата част',
            right: 'Дясната част',
            top: 'Горната част',
            bottom: 'Долната част',
          },
        },
        midground: {
          label: 'Изрязан слой по средата',
          help: 'Картина с прозрачен фон, например покриви или хълмове.',
        },
        foreground: {
          label: 'Изрязан слой отпред',
          help: 'Картина с прозрачен фон най-отпред, например трева или маса.',
        },
        character: {
          label: 'Герой',
          help: 'Изрязана картина на героя. Застава от другата страна на заглавието.',
        },
        composition: {
          label: 'Къде е заглавието',
          options: { left: 'Вляво', center: 'В средата', right: 'Вдясно' },
        },
        plaque: {
          label: 'На какво е написано заглавието',
          options: {
            none: 'Направо върху картината',
            paper: 'Лист хартия',
            glass: 'Матово стъкло',
            sign: 'Висяща табела',
            marquee: 'Табела с лампички',
            ticket: 'Билет',
          },
        },
        atmosphere: {
          label: 'Въздухът на сцената',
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
        height: { label: 'Височина', options: { tall: 'Висока', screen: 'Цял екран' } },
        depth: {
          label: 'Дълбочина',
          help: 'Слоевете се разминават леко при превъртане. Не се движат за хората, които са поискали по-малко движение.',
          options: { none: 'Без', parallax: 'Слоевете се разминават' },
        },
        anchor: {
          label: 'Адрес на сцената',
          help: 'Например nachalo. Тогава бутон с адрес #nachalo води тук.',
        },
      },
    },
    en: {
      name: 'Scene',
      description:
        'The opening of the site as a world: a painting, a character and a title on a plaque.',
      props: {
        label: { label: 'Scene name', help: 'Read by screen readers. For example “Home”.' },
        backdrop: {
          label: 'The painting',
          help: 'It fills the whole screen behind the title. For example /media/fair.webp.',
        },
        backdropAlt: {
          label: 'Description of the painting',
          help: 'Only when the painting says something important. Otherwise it stays decoration.',
        },
        focus: {
          label: 'Which part shows on a phone',
          options: {
            center: 'The middle',
            left: 'The left part',
            right: 'The right part',
            top: 'The top part',
            bottom: 'The bottom part',
          },
        },
        midground: {
          label: 'Cut-out layer in the middle',
          help: 'A picture with a transparent background, such as roofs or hills.',
        },
        foreground: {
          label: 'Cut-out layer in front',
          help: 'A picture with a transparent background in front of everything, such as grass or a table.',
        },
        character: {
          label: 'Character',
          help: 'A cut-out picture of the character. It stands on the other side of the title.',
        },
        composition: {
          label: 'Where the title stands',
          options: { left: 'Left', center: 'In the middle', right: 'Right' },
        },
        plaque: {
          label: 'What the title is written on',
          options: {
            none: 'Straight on the painting',
            paper: 'A sheet of paper',
            glass: 'Frosted glass',
            sign: 'A hanging sign',
            marquee: 'A sign with light bulbs',
            ticket: 'A ticket',
          },
        },
        atmosphere: {
          label: 'The air of the scene',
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
        height: { label: 'Height', options: { tall: 'Tall', screen: 'Full screen' } },
        depth: {
          label: 'Depth',
          help: 'The layers move apart a little while scrolling. They stay still for people who asked for less motion.',
          options: { none: 'None', parallax: 'Layers move apart' },
        },
        anchor: {
          label: 'Scene address',
          help: 'For example home. A button with the address #home then leads here.',
        },
      },
    },
  },
});
