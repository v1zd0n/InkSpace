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

/** What the site is for: the first question of the wizard. */
export const purposes = [
  'blog',
  'portfolio',
  'business',
  'organisation',
  'event',
  'personal',
] as const;
/**
 * A purpose of the wizard, or "blank": no template and no questions at all – an empty page that
 * people build themselves in the editor, with blocks, a sketch or paint.
 */
export type Purpose = (typeof purposes)[number] | 'blank';

export const templateIds = ['blog', 'portfolio', 'business', 'organisation', 'event'] as const;
export type TemplateId = (typeof templateIds)[number];

const templateSchema = z.object({
  id: z.enum(templateIds),
  /** The ready-made palette closest to the template's theme. */
  palette: z.enum(presetIds),
  /** The template's own theme (colours, fonts, spacing, corners); the palette when there is none. */
  theme: tokensSchema.optional(),
  /** Sections people may leave out (ids of top-level sections). */
  sections: z.array(z.string()),
  blocks: z.array(blockSchema),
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
 * The five templates: pages in the page format with {{name}}, {{about}} and {{year}} in their
 * texts and {{art:<id>}} for their pictures. Checked when loaded, so a broken template fails the
 * tests, not the people using it.
 */
export const templates: Readonly<Record<TemplateId, WizardTemplate>> = {
  blog: templateSchema.parse(blog),
  portfolio: templateSchema.parse(portfolio),
  business: templateSchema.parse(business),
  organisation: templateSchema.parse(organisation),
  event: templateSchema.parse(event),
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
  return { ...answers, purpose, palette: template.palette, sections: [...template.sections] };
}

/** Optional sections must not leave calls to action pointing to missing anchors. */
function withoutLinks(blocks: Block[], targets: ReadonlySet<string>): Block[] {
  return blocks
    .filter((block) => block.type !== 'button' || !targets.has(String(block.props.href)))
    .map((block) => ({ ...block, children: withoutLinks(block.children, targets) }));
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
