import { parseMenuLinks } from '@ssb/blocks';
import { replaceOperations } from '@ssb/sketch';
import {
  type Block,
  blockSchema,
  type DesignTokens,
  type Operation,
  type Page,
  type SiteOperation,
  type TokensPatch,
  tokensSchema,
  walk,
} from '@ssb/schema';
import { z } from 'zod';

import { presetIds, type PresetId, presets } from '../editor/theme/themes';
import blog from './templates/blog.json' with { type: 'json' };
import business from './templates/business.json' with { type: 'json' };
import event from './templates/event.json' with { type: 'json' };
import organisation from './templates/organisation.json' with { type: 'json' };
import portfolio from './templates/portfolio.json' with { type: 'json' };
import { templateBriefs } from './templateBrief';

/** What the site is for: the first question of the wizard. */
export const purposes = [
  'blog',
  'portfolio',
  'business',
  'organisation',
  'event',
  'personal',
  'shop',
] as const;
/**
 * A purpose of the wizard, or "blank": no template and no questions at all – an empty page that
 * people build themselves in the editor, with blocks, a sketch or paint.
 */
export type Purpose = (typeof purposes)[number] | 'blank';

export const templateIds = ['blog', 'portfolio', 'business', 'organisation', 'event'] as const;
export const wizardTemplateIds = [...templateIds, 'shop'] as const;
export type TemplateId = (typeof wizardTemplateIds)[number];

const templateSchema = z.object({
  id: z.enum(wizardTemplateIds),
  /** The ready-made palette closest to the template's theme (or suggested, without one). */
  palette: z.enum(presetIds),
  /** The template's own theme (colours, fonts, spacing, corners); the palette when there is none. */
  theme: tokensSchema.optional(),
  /** Sections people may leave out (ids of top-level sections). */
  sections: z.array(z.string()),
  blocks: z.array(blockSchema),
});

const shop = templateSchema.parse({
  id: 'shop',
  palette: 'bold',
  sections: [],
  blocks: [
    {
      id: 'menu',
      type: 'navigation',
      props: { brand: '{{name}}', links: 'Начало | #main\nКонтакти | #kontakti' },
      style: {},
      children: [],
    },
    {
      id: 'hero',
      type: 'section',
      props: { tone: 'dark', height: 'screen', entrance: 'pan' },
      style: { base: { textAlign: 'center' } },
      children: [
        {
          id: 'hero-title',
          type: 'heading',
          props: { text: '{{name}}', level: 1 },
          style: {},
          children: [],
        },
        { id: 'hero-text', type: 'text', props: { text: '{{about}}' }, style: {}, children: [] },
        {
          id: 'catalogue',
          type: 'button',
          props: {
            label: 'Към магазина',
            href: '#main',
            newTab: false,
            variant: 'primary',
            storefront: true,
          },
          style: {},
          children: [],
        },
        {
          id: 'photo',
          type: 'image',
          props: { src: '', alt: '', decorative: false },
          style: {},
          children: [],
        },
      ],
    },
    {
      id: 'contact',
      type: 'section',
      props: { anchor: 'kontakti', label: 'Контакти', tone: 'soft' },
      style: {},
      children: [
        {
          id: 'contact-title',
          type: 'heading',
          props: { text: 'Контакти', level: 2 },
          style: {},
          children: [],
        },
        {
          id: 'contact-form',
          type: 'contact-form',
          props: { submitLabel: 'Изпрати запитване' },
          style: {},
          children: [],
        },
      ],
    },
    {
      id: 'footer',
      type: 'footer',
      props: { text: '© {{year}} {{name}}' },
      style: {},
      children: [],
    },
  ],
});
export type WizardTemplate = Omit<z.infer<typeof templateSchema>, 'id'> & {
  id: TemplateId | 'blank';
};

/** No template: nothing on the page, the first palette, no sections to choose. */
export const blankTemplate: WizardTemplate = {
  id: 'blank',
  palette: presetIds[0],
  sections: [],
  blocks: [],
};

/**
 * The built-in templates: pages in the page format with {{name}}, {{about}} and {{year}} in their
 * texts and {{art:<id>}} for their pictures. Checked when loaded, so a broken template fails the
 * tests, not the people using it.
 */
export const templates: Readonly<Record<TemplateId, WizardTemplate>> = {
  blog: templateSchema.parse(blog),
  portfolio: templateSchema.parse(portfolio),
  business: templateSchema.parse(business),
  organisation: templateSchema.parse(organisation),
  event: templateSchema.parse(event),
  shop,
};

/**
 * A personal page uses the portfolio template, a blank site none (`blankTemplate`); every other
 * purpose has its own.
 */
export function templateFor(purpose: Purpose): WizardTemplate {
  if (purpose === 'blank') return blankTemplate;
  return templates[purpose === 'personal' ? 'portfolio' : purpose];
}

export interface WizardAnswers {
  purpose: Purpose;
  name: string;
  about: string;
  brief?: Record<string, string>;
  /** A photo for the top of the page, with its description; null for none. */
  photo: { src: string; alt: string } | null;
  palette: PresetId;
  /** The optional sections to keep. */
  sections: string[];
  contact: boolean;
  /** Where the messages of the contact form go. */
  email: string;
}

export function defaultAnswers(purpose: Purpose = 'blog'): WizardAnswers {
  const template = templateFor(purpose);
  return {
    purpose,
    name: '',
    about: '',
    photo: null,
    palette: template.palette,
    sections: [...template.sections],
    contact: true,
    email: '',
  };
}

/** Answers for another purpose: the template's palette and sections, the rest kept. */
export function withPurpose(answers: WizardAnswers, purpose: Purpose): WizardAnswers {
  if (purpose === answers.purpose) return answers;
  const template = templateFor(purpose);
  return {
    ...answers,
    purpose,
    brief: {},
    palette: template.palette,
    sections: [...template.sections],
  };
}

/** Without the block with this id (anywhere in the tree). */
function withoutBlock(blocks: Block[], id: string): Block[] {
  return blocks
    .filter((block) => block.id !== id)
    .map((block) => ({ ...block, children: withoutBlock(block.children, id) }));
}

/** Optional sections must not leave calls to action pointing to missing anchors. */
function withoutLinks(blocks: Block[], targets: ReadonlySet<string>): Block[] {
  return blocks
    .filter((block) => block.type !== 'button' || !targets.has(String(block.props.href)))
    .map((block) => ({ ...block, children: withoutLinks(block.children, targets) }));
}

/**
 * Where the answers about each kind of site are written: the id of a text (or of a sentence with
 * an icon). "+" adds the answer after the words that are already there, as a paragraph of its own.
 */
const briefTargets: Partial<Record<Purpose, Record<string, string>>> = {
  blog: { audience: '+hero-text', topics: 'posts-intro', firstPost: 'post-1-text' },
  portfolio: { practice: '+hero-text', work: 'works-intro', contact: 'contact-text' },
  personal: { practice: '+hero-text', work: 'works-intro', contact: 'contact-text' },
  business: { services: 'services-intro', proof: 'about-text', action: 'contact-text' },
  organisation: { cause: 'mission-text', outcome: '+mission-text', participation: 'join-intro' },
  event: { dates: 'place-time', venue: 'place-address', registration: 'contact-text' },
  shop: { brand: 'hero-text' },
};

function applyBrief(blocks: Block[], answers: WizardAnswers) {
  if (answers.purpose === 'blank') return;
  const brief = answers.brief ?? {};
  const eventStart =
    answers.purpose === 'event'
      ? z.iso.datetime({ offset: true }).safeParse(brief.start?.trim())
      : undefined;
  const { entrance } = templateBriefs[answers.purpose];
  const targets = Object.entries(briefTargets[answers.purpose] ?? {});
  // A painted opening has no countdown: it is shown at the start of the first section after it.
  const opening = blocks.find((block) => block.id === 'hero');
  const countdown =
    opening?.type === 'scene' ? blocks.find((block) => block.type === 'section') : undefined;
  if (countdown && eventStart?.success) countdown.props.startsAt = eventStart.data;
  for (const root of blocks) {
    walk(root, (block) => {
      if (block.id === 'hero' && block.type === 'section') {
        block.props = {
          ...block.props,
          entrance,
          ...(eventStart?.success ? { startsAt: eventStart.data } : {}),
        };
      }
      if (block.type !== 'text' && block.type !== 'feature') return;
      for (const [field, target] of targets) {
        const value = brief[field]?.trim();
        if (!value) continue;
        if (target === block.id) block.props.text = value;
        else if (target === `+${block.id}`)
          block.props.text = [block.props.text, value].join('\n\n').trim();
      }
    });
  }
  const isBlog = answers.purpose === 'blog';
  if (isBlog || answers.purpose === 'portfolio' || answers.purpose === 'personal') {
    const section = blocks.find((block) => block.id === (isBlog ? 'posts' : 'works'));
    const row = section?.children.find(
      (block) => block.id === (isBlog ? 'posts-row' : 'works-row'),
    );
    if (row) {
      const topics = isBlog
        ? brief.topics
            ?.split(/[,\n]/)
            .map((item) => item.trim())
            .filter(Boolean)
        : null;
      row.props.categories = row.children
        .map((column, index) => {
          let name = '';
          walk(column, (block) => {
            if (block.id.endsWith('-category') && typeof block.props.text === 'string') {
              if (topics?.[index]) block.props.text = topics[index];
              name = String(block.props.text)
                .replace(/^\d+\s*\/\s*/, '')
                .trim();
            }
          });
          return name;
        })
        .join('\n');
    }
  }
  const programme = answers.purpose === 'event' ? brief.programme?.trim() : '';
  const section = programme && blocks.find((block) => block.id === 'programme');
  if (section) {
    const items = programme
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const programmeItem: Block = {
      id: 'programme-sessions',
      type: items.some((item) => item.includes('|')) ? 'faq' : 'text',
      props: items.some((item) => item.includes('|'))
        ? { items: items.join('\n') }
        : { text: programme },
      style: {},
      children: [],
      meta: { source: 'wizard' },
    };
    section.children = section.children.flatMap((block) =>
      block.id === 'programme-row' ? [programmeItem] : [block],
    );
  }
}

/** A chapter line over a heading: "01 · Програма". */
const chapterLine = /^\d{2} · (.+)$/;

/**
 * The page's blocks for the answers, the same every time for the same answers: the template's
 * blocks without the sections left out (and their menu links), the chapters counted again, the
 * name, the text about the site and the year filled in, and the photo with its description in
 * the place of the painting at the top (without the painted character, which belongs to the
 * painting). The pictures stay {{art:<id>}} until `withArt` gives them their addresses.
 */
export function buildBlocks(
  answers: WizardAnswers,
  fallbackAbout: string,
  year = new Date().getFullYear(),
): Block[] {
  const template = templateFor(answers.purpose);
  if (template.blocks.length === 0) return [];
  const left = new Set(template.sections.filter((id) => !answers.sections.includes(id)));
  if (!answers.contact) left.add('contact');
  const goneAnchors = new Set(
    template.blocks
      .filter((block) => left.has(block.id))
      .map((block) => block.props.anchor)
      .filter((anchor): anchor is string => typeof anchor === 'string')
      .map((anchor) => `#${anchor}`),
  );

  let blocks = structuredClone(template.blocks).filter((block) => !left.has(block.id));
  blocks = withoutLinks(blocks, goneAnchors);
  const photo = answers.photo?.src.trim() ? answers.photo : null;
  if (!photo) blocks = withoutBlock(blocks, 'photo');
  let chapter = 0;

  const about = answers.about.trim() || fallbackAbout;
  const fill = (value: string) =>
    value
      .replaceAll('{{name}}', answers.name.trim())
      .replaceAll('{{about}}', about)
      .replaceAll('{{year}}', String(year));

  for (const block of blocks) {
    walk(block, (child) => {
      child.props = Object.fromEntries(
        Object.entries(child.props).map(([key, value]) => [
          key,
          typeof value === 'string' ? fill(value) : value,
        ]),
      );
      if (child.id === 'hero' && child.type === 'scene' && photo) {
        const props: Record<string, unknown> = {
          ...child.props,
          backdrop: photo.src.trim(),
          backdropAlt: photo.alt.trim(),
        };
        delete props.character;
        child.props = props;
      }
      if (child.id === 'photo' && photo)
        child.props = { ...child.props, src: photo.src.trim(), alt: photo.alt.trim() };
      const chapterOf =
        typeof child.props.eyebrow === 'string' ? chapterLine.exec(child.props.eyebrow) : null;
      if (child.type === 'heading' && chapterOf) {
        chapter += 1;
        child.props = {
          ...child.props,
          eyebrow: `${String(chapter).padStart(2, '0')} · ${chapterOf[1]}`,
        };
      }
      if (child.type === 'navigation') {
        const links = parseMenuLinks(String(child.props.links ?? ''))
          .filter((link) => !goneAnchors.has(link.href))
          .map((link) => `${link.label} | ${link.href}`);
        child.props = { ...child.props, links: links.join('\n') };
      }
      child.meta = { ...child.meta, source: 'wizard' };
    });
  }
  applyBrief(blocks, answers);
  return blocks;
}

/** The page operations that put the built blocks on the (new, empty) home page. */
export function pageOperations(page: Page, blocks: readonly Block[]): Operation[] {
  return replaceOperations(page, blocks);
}

/** A picture of a template in a block's props: {{art:<id>}}. */
const artToken = /^\{\{art:([a-z0-9-]+)\}\}$/;

/** Where the blocks use a template picture: the picture, the block and its prop, in order. */
export function artPlaces(
  blocks: readonly Block[],
): { id: string; blockId: string; prop: string }[] {
  const places: { id: string; blockId: string; prop: string }[] = [];
  for (const block of blocks)
    walk(block, (child) => {
      for (const [prop, value] of Object.entries(child.props)) {
        const match = typeof value === 'string' ? artToken.exec(value) : null;
        if (match) places.push({ id: match[1]!, blockId: child.id, prop });
      }
    });
  return places;
}

/** The template pictures the blocks use, each once, in the order they come. */
export function artIds(blocks: readonly Block[]): string[] {
  return [...new Set(artPlaces(blocks).map((place) => place.id))];
}

/**
 * The blocks with every template picture at its address (`url`). A picture without one is left
 * out: its sticker goes, and a scene without its painting shows a sky in the colours of the theme.
 */
export function withArt(
  blocks: readonly Block[],
  url: (id: string) => string | undefined,
): Block[] {
  const place = (block: Block): Block | null => {
    const props: Record<string, unknown> = {};
    let missing = false;
    for (const [key, value] of Object.entries(block.props)) {
      const match = typeof value === 'string' ? artToken.exec(value) : null;
      const address = match ? url(match[1]!) : undefined;
      if (!match) props[key] = value;
      else if (address) props[key] = address;
      else missing = true;
    }
    if (missing && block.type === 'sticker') return null;
    return { ...block, props, children: placeAll(block.children) };
  };
  const placeAll = (list: readonly Block[]) =>
    list.map(place).filter((block): block is Block => block !== null);
  return placeAll(blocks);
}

/** The theme a site of this purpose starts with: its template's own, or else its palette. */
export function templateTokens(purpose: Purpose): DesignTokens {
  const template = templateFor(purpose);
  return template.theme ?? presets[template.palette];
}

/** The site operation that sets the theme of the answers' template (or the chosen palette). */
export function themeOperation(answers: WizardAnswers): SiteOperation {
  const { colors, fonts, spacing, radii } =
    templateFor(answers.purpose).theme ?? presets[answers.palette];
  const patch: TokensPatch = { colors, fonts, spacing, radii };
  return { type: 'updateTokens', patch };
}

/** A simple email check (the forms service checks again): something@something.something. */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}
