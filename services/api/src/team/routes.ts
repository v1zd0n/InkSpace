import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { errors, projectParamsSchema, roleSchema } from '../schemas.js';
import type { Mailer } from '../mail.js';
import {
  acceptInvitation,
  cancelInvitation,
  changeRole,
  getInvitation,
  getTeam,
  invite,
  removeMember,
} from './team.js';

const teamRoleSchema = z.enum(['editor', 'viewer']);

export const teamMemberSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    role: roleSchema,
    you: z.boolean().describe('This person is the one asking.'),
  })
  .meta({ id: 'TeamMember' });

export const invitationSchema = z
  .object({ id: z.string(), email: z.string(), role: roleSchema })
  .meta({ id: 'Invitation' });

export const teamSchema = z
  .object({ members: z.array(teamMemberSchema), invitations: z.array(invitationSchema) })
  .meta({ id: 'Team' });

export const invitationRequestSchema = z
  .object({
    email: z.email('invalid_email').max(254, 'too_long'),
    role: teamRoleSchema,
  })
  .meta({ id: 'InvitationRequest' });

export const roleChangeSchema = z.object({ role: teamRoleSchema }).meta({ id: 'RoleChange' });

const invitationParamsSchema = projectParamsSchema.extend({ invitationId: z.string().min(1) });
const memberParamsSchema = projectParamsSchema.extend({ memberId: z.string().min(1) });
const tokenParamsSchema = z.object({ token: z.string().min(1).max(200) });

export const invitationDetailsSchema = z
  .object({
    projectId: z.string(),
    projectName: z.string(),
    role: teamRoleSchema,
    invitedBy: z.string().nullable().describe('Who invited, while their account exists.'),
  })
  .meta({ id: 'InvitationDetails' });

export const acceptedInvitationSchema = z
  .object({
    projectId: z.string(),
    role: roleSchema.describe('The role on the team now (a higher one the person had stays).'),
  })
  .meta({ id: 'AcceptedInvitation' });

const changeErrors = {
  401: errors.unauthorized,
  403: errors.forbidden.describe('Only the owner changes the team (`forbidden`).'),
  404: errors.notFound,
};

export interface TeamOptions {
  db: Database;
  mailer: Mailer;
  /** Where the studio is: invitation links point to `<studioUrl>/join/<secret>`. */
  studioUrl: string;
}

export const teamRoutes: FastifyPluginAsyncZod<TeamOptions> = async (
  app,
  { db, mailer, studioUrl },
) => {
  app.get(
    '/projects/:projectId/team',
    {
      schema: {
        tags: ['team'],
        operationId: 'getTeam',
        summary: 'People who work on the site, and open invitations',
        description: 'Every member may see the team.',
        params: projectParamsSchema,
        response: { 200: teamSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return getTeam(db, user.id, request.params.projectId);
    },
  );

  app.post(
    '/projects/:projectId/team/invitations',
    {
      schema: {
        tags: ['team'],
        operationId: 'invite',
        summary: 'Invite someone by email',
        description:
          'Owner only. The person joins with this role when they sign in with this address. ' +
          'Inviting an address again changes the role; an address of a member is ' +
          '`already_member`.',
        params: projectParamsSchema,
        body: invitationRequestSchema,
        response: {
          201: teamSchema,
          400: errors.validationFailed.describe(
            'The request is invalid (`validation_failed`), or the person is on the team ' +
              'already (`already_member`).',
          ),
          ...changeErrors,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const team = await invite(db, user, request.params.projectId, request.body, {
        mailer,
        studioUrl,
      });
      return reply.code(201).send(team);
    },
  );

  app.delete(
    '/projects/:projectId/team/invitations/:invitationId',
    {
      schema: {
        tags: ['team'],
        operationId: 'cancelInvitation',
        summary: 'Cancel an invitation',
        description: 'Owner only.',
        params: invitationParamsSchema,
        response: { 200: teamSchema, ...changeErrors },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, invitationId } = request.params;
      return cancelInvitation(db, user.id, projectId, invitationId);
    },
  );

  app.patch(
    '/projects/:projectId/team/members/:memberId',
    {
      schema: {
        tags: ['team'],
        operationId: 'changeRole',
        summary: "Change a person's role",
        description: "Owner only. The owner's own role never changes (`owner_role`).",
        params: memberParamsSchema,
        body: roleChangeSchema,
        response: {
          200: teamSchema,
          400: errors.validationFailed.describe(
            'The request is invalid (`validation_failed`), or it would change the owner ' +
              '(`owner_role`).',
          ),
          ...changeErrors,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, memberId } = request.params;
      return changeRole(db, user.id, projectId, memberId, request.body.role);
    },
  );

  app.delete(
    '/projects/:projectId/team/members/:memberId',
    {
      schema: {
        tags: ['team'],
        operationId: 'removeMember',
        summary: 'Remove someone from the team',
        description:
          'The owner removes others; every member may remove themselves (leave). The owner ' +
          'never leaves (`owner_role`). Somebody who left gets an empty team.',
        params: memberParamsSchema,
        response: {
          200: teamSchema,
          400: errors.validationFailed.describe('The owner cannot leave (`owner_role`).'),
          ...changeErrors,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, memberId } = request.params;
      return removeMember(db, user.id, projectId, memberId);
    },
  );
  app.get(
    '/invitations/:token',
    {
      schema: {
        tags: ['team'],
        operationId: 'getInvitation',
        summary: 'What an invitation link offers: the site, the role and who invited',
        description: 'For any signed-in person who has the link (its secret is the token).',
        params: tokenParamsSchema,
        response: { 200: invitationDetailsSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      await requireUser(db, request);
      return getInvitation(db, request.params.token);
    },
  );

  app.post(
    '/invitations/:token/accept',
    {
      schema: {
        tags: ['team'],
        operationId: 'acceptInvitation',
        summary: 'Join the team of an invitation link; the link stops working',
        params: tokenParamsSchema,
        response: {
          200: acceptedInvitationSchema,
          401: errors.unauthorized,
          404: errors.notFound.describe('The link is unknown or was used (`not_found`).'),
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return acceptInvitation(db, user.id, request.params.token);
    },
  );
};
