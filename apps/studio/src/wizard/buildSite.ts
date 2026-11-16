import { parseMenuLinks } from '@ssb/blocks';
import { replaceOperations } from '@ssb/sketch';
import {
  type Block,
  blockSchema,
  type Operation,
  type Page,
  type SiteOperation,
  type TokensPatch,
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
  /** The palette suggested for this kind of site. */
  palette: z.enum(presetIds),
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
 * texts. Checked when loaded, so a broken template fails the tests, not the people using it.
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
 * The page's blocks for the answers, the same every time for the same answers: the template's
 * blocks without the sections left out (and their menu links), the name, the text about the
 * site and the year filled in, and the photo with its description in the place of the drawing at
 * the top (or the drawing and no photo block).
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
  // The photo from the wizard takes the place of the drawing at the top; without one, the
  // drawing stays.
  blocks = withoutBlock(blocks, answers.photo?.src.trim() ? 'hero-art' : 'photo');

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
      if (child.id === 'photo' && answers.photo) {
        child.props = {
          ...child.props,
          src: answers.photo.src.trim(),
          alt: answers.photo.alt.trim(),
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

/** The site operation that sets the chosen palette's tokens. */
export function paletteOperation(palette: PresetId): SiteOperation {
  const { colors, fonts, spacing, radii } = presets[palette];
  const patch: TokensPatch = { colors, fonts, spacing, radii };
  return { type: 'updateTokens', patch };
}

/** A simple email check (the forms service checks again): something@something.something. */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}
