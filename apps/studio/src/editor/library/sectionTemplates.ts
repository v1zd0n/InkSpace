import { newBlock } from '@ssb/blocks';
import { type Block, type Page, walk } from '@ssb/schema';
import type { TFunction } from 'i18next';

/**
 * Ready sections: whole parts of a site, designed and filled with words to change, built from the
 * blocks like anything people make themselves (so every part can be edited, moved and undone).
 */
export const sectionTemplateIds = [
  'hero',
  'features',
  'services',
  'about',
  'gallery',
  'testimonials',
  'stats',
  'faq',
  'cta',
  'contact',
] as const;
export type SectionTemplateId = (typeof sectionTemplateIds)[number];

/** A box of the small drawing of a template: x, y, width, height in a 40 × 28 frame. */
export type SketchBox = readonly [number, number, number, number, 'ink' | 'soft' | 'accent'];

/** A small drawing of each template for its button (decoration: the button says it in words). */
export const templateSketches: Record<SectionTemplateId, readonly SketchBox[]> = {
  hero: [
    [0, 0, 40, 28, 'ink'],
    [8, 8, 24, 3, 'soft'],
    [11, 13, 18, 2, 'soft'],
    [13, 18, 6, 3, 'accent'],
    [21, 18, 6, 3, 'soft'],
  ],
  features: [
    [3, 3, 14, 2, 'ink'],
    [3, 10, 4, 4, 'accent'],
    [16, 10, 4, 4, 'accent'],
    [29, 10, 4, 4, 'accent'],
    [3, 16, 9, 2, 'ink'],
    [16, 16, 9, 2, 'ink'],
    [29, 16, 9, 2, 'ink'],
  ],
  services: [
    [3, 3, 14, 2, 'ink'],
    [3, 8, 10, 17, 'soft'],
    [15, 8, 10, 17, 'soft'],
    [27, 8, 10, 17, 'soft'],
  ],
  about: [
    [3, 4, 16, 20, 'soft'],
    [22, 6, 14, 2, 'ink'],
    [22, 11, 14, 2, 'soft'],
    [22, 15, 12, 2, 'soft'],
  ],
  gallery: [
    [3, 3, 10, 10, 'soft'],
    [15, 3, 10, 10, 'soft'],
    [27, 3, 10, 10, 'soft'],
    [3, 15, 10, 10, 'soft'],
    [15, 15, 10, 10, 'soft'],
    [27, 15, 10, 10, 'soft'],
  ],
  testimonials: [
    [3, 3, 14, 2, 'ink'],
    [3, 9, 10, 9, 'soft'],
    [15, 9, 10, 9, 'soft'],
    [27, 9, 10, 9, 'soft'],
    [3, 20, 3, 3, 'accent'],
    [15, 20, 3, 3, 'accent'],
    [27, 20, 3, 3, 'accent'],
  ],
  stats: [
    [0, 6, 40, 16, 'accent'],
    [4, 10, 8, 4, 'soft'],
    [16, 10, 8, 4, 'soft'],
    [28, 10, 8, 4, 'soft'],
  ],
  faq: [
    [3, 3, 14, 2, 'ink'],
    [3, 8, 34, 4, 'soft'],
    [3, 14, 34, 4, 'soft'],
    [3, 20, 34, 4, 'soft'],
  ],
  cta: [
    [0, 4, 40, 20, 'accent'],
    [9, 9, 22, 3, 'soft'],
    [15, 15, 10, 4, 'soft'],
  ],
  contact: [
    [3, 4, 14, 2, 'ink'],
    [3, 9, 12, 2, 'soft'],
    [3, 13, 12, 2, 'soft'],
    [21, 4, 16, 4, 'soft'],
    [21, 10, 16, 4, 'soft'],
    [21, 16, 16, 6, 'soft'],
  ],
};

const centred = { base: { textAlign: 'center' as const } };

function heading(text: string, level: number): Block {
  return newBlock('heading', { props: { text, level } });
}

function text(words: string): Block {
  return newBlock('text', { props: { text: words } });
}

function button(label: string, href: string, variant: 'primary' | 'secondary' = 'primary'): Block {
  return newBlock('button', { props: { label, href, variant } });
}

/** Columns of equal width, one per group of blocks. */
function columns(...groups: Block[][]): Block {
  const span = Math.floor(12 / groups.length);
  return newBlock('columns', {
    children: groups.map((children) => newBlock('column', { style: { base: { span } }, children })),
  });
}

/** What the page already has, so a template does not repeat what must be unique. */
function pageFacts(page: Page | null): { hasMainHeading: boolean; anchors: Set<string> } {
  let hasMainHeading = false;
  const anchors = new Set<string>();
  if (page) {
    walk(page.root, (block) => {
      if (block.type === 'heading' && block.props.level === 1) hasMainHeading = true;
      if (block.type === 'section' && typeof block.props.anchor === 'string')
        anchors.add(block.props.anchor);
    });
  }
  return { hasMainHeading, anchors };
}

/**
 * A section of a template, with words from `t` (the studio's language). The opening section
 * gets the page's main heading when the page has none yet; the contact section its address
 * (#kontakti) when no other section has it, so the buttons of the other templates lead there.
 */
export function buildSection(id: SectionTemplateId, t: TFunction, page: Page | null): Block {
  // The keys are built from the template and its parts; a test checks every one exists.
  const say = t as unknown as (key: string) => string;
  const words = (key: string) => say(`editor.sections.content.${id}.${key}`);
  const facts = pageFacts(page);
  const contactLink = '#kontakti';

  switch (id) {
    case 'hero':
      return newBlock('section', {
        props: { label: words('label'), tone: 'dark', height: 'tall' },
        style: centred,
        children: [
          heading(words('title'), facts.hasMainHeading ? 2 : 1),
          text(words('lead')),
          button(words('primary'), contactLink),
          button(words('secondary'), '#za-nas', 'secondary'),
        ],
      });
    case 'features':
      return newBlock('section', {
        props: { label: words('label'), tone: 'soft' },
        children: [
          heading(words('title'), 2),
          text(words('lead')),
          columns(
            ...(['heart', 'clock', 'shield'] as const).map((icon, index) => [
              newBlock('feature', {
                props: { icon, title: words(`item${index + 1}`), text: words(`text${index + 1}`) },
              }),
            ]),
          ),
        ],
      });
    case 'services':
      return newBlock('section', {
        props: { label: words('label') },
        children: [
          heading(words('title'), 2),
          columns(
            ...[1, 2, 3].map((index) => [
              newBlock('card', {
                props: { variant: 'raised' },
                children: [
                  heading(words(`item${index}`), 3),
                  text(words(`text${index}`)),
                  button(words('more'), contactLink, 'secondary'),
                ],
              }),
            ]),
          ),
        ],
      });
    case 'about':
      return newBlock('section', {
        props: {
          label: words('label'),
          ...(facts.anchors.has('za-nas') ? {} : { anchor: 'za-nas' }),
        },
        children: [
          columns(
            [newBlock('image', { props: { src: '', alt: '', decorative: false } })],
            [
              heading(words('title'), 2),
              newBlock('divider', { props: { look: 'short' } }),
              text(words('text')),
              button(words('more'), contactLink),
            ],
          ),
        ],
      });
    case 'gallery':
      return newBlock('section', {
        props: { label: words('label') },
        children: [
          heading(words('title'), 2),
          newBlock('gallery', { props: { pictures: '', columns: 3, shape: 'square' } }),
        ],
      });
    case 'testimonials':
      return newBlock('section', {
        props: { label: words('label'), tone: 'soft' },
        children: [
          heading(words('title'), 2),
          columns(
            ...[1, 2, 3].map((index) => [
              newBlock('card', {
                props: { variant: 'raised' },
                children: [
                  newBlock('quote', {
                    props: {
                      text: words(`quote${index}`),
                      author: words(`author${index}`),
                      role: words(`role${index}`),
                    },
                  }),
                ],
              }),
            ]),
          ),
        ],
      });
    case 'stats':
      return newBlock('section', {
        props: { label: words('label'), tone: 'brand' },
        style: centred,
        children: [newBlock('stats', { props: { items: words('items') } })],
      });
    case 'faq':
      return newBlock('section', {
        props: { label: words('label') },
        style: { base: { maxWidth: 'medium' } },
        children: [
          heading(words('title'), 2),
          newBlock('faq', { props: { items: words('items') } }),
        ],
      });
    case 'cta':
      return newBlock('section', {
        props: { label: words('label'), tone: 'brand' },
        style: centred,
        children: [
          heading(words('title'), 2),
          text(words('text')),
          button(words('button'), contactLink),
        ],
      });
    case 'contact':
      return newBlock('section', {
        props: {
          label: words('label'),
          ...(facts.anchors.has('kontakti') ? {} : { anchor: 'kontakti' }),
        },
        children: [
          columns(
            [
              heading(words('title'), 2),
              text(words('text')),
              newBlock('feature', {
                props: {
                  icon: 'phone',
                  title: words('phone'),
                  text: words('phoneText'),
                  layout: 'beside',
                },
              }),
              newBlock('feature', {
                props: {
                  icon: 'mail',
                  title: words('mail'),
                  text: words('mailText'),
                  layout: 'beside',
                },
              }),
              newBlock('feature', {
                props: {
                  icon: 'map-pin',
                  title: words('place'),
                  text: words('placeText'),
                  layout: 'beside',
                },
              }),
            ],
            [newBlock('contact-form', {})],
          ),
        ],
      });
  }
}
