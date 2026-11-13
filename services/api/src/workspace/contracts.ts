import { blockSchema, pageSchema, siteSettingsSchema, tokensSchema } from '@ssb/schema';
import { z } from 'zod';

export const workspaceKinds = ['media', 'section', 'version'] as const;
export const workspaceKind = z.enum(workspaceKinds);
export const snapshotSchema = z.object({
  pages: z.array(pageSchema).min(1),
  tokens: tokensSchema,
  settings: siteSettingsSchema,
  homePageId: z.string(),
});
export const mediaDetails = z.object({
  url: z.string().min(1).max(2048),
  alt: z.string().max(250).default(''),
  folder: z.string().max(80).default(''),
});
export const entryInput = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('media'),
    name: z.string().trim().min(1).max(120),
    data: mediaDetails,
  }),
  z.object({
    kind: z.literal('section'),
    name: z.string().trim().min(1).max(120),
    data: blockSchema,
  }),
  z.object({
    kind: z.literal('version'),
    name: z.string().trim().min(1).max(120),
    data: z.object({}).default({}),
  }),
]);
export const entrySchema = z.object({
  id: z.string(),
  projectId: z.string(),
  kind: workspaceKind,
  name: z.string(),
  data: z.unknown(),
  createdAt: z.string(),
});
export type WorkspaceEntry = z.infer<typeof entrySchema>;
export type WorkspaceInput = z.infer<typeof entryInput>;
