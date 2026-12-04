import { licenceKeys } from '@ssb/deploy';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import { gitHubPushModes } from '../db/schema.js';
import { HttpError } from '../errors.js';
import type { NotifyWebhooks } from '../webhooks/webhooks.js';
import { errorSchema, errors, projectParamsSchema, timestamp } from '../schemas.js';
import { exportProject } from './export.js';
import {
  createGitHubRepositoryFor,
  getGitHubRepository,
  type GitHubSettings,
  pushToGitHub,
  setGitHubPush,
  unlinkGitHub,
} from './githubRepository.js';
import type { LinkChecker } from './links.js';
import {
  listPublications,
  type PublishDeps,
  publishProject,
  restorePublication,
  unpublishProject,
} from './publish.js';
import { getSiteCheck, runSiteCheck } from './siteCheck.js';

export const publishResultSchema = z
  .object({ publishedAt: timestamp, url: z.string() })
  .meta({ id: 'PublishResult' });

export const publicationSchema = z
  .object({
    id: z.string(),
    publishedAt: timestamp,
    url: z.string(),
    current: z.boolean().describe('The publication that is online now.'),
  })
  .meta({ id: 'Publication' });

export const publicationListSchema = z
  .object({ items: z.array(publicationSchema) })
  .meta({ id: 'PublicationList' });

const publicationParamsSchema = projectParamsSchema.extend({ publicationId: z.string().min(1) });

const publishErrors = {
  400: errorSchema.describe('The site cannot be built (`invalid_site`, with `issues`).'),
  401: errors.unauthorized,
  403: errors.forbidden,
  404: errors.notFound,
  502: errorSchema.describe('The site was built but could not be put online (`publish_failed`).'),
  503: errorSchema.describe('Publishing is not set up on this server (`publishing_unavailable`).'),
};

const unavailable = () =>
  new HttpError(503, 'publishing_unavailable', 'Publishing is not set up on this server');

export type PublishingRouteOptions = Omit<PublishDeps, 'publisher'> & {
  /** Where sites go; null when publishing is not set up (the endpoints answer 503). */
  publisher: PublishDeps['publisher'] | null;
  /** Tells the site's webhooks that it was published. */
  notify?: NotifyWebhooks;
  /** Tries the published sites' links to other sites. */
  links: LinkChecker;
  /** How "Създай GitHub репо" reaches GitHub (a stand-in in tests). */
  github?: GitHubSettings;
};

const gitHubToken = z
  .string()
  .min(1)
  .describe(
    "The person's GitHub OAuth token (scope public_repo, or repo for private); used once, never kept.",
  );

const gitHubPushMode = z
  .enum(gitHubPushModes)
  .describe(
    'When changes go to GitHub by themselves: when work stops for a moment, with each publication, or only by the button. The studio sends them, with the person’s token.',
  );

const licence = z.enum(licenceKeys).describe("The licence, by GitHub's name of it.");

export const newGitHubRepositorySchema = z
  .object({
    token: gitHubToken,
    name: z
      .string()
      .regex(/^[A-Za-z0-9._-]{1,100}$/)
      .describe('The repository name: letters, digits, ".", "_" and "-".'),
    private: z.boolean().default(false),
    pages: z.boolean().default(false).describe('Turn GitHub Pages on for the repository.'),
    licence: licence.default('mit'),
    push: gitHubPushMode.default('auto'),
  })
  .meta({ id: 'NewGitHubRepository' });

const linkedRepositoryFields = {
  fullName: z.string().describe('owner/name'),
  url: z.string().describe("The repository's page on github.com."),
  branch: z.string(),
  private: z.boolean(),
  pagesUrl: z
    .string()
    .nullable()
    .describe('The GitHub Pages address (works once GitHub has built it), or null.'),
  licence,
  push: gitHubPushMode,
  lastCommit: z.string(),
  pushedAt: timestamp.describe('When the site was last sent or found to be the same.'),
};

export const linkedGitHubRepositorySchema = z
  .object(linkedRepositoryFields)
  .meta({ id: 'LinkedGitHubRepository' });

export const gitHubPushSchema = z
  .object({
    repository: linkedGitHubRepositorySchema,
    changed: z.boolean().describe('False when GitHub already had exactly this site: no commit.'),
    commitUrl: z.string(),
    files: z.object({
      added: z.number().int().min(0),
      changed: z.number().int().min(0),
      removed: z.number().int().min(0),
    }),
  })
  .meta({ id: 'GitHubPush' });

export const gitHubRepositorySchema = z
  .object({
    ...linkedRepositoryFields,
    pagesFailed: z.boolean().describe('Pages was asked for, but GitHub did not turn it on.'),
    fileCount: z.number().int().min(0),
  })
  .meta({ id: 'GitHubRepository' });

const siteCheckKinds = [
  'missingFile',
  'missingAnchor',
  'noH1',
  'manyH1',
  'noTitle',
  'duplicateTitle',
  'imageNoAlt',
  'heavyPage',
  'heavyImage',
  'brokenExternal',
  'uncheckedExternal',
] as const;

export const siteCheckSchema = z
  .object({
    checkedAt: timestamp,
    url: z.string().describe('The address that was checked.'),
    pages: z.number().int().min(0),
    bytes: z.number().int().min(0).describe('All files of the site together.'),
    problems: z.array(
      z
        .object({
          kind: z.enum(siteCheckKinds),
          level: z.enum(['must', 'should']),
          address: z.string().describe('Where it is on the site: `/`, `/za-nas/`, `/404.html`.'),
          pageId: z.string().optional(),
          pageTitle: z.string().optional(),
          blockId: z.string().optional(),
          detail: z
            .string()
            .optional()
            .describe('The link or picture, the title shared, or the size in bytes.'),
        })
        .meta({ id: 'SiteCheckProblem' }),
    ),
    externalChecked: z.number().int().min(0),
    externalSkipped: z.number().int().min(0),
  })
  .meta({ id: 'SiteCheck' });

export const publishingRoutes: FastifyPluginAsyncZod<PublishingRouteOptions> = async (
  app,
  { db, storage, publisher, runtimeUrl = null, notify, links, github = {} },
) => {
  const deps = () => {
    if (!publisher) throw unavailable();
    return { db, storage, publisher, runtimeUrl };
  };

  app.post(
    '/projects/:projectId/publish',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'publishProject',
        summary: 'Build the site and put it online at its address',
        params: projectParamsSchema,
        response: { 200: publishResultSchema, ...publishErrors },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId } = request.params;
      const result = await publishProject(deps(), user.id, projectId);
      void notify?.(projectId, 'published', result);
      return result;
    },
  );

  app.post(
    '/projects/:projectId/unpublish',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'unpublishProject',
        summary: 'Take the site offline',
        description:
          'The files leave the address and the own domain. The project, its publications, its address and its own domain stay, so publishing again brings the site back. Editors and owners.',
        params: projectParamsSchema,
        response: {
          204: z.null(),
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          409: errorSchema.describe('The site is not online (`not_published`).'),
          502: errorSchema.describe(
            'The host did not remove the files (`unpublish_failed`); the site stays online.',
          ),
          503: publishErrors[503],
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      await unpublishProject(deps(), user.id, request.params.projectId);
      return reply.status(204).send(null);
    },
  );

  app.get(
    '/projects/:projectId/export',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'exportSite',
        summary: 'Download the site as a ZIP',
        description:
          'The site as it is now, built as it would go online, in one ZIP to host anywhere. Nothing goes online. Needs the role editor or owner; works without publishing set up.',
        params: projectParamsSchema,
        response: {
          400: publishErrors[400],
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const download = await exportProject(
        { db, storage, runtimeUrl },
        user.id,
        request.params.projectId,
      );
      // The name is made of letters, digits, "_" and "-" only, so it needs no quoting rules.
      // Fastify sends a Buffer as it is, past the JSON schemas of the answers (all errors here).
      const zip = Buffer.from(download.bytes) as unknown as never;
      return reply
        .header('content-type', 'application/zip')
        .header('content-disposition', `attachment; filename="${download.fileName}"`)
        .header('cache-control', 'no-store')
        .send(zip);
    },
  );

  app.post(
    '/projects/:projectId/github-repository',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'createGitHubRepository',
        summary: 'Put the site in a new GitHub repository of the signed-in person',
        description:
          'Builds the site as it would go online and pushes it to a new repository of the person whose GitHub token is sent, with a README about the site and a licence, optionally with GitHub Pages. The repository is remembered for later pushes. The token is used for this request only. Needs the role editor or owner; works without publishing set up.',
        params: projectParamsSchema,
        body: newGitHubRepositorySchema,
        response: {
          200: gitHubRepositorySchema,
          400: errorSchema.describe(
            'The site cannot be built (`invalid_site`) or GitHub refused the name (`github_bad_name`).',
          ),
          401: errors.unauthorized,
          403: errorSchema.describe(
            'The role is too low (`forbidden`), or the GitHub token may not create repositories (`github_forbidden`).',
          ),
          404: errors.notFound,
          409: errorSchema.describe(
            'The person has a repository of that name (`github_name_taken`), or the project has a repository (`github_already_linked`).',
          ),
          422: errorSchema.describe(
            'GitHub refused the token: missing, expired or revoked (`github_token_invalid`).',
          ),
          502: errorSchema.describe(
            'GitHub could not be reached (`github_unreachable`) or failed (`github_failed`); `repositoryUrl` when the repository was made.',
          ),
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return createGitHubRepositoryFor(
        { db, storage, runtimeUrl },
        github,
        user.id,
        request.params.projectId,
        request.body,
      );
    },
  );

  app.get(
    '/projects/:projectId/github-repository',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'getGitHubRepository',
        summary: 'The GitHub repository the changes of the site go to',
        description: 'null when the project has none. Any role.',
        params: projectParamsSchema,
        response: {
          200: z
            .object({ repository: linkedGitHubRepositorySchema.nullable() })
            .meta({ id: 'GitHubRepositoryResult' }),
          401: errors.unauthorized,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return { repository: await getGitHubRepository(db, user.id, request.params.projectId) };
    },
  );

  app.patch(
    '/projects/:projectId/github-repository',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'setGitHubPush',
        summary: 'Choose when changes go to GitHub by themselves',
        params: projectParamsSchema,
        body: z.object({ push: gitHubPushMode }).meta({ id: 'GitHubPushSettings' }),
        response: {
          200: linkedGitHubRepositorySchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errorSchema.describe('No such project, or no repository (`github_not_linked`).'),
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return setGitHubPush(db, user.id, request.params.projectId, request.body.push);
    },
  );

  app.delete(
    '/projects/:projectId/github-repository',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'unlinkGitHubRepository',
        summary: 'Stop sending changes to the GitHub repository',
        description: 'The repository stays on GitHub. Needs the role editor or owner.',
        params: projectParamsSchema,
        response: {
          204: z.null(),
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      await unlinkGitHub(db, user.id, request.params.projectId);
      return reply.status(204).send(null);
    },
  );

  app.post(
    '/projects/:projectId/github-repository/push',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'pushToGitHub',
        summary: 'Send the site as it is now to its GitHub repository',
        description:
          'One commit on the branch that says what changed; none when nothing changed. Files the site did not write are left alone, and nothing is forced. The token is used for this request only. Needs the role editor or owner.',
        params: projectParamsSchema,
        body: z.object({ token: gitHubToken }).meta({ id: 'GitHubPushRequest' }),
        response: {
          200: gitHubPushSchema,
          400: publishErrors[400],
          401: errors.unauthorized,
          403: errorSchema.describe(
            'The role is too low (`forbidden`), or the GitHub token may not write there (`github_forbidden`).',
          ),
          404: errorSchema.describe(
            'No such project, no repository (`github_not_linked`), or it is gone from GitHub (`github_repository_missing`).',
          ),
          422: errorSchema.describe(
            'GitHub refused the token: missing, expired or revoked (`github_token_invalid`).',
          ),
          502: errorSchema.describe(
            'GitHub could not be reached (`github_unreachable`) or failed (`github_failed`).',
          ),
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return pushToGitHub(
        { db, storage, runtimeUrl },
        github,
        user.id,
        request.params.projectId,
        request.body.token,
      );
    },
  );

  app.get(
    '/projects/:projectId/site-check',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'getSiteCheck',
        summary: 'The last check of the site that is online',
        description: 'null when the publication online now has not been checked yet. Any role.',
        params: projectParamsSchema,
        response: {
          200: z.object({ check: siteCheckSchema.nullable() }).meta({ id: 'SiteCheckResult' }),
          401: errors.unauthorized,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return { check: await getSiteCheck(db, user.id, request.params.projectId) };
    },
  );

  app.post(
    '/projects/:projectId/site-check',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'runSiteCheck',
        summary: 'Check the site that is online',
        description:
          'Builds the publication online now again and reads its files: links and pictures that lead nowhere, missing places on pages, titles, main headings, descriptions of pictures, heavy pages and pictures; tries up to 40 links to other sites (public addresses only). The report is kept with the publication. Needs the role editor or owner.',
        params: projectParamsSchema,
        response: {
          200: siteCheckSchema,
          400: publishErrors[400],
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          409: errorSchema.describe('The site is not online (`not_published`).'),
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return runSiteCheck({ db, storage, runtimeUrl, links }, user.id, request.params.projectId);
    },
  );

  app.get(
    '/projects/:projectId/publications',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'listPublications',
        summary: 'Earlier publications, newest first',
        params: projectParamsSchema,
        response: {
          200: publicationListSchema,
          401: errors.unauthorized,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return { items: await listPublications(db, user.id, request.params.projectId) };
    },
  );

  app.post(
    '/projects/:projectId/publications/:publicationId/restore',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'restorePublication',
        summary: 'Put an earlier publication online again',
        params: publicationParamsSchema,
        response: { 200: publishResultSchema, ...publishErrors },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, publicationId } = request.params;
      const result = await restorePublication(deps(), user.id, projectId, publicationId);
      void notify?.(projectId, 'published', result);
      return result;
    },
  );
};
