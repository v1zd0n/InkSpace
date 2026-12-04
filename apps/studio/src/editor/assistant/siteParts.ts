import { blockSchema, tokensPatchSchema } from '@ssb/schema';
import { z } from 'zod';

import { type Kind as LandKind, landscapeKinds } from '../../art/landscape/kinds';

/**
 * What the snail sends while it makes a whole site (services/agent/src/site): its questions,
 * where it is, the proposal of the site, and – on its own route – each picture of the site with
 * the lines of its sketch. Everything is checked here before the studio shows or applies it.
 */

export const siteQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]{1,40}$/),
        text: z.string().min(1).max(200),
        options: z.array(z.string().min(1).max(60)).min(2).max(5),
      }),
    )
    .min(1)
    .max(3),
});
export type SiteQuestions = z.infer<typeof siteQuestionsSchema>;

export const sitePhases = ['brief', 'research', 'concept', 'words', 'taste', 'build'] as const;
export type SitePhase = (typeof sitePhases)[number];
export const siteProgressSchema = z.object({
  phase: z.enum(sitePhases),
  page: z.number().int().min(1).max(10).optional(),
  pages: z.number().int().min(1).max(10).optional(),
});
export type SiteProgress = z.infer<typeof siteProgressSchema>;

/** The kinds of sections the snail plans a page of (services/agent/src/site/plan.ts). */
export const sitePatterns = [
  'hero',
  'band',
  'story',
  'services',
  'steps',
  'numbers',
  'quote',
  'menu',
  'schedule',
  'faq',
  'team',
  'cta',
  'contact',
] as const;
export type SitePattern = (typeof sitePatterns)[number];

const named = z.object({ id: z.string().min(1).max(40), name: z.string().min(1).max(60) });
const worldSchema = z.object({ name: z.string().min(1).max(60), idea: z.string().min(1).max(300) });

/** The land behind the opening, and where the words stand on it. */
export const siteLandSchema = z.object({
  kind: z.enum(landscapeKinds as [LandKind, ...LandKind[]]),
  time: z.enum(['dawn', 'day', 'dusk', 'night']),
  space: z.enum(['left', 'center', 'right']),
});
export type SiteLand = z.infer<typeof siteLandSchema>;

/** What the snail thought of, sent before it writes the words: the studio sketches it. */
export const siteConceptSchema = z.object({
  name: z.string().max(80),
  world: worldSchema,
  direction: named,
  kit: named,
  landscape: siteLandSchema,
  tokens: tokensPatchSchema,
  pages: z
    .array(
      z.object({
        title: z.string().max(60),
        sections: z
          .array(z.object({ key: z.string().max(40), pattern: z.enum(sitePatterns) }))
          .max(12),
      }),
    )
    .min(1)
    .max(4),
});
export type SiteConcept = z.infer<typeof siteConceptSchema>;

export const artSlots = ['scene', 'character', 'prop1', 'prop2'] as const;
export type ArtSlotName = (typeof artSlots)[number];

export const artSlotSchema = z.object({
  slot: z.enum(artSlots),
  /** The page of the proposal it is on (0 is the home page). */
  page: z.number().int().min(0).max(9),
  blockId: z.string().min(1).max(100),
  prop: z.enum(['backdrop', 'character', 'image', 'src']),
  kind: z.enum(['scene', 'cutout']),
  subject: z.string().min(1).max(800),
  kit: z.string().min(1).max(20),
  palette: z.string().max(200),
  space: z.enum(['left', 'center', 'right']).optional(),
  reference: z.string().max(1_200_000).optional(),
  /** Other places on the same page the same picture goes into (the character seen again). */
  more: z
    .array(
      z.object({
        blockId: z.string().min(1).max(100),
        prop: z.enum(['backdrop', 'character', 'image', 'src']),
      }),
    )
    .max(4)
    .optional(),
  /** A ready-made site's picture painted again for this site: its subject is written for it. */
  adapt: z.object({ name: z.string().max(80), about: z.string().max(600) }).optional(),
});
export type ArtSlot = z.infer<typeof artSlotSchema>;

export const siteProposalSchema = z.object({
  id: z.string().min(1).max(100),
  world: worldSchema,
  direction: named,
  kit: named,
  landscape: siteLandSchema.optional(),
  /** Other styles the site can be shown in with one press. */
  styles: z
    .array(named.extend({ tokens: tokensPatchSchema }))
    .max(3)
    .optional(),
  tokens: tokensPatchSchema,
  pages: z
    .array(
      z.object({ title: z.string().min(1).max(40), blocks: z.array(blockSchema).min(1).max(40) }),
    )
    .min(1)
    .max(4),
  art: z.array(artSlotSchema).max(4),
});
export type SiteProposal = z.infer<typeof siteProposalSchema>;

export const sketchStrokeSchema = z.object({
  points: z.string().regex(/^[\d.,\s-]{3,1200}$/),
  brush: z.string().max(20),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  width: z.number().min(0.1).max(20),
});
export type SketchStroke = z.infer<typeof sketchStrokeSchema>;

export const siteArtSchema = z.object({
  slot: z.enum(artSlots),
  image: z.object({
    dataUrl: z
      .string()
      .max(8_000_000)
      .regex(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/),
    width: z.number().int().min(16).max(4096),
    height: z.number().int().min(16).max(4096),
  }),
  strokes: z.array(sketchStrokeSchema).max(160),
  model: z.string().max(120),
});
export type SiteArt = z.infer<typeof siteArtSchema>;

/** The data parts of a chat answer about a site, by their names (for useChat). */
export const siteDataSchemas = {
  'site-questions': siteQuestionsSchema,
  'site-progress': siteProgressSchema,
  'site-concept': siteConceptSchema,
  'site-proposal': siteProposalSchema,
};

/** The questions of an earlier answer as words, so the model sees what it asked. */
export function questionsAsText(questions: SiteQuestions['questions']): string {
  return questions
    .map((question, index) => `${index + 1}. ${question.text} (${question.options.join(' / ')})`)
    .join('\n');
}

/** The answers chosen for the questions, as one message: "Question — answer" per line. */
export function answersAsText(
  questions: SiteQuestions['questions'],
  answers: Readonly<Record<string, string>>,
  decide: string,
): string {
  return questions
    .map((question) => `${question.text} — ${answers[question.id]?.trim() || decide}`)
    .join('\n');
}

/** Points "x,y x,y" on a 0–100 grid, read. */
export function strokePoints(points: string): { x: number; y: number }[] {
  return points
    .trim()
    .split(/\s+/)
    .map((pair) => pair.split(',').map(Number) as [number, number])
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    .map(([x, y]) => ({ x, y }));
}
