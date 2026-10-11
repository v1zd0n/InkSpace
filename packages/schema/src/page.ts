import { z } from 'zod';

import { type Block, blockSchema, createBlock } from './block.js';
import { tokensSchema } from './tokens.js';

/** Type of the root block of every page. */
export const rootBlockType = 'page';

/** Lengths follow what search engines show in their results. */
export const seoSchema = z.strictObject({
  title: z.string().max(70).optional(),
  description: z.string().max(160).optional(),
  /** Image shown when the page is shared on social networks. */
  image: z.string().max(2048).optional(),
  noindex: z.boolean().optional(),
});
export type Seo = z.infer<typeof seoSchema>;

/** Part of the address after the domain: "za-men" → /za-men. The empty slug is the home page. */
export const slugSchema = z
  .string()
  .regex(/^(?:|[a-z0-9]+(?:-[a-z0-9]+)*)$/, 'Lowercase latin letters, digits and single dashes');

export const pageSchema = z.strictObject({
  id: z.string().min(1).max(64),
  slug: slugSchema,
  title: z.string().min(1).max(120),
  seo: seoSchema,
  root: blockSchema,
});
export type Page = z.infer<typeof pageSchema>;

export const siteSettingsSchema = z.strictObject({
  name: z.string().min(1).max(100),
  /** Language of the published site, e.g. "bg"; sets <html lang>. */
  language: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/),
});
export type SiteSettings = z.infer<typeof siteSettingsSchema>;

function hasDuplicates(values: string[]): boolean {
  return new Set(values).size !== values.length;
}

export const siteSchema = z
  .strictObject({
    pages: z.array(pageSchema).min(1),
    tokens: tokensSchema,
    settings: siteSettingsSchema,
  })
  .superRefine((site, ctx) => {
    if (hasDuplicates(site.pages.map((page) => page.id))) {
      ctx.addIssue({ code: 'custom', path: ['pages'], message: 'Two pages have the same id' });
    }
    if (hasDuplicates(site.pages.map((page) => page.slug))) {
      ctx.addIssue({ code: 'custom', path: ['pages'], message: 'Two pages have the same slug' });
    }
  });
export type Site = z.infer<typeof siteSchema>;

export interface PageInit {
  id: string;
  title: string;
  slug?: string;
  seo?: Seo;
  /** Id of the root block; "root" by default. */
  rootId?: string;
  children?: Block[];
}

/** Builds a page with a root block of type "page". */
export function createPage({
  id,
  title,
  slug = '',
  seo = {},
  rootId = 'root',
  children = [],
}: PageInit): Page {
  return { id, slug, title, seo, root: createBlock(rootBlockType, { id: rootId, children }) };
}
