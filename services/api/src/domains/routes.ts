import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import { domainStatuses } from '../db/schema.js';
import { errorSchema, errors, projectParamsSchema } from '../schemas.js';
import { checkDomain, type DomainDeps, getDomain, removeDomain, setDomain } from './domains.js';

const dnsRecordSchema = z
  .object({
    type: z.enum(['A', 'CNAME', 'TXT']),
    name: z.string().describe('Relative to the domain: `@` is the domain itself.'),
    value: z.string(),
  })
  .meta({ id: 'DnsRecord' });

const customDomainSchema = z
  .object({
    name: z.string(),
    status: z.enum(domainStatuses),
    records: z.array(dnsRecordSchema),
  })
  .meta({ id: 'CustomDomain' });

const domainStateSchema = z
  .object({
    address: z.string().describe("The site's own subdomain address."),
    custom: customDomainSchema.nullable(),
  })
  .meta({ id: 'DomainState' });

const domainRequestSchema = z
  .object({ name: z.string().max(253, 'too_long') })
  .meta({ id: 'DomainRequest' });

const unavailable = errorSchema.describe('Publishing is not set up (`publishing_unavailable`).');
const taken = errorSchema.describe('Another site uses this domain (`domain_taken`).');

export const domainRoutes: FastifyPluginAsyncZod<DomainDeps> = async (app, deps) => {
  const { db } = deps;

  app.get(
    '/projects/:projectId/domain',
    {
      schema: {
        tags: ['domain'],
        operationId: 'getDomain',
        summary: 'The address of the site and its own domain, if any',
        description: 'For everybody on the team.',
        params: projectParamsSchema,
        response: {
          200: domainStateSchema,
          401: errors.unauthorized,
          404: errors.notFound,
          503: unavailable,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return getDomain(deps, user.id, request.params.projectId);
    },
  );

  app.put(
    '/projects/:projectId/domain',
    {
      schema: {
        tags: ['domain'],
        operationId: 'setDomain',
        summary: 'Start using an own domain; answers with the DNS records to add',
        description:
          'Owner only. The name is kept in lower case, without `www.`, Cyrillic names as ' +
          '`xn--…` (`fields.name: invalid` for anything that is not a domain). The records: ' +
          "`A @` (the sites' server, when it has a fixed address), `CNAME www` (the site's " +
          'subdomain) and `TXT _ssb` (proves the domain is yours).',
        params: projectParamsSchema,
        body: domainRequestSchema,
        response: {
          200: domainStateSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          409: taken,
          503: unavailable,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return setDomain(deps, user.id, request.params.projectId, request.body.name);
    },
  );

  app.delete(
    '/projects/:projectId/domain',
    {
      schema: {
        tags: ['domain'],
        operationId: 'removeDomain',
        summary: 'Stop using the own domain',
        description: 'Owner only. The site stays at its subdomain.',
        params: projectParamsSchema,
        response: {
          200: domainStateSchema,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          503: unavailable,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return removeDomain(deps, user.id, request.params.projectId);
    },
  );

  app.post(
    '/projects/:projectId/domain/check',
    {
      schema: {
        tags: ['domain'],
        operationId: 'checkDomain',
        summary: 'Check whether the DNS records are in place',
        description:
          'Editors and the owner. Active while the TXT record is found and `www` (or the ' +
          'domain itself) leads to the site; the next publish then uses `https://www.<name>/` ' +
          'as the address of its pages.',
        params: projectParamsSchema,
        response: {
          200: domainStateSchema,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          409: taken,
          503: unavailable,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return checkDomain(deps, user.id, request.params.projectId);
    },
  );
};
