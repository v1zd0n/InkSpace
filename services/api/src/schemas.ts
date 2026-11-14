import { seoSchema } from '@ssb/schema';
import { z } from 'zod';

import { roles, versionKinds } from './db/schema.js';

/**
 * The request and response shapes of the API. Fastify checks every request with them, and
 * @fastify/swagger turns them into the OpenAPI document (/api/openapi.json, /api/docs).
 * `.meta({ id })` names a schema in the document. Field messages are the error codes the
 * studio knows (`required`, `too_long`, …).
 */

const requiredText = (max: number) =>
  z
    .string({ error: (issue) => (issue.input === undefined ? 'required' : 'invalid') })
    .trim()
    .min(1, { error: 'required' })
    .max(max, { error: 'too_long' });

export const emailField = z
  .string({ error: (issue) => (issue.input === undefined ? 'required' : 'invalid') })
  .trim()
  .toLowerCase()
  .min(1, { error: 'required' })
  .max(254, { error: 'too_long' })
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { error: 'invalid_email' });

const passwordField = z.string({
  error: (issue) => (issue.input === undefined ? 'required' : 'invalid'),
});

export const timestamp = z.iso.datetime();
const version = z.number().int().min(0);

export const errorSchema = z
  .object({
    code: z.string().describe('Machine-readable error code, for example `invalid_credentials`.'),
    message: z.string().describe('English description for developers and logs.'),
    fields: z
      .record(z.string(), z.string())
      .optional()
      .describe('For `validation_failed`: an error code per invalid field.'),
  })
  .meta({ id: 'Error' });

export const versionConflictSchema = z
  .object({
    code: z.literal('version_conflict'),
    message: z.string(),
    currentVersion: version,
  })
  .meta({ id: 'VersionConflict' });

export const healthSchema = z
  .object({ status: z.enum(['ok', 'error']), database: z.enum(['ok', 'down']) })
  .meta({ id: 'Health' });

export const userSchema = z
  .object({ id: z.string(), email: z.string(), name: z.string() })
  .meta({ id: 'User' });

export const registerRequestSchema = z
  .object({
    name: requiredText(100),
    email: emailField,
    password: passwordField
      .min(1, { error: 'required' })
      .min(8, { error: 'too_short' })
      .max(200, { error: 'too_long' }),
  })
  .meta({ id: 'RegisterRequest' });

export const loginRequestSchema = z
  .object({ email: emailField, password: passwordField.min(1, { error: 'required' }) })
  .meta({ id: 'LoginRequest' });

export const roleSchema = z.enum(roles).meta({
  id: 'Role',
  description: 'owner: everything; editor: read and change pages; viewer: read only.',
});

export const projectSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    role: roleSchema.describe('The role of the current user in this project.'),
    createdAt: timestamp,
    updatedAt: timestamp,
    publishedAt: timestamp.nullable(),
    homePageId: z.string(),
    url: z.string().nullable(),
    favourite: z.boolean().describe('"Любим": a mark of the current user alone.'),
    archived: z
      .boolean()
      .describe('Put away under "Архив" by the current user; nothing is deleted.'),
    pageCount: z.number().int().min(0),
    preview: z
      .object({
        colours: z.object({ background: z.string(), text: z.string(), primary: z.string() }),
        blocks: z
          .array(z.enum(['navigation', 'hero', 'text', 'columns', 'picture', 'form', 'footer']))
          .describe('What the home page is made of, top to bottom (at most 6).'),
      })
      .describe('For the little picture of the site on its card.')
      .meta({ id: 'ProjectPreview' }),
  })
  .meta({ id: 'Project' });

export const projectListSchema = z
  .object({ items: z.array(projectSchema) })
  .meta({ id: 'ProjectList' });

export const createProjectRequestSchema = z
  .object({ name: requiredText(100) })
  .meta({ id: 'CreateProjectRequest' });

export const pageSummarySchema = z
  .object({ id: z.string(), slug: z.string(), title: z.string() })
  .meta({ id: 'PageSummary' });

export const siteSchema = z
  .object({
    version,
    settings: z.object({ name: z.string(), language: z.string() }),
    tokens: z.record(z.string(), z.unknown()).describe('`DesignTokens` from @ssb/schema.'),
    pages: z.array(pageSummarySchema),
  })
  .meta({ id: 'Site' });

export const pageDocumentSchema = z
  .object({
    page: z.record(z.string(), z.unknown()).describe('A `Page` from @ssb/schema.'),
    version,
  })
  .meta({ id: 'PageDocument' });

// Operations are plain objects here; the handlers check them with @ssb/schema, so a wrong
// operation is answered with `invalid_operations` and a clear message.
const operations = (description: string) =>
  z.array(z.record(z.string(), z.unknown()).describe(description)).min(1).max(500);

export const saveOperationsRequestSchema = z
  .object({
    baseVersion: version.describe('The page version the operations were made on.'),
    operations: operations('An `Operation` from @ssb/schema.'),
  })
  .meta({ id: 'SaveOperationsRequest' });

export const saveSiteOperationsRequestSchema = z
  .object({
    baseVersion: version.describe('The site version the operations were made on.'),
    operations: operations('A `SiteOperation` from @ssb/schema.'),
  })
  .meta({ id: 'SaveSiteOperationsRequest' });

export const saveOperationsResultSchema = z
  .object({ version: z.number().int().min(1) })
  .meta({ id: 'SaveOperationsResult' });

export const pageVersionSchema = z
  .object({
    version,
    kind: z.enum(versionKinds).describe('create: the new page; edit: saved operations; restore.'),
    operationCount: z.number().int().min(0),
    restoredFrom: version.nullable().describe('For a restore: the version brought back.'),
    createdAt: timestamp,
    author: z
      .object({ id: z.string(), name: z.string() })
      .nullable()
      .describe('Who saved it; null if the account was deleted.'),
  })
  .meta({ id: 'PageVersion' });

export const pageVersionListSchema = z
  .object({ items: z.array(pageVersionSchema) })
  .meta({ id: 'PageVersionList' });

export const restoreVersionRequestSchema = z
  .object({ baseVersion: version.describe('The current page version the editor has.') })
  .meta({ id: 'RestoreVersionRequest' });

export const seoUpdateRequestSchema = z
  .object({
    baseVersion: version.describe('The current page version the editor has.'),
    seo: seoSchema,
  })
  .meta({ id: 'SeoUpdate' });

export const createPageRequestSchema = z
  .object({
    title: z
      .string()
      .min(1, 'required')
      .max(120, 'too_long')
      .describe('The title of the page; its address and its menu link come from it.'),
    copyOf: z
      .string()
      .min(1)
      .optional()
      .describe('A page of the site to copy (its blocks and search texts) instead of a new one.'),
  })
  .meta({ id: 'CreatePageRequest' });

export const changePageRequestSchema = z
  .object({
    title: z
      .string()
      .min(1, 'required')
      .max(120, 'too_long')
      .optional()
      .describe('A new title; the address follows it (the home page keeps `/`).'),
    position: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('A new place in the page list, 0 first; the home page stays first.'),
  })
  .meta({ id: 'ChangePageRequest' });

export const pageListSchema = z
  .object({ pages: z.array(pageSummarySchema) })
  .meta({ id: 'PageList' });

export const projectParamsSchema = z.object({ projectId: z.string().min(1) });
export const pageParamsSchema = projectParamsSchema.extend({ pageId: z.string().min(1) });
export const versionParamsSchema = pageParamsSchema.extend({
  version: z.coerce.number().int().min(0),
});

/** Error answers of a route, for its `response` schema. */
export const errors = {
  validationFailed: errorSchema.describe('The request is invalid (`validation_failed`).'),
  unauthorized: errorSchema.describe('There is no valid session (`unauthorized`).'),
  forbidden: errorSchema.describe('Your role does not allow this (`forbidden`).'),
  notFound: errorSchema.describe(
    'The resource does not exist or belongs to someone else (`not_found`).',
  ),
} as const;
