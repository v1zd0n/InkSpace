import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { useTestApp } from './test/helpers.js';

const methods = ['get', 'post', 'put', 'patch', 'delete'] as const;

/**
 * Endpoints of the contract that a later task builds. Remove a line when its endpoint exists;
 * a test below fails if a line names an endpoint the contract no longer has.
 */
const notBuiltYet = [
  // Publishing (B8 and later)
  'post /projects/{projectId}/publish',
  'get /projects/{projectId}/publications',
  'post /projects/{projectId}/publications/{publicationId}/restore',
  // SEO settings of a page (B7 builds the output; the endpoint comes later)
  'put /projects/{projectId}/pages/{pageId}/seo',
  // Management tab (A17): forms, domain, analytics, team, API keys, webhooks, modules
  'get /projects/{projectId}/forms/settings',
  'put /projects/{projectId}/forms/settings',
  'get /projects/{projectId}/forms',
  'get /projects/{projectId}/forms/{formId}/submissions',
  'get /projects/{projectId}/domain',
  'put /projects/{projectId}/domain',
  'delete /projects/{projectId}/domain',
  'post /projects/{projectId}/domain/check',
  'get /projects/{projectId}/analytics',
  'get /projects/{projectId}/team',
  'post /projects/{projectId}/team/invitations',
  'delete /projects/{projectId}/team/invitations/{invitationId}',
  'patch /projects/{projectId}/team/members/{memberId}',
  'delete /projects/{projectId}/team/members/{memberId}',
  'get /projects/{projectId}/api-keys',
  'post /projects/{projectId}/api-keys',
  'delete /projects/{projectId}/api-keys/{keyId}',
  'get /projects/{projectId}/webhooks',
  'post /projects/{projectId}/webhooks',
  'delete /projects/{projectId}/webhooks/{webhookId}',
  'get /projects/{projectId}/modules',
  'patch /projects/{projectId}/modules/{moduleId}',
  // Assistant and sketch helpers (services/agent, services/vision)
  'post /projects/{projectId}/assistant/chat',
  'post /projects/{projectId}/assistant/describe',
  'post /projects/{projectId}/assistant/alt-text',
  'post /projects/{projectId}/assistant/clean-text',
  'post /projects/{projectId}/sketch/photo',
  'post /projects/{projectId}/sketch/improve',
  // Blog (B19)
  'get /projects/{projectId}/posts',
  'post /projects/{projectId}/posts',
  'get /projects/{projectId}/posts/{postId}',
  'put /projects/{projectId}/posts/{postId}',
  'delete /projects/{projectId}/posts/{postId}',
  'post /projects/{projectId}/posts/{postId}/publish',
  'post /projects/{projectId}/posts/{postId}/unpublish',
  // Media uploads (B5)
  'post /projects/{projectId}/media',
  // Feedback reports
  'post /feedback',
];

interface OpenApiDocument {
  paths: Record<string, Partial<Record<(typeof methods)[number], unknown>>>;
  components?: { schemas?: Record<string, unknown> };
}

function endpoints(document: OpenApiDocument, prefix = ''): string[] {
  return Object.entries(document.paths).flatMap(([path, operations]) =>
    methods
      .filter((method) => operations[method])
      .map((method) => `${method} ${path.slice(prefix.length)}`),
  );
}

describe('OpenAPI', () => {
  const context = useTestApp();

  async function generated(): Promise<OpenApiDocument> {
    const response = await context.app.inject({ method: 'GET', url: '/api/openapi.json' });
    expect(response.statusCode).toBe(200);
    return response.json();
  }

  it('is generated from the Zod schemas, with named schemas', async () => {
    const document = await generated();
    expect(document).toMatchObject({ openapi: expect.stringMatching(/^3\./) });
    expect(Object.keys(document.components?.schemas ?? {})).toEqual(
      expect.arrayContaining(['User', 'Project', 'Error', 'VersionConflict', 'PageVersionList']),
    );
  });

  it('covers every endpoint of the contract in docs/api/openapi.yaml', async () => {
    const contractFile = new URL('../../../docs/api/openapi.yaml', import.meta.url);
    const contract = parse(await readFile(contractFile, 'utf8')) as OpenApiDocument;
    const ours = endpoints(await generated(), '/api');
    const expected = endpoints(contract).filter((endpoint) => !notBuiltYet.includes(endpoint));
    expect(ours).toEqual(expect.arrayContaining(expected));
    expect(expected).toContain('get /projects/{projectId}/pages/{pageId}/versions');
  });

  it('lists only real contract endpoints as not built yet', async () => {
    const contractFile = new URL('../../../docs/api/openapi.yaml', import.meta.url);
    const contract = parse(await readFile(contractFile, 'utf8')) as OpenApiDocument;
    expect(endpoints(contract)).toEqual(expect.arrayContaining(notBuiltYet));
  });

  it('shows the documentation page', async () => {
    const response = await context.app.inject({ method: 'GET', url: '/api/docs/' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/text\/html/);
  });
});
