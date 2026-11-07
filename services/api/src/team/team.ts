import { createHash, randomBytes } from 'node:crypto';

import { and, asc, eq, sql } from 'drizzle-orm';

import type { SessionUser } from '../auth/sessions.js';
import type { Database, Executor } from '../db/client.js';
import { invitations, projectMembers, projects, type Role, users } from '../db/schema.js';
import { forbidden, HttpError, notFound } from '../errors.js';
import type { Email, Mailer } from '../mail.js';
import { addProjectMember, findRole, hasRole, requireRole } from '../projects/members.js';

/**
 * The team of a site (Management tab, A17): the people who work on it and the open invitations.
 * Everybody on the team can see it; only the owner changes it. The owner's own place never
 * changes, and anybody may leave a team they are on.
 */

/** The roles an invitation or a role change may give: there is one owner, who made the site. */
export type TeamRole = Exclude<Role, 'owner'>;

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** This person is the one asking. */
  you: boolean;
}

export interface Invitation {
  id: string;
  email: string;
  role: Role;
}

export interface Team {
  members: TeamMember[];
  invitations: Invitation[];
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** E-mail addresses are kept trimmed and in lower case, like `users.email`. */
export function normalEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** The team as `userId` sees it: the owner first, then the others in the order they joined. */
async function teamOf(db: Executor, projectId: string, userId: string): Promise<Team> {
  const members = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: projectMembers.role,
    })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(eq(projectMembers.projectId, projectId))
    .orderBy(
      sql`case ${projectMembers.role} when 'owner' then 0 else 1 end`,
      asc(projectMembers.createdAt),
      asc(users.email),
    );
  const open = await db
    .select({ id: invitations.id, email: invitations.email, role: invitations.role })
    .from(invitations)
    .where(eq(invitations.projectId, projectId))
    .orderBy(asc(invitations.createdAt), asc(invitations.email));
  return {
    members: members.map((member) => ({ ...member, you: member.id === userId })),
    invitations: open,
  };
}

/** The team of a project; every member may see it. */
export async function getTeam(db: Database, userId: string, projectId: string): Promise<Team> {
  await requireRole(db, userId, projectId, 'viewer');
  return teamOf(db, projectId, userId);
}

/**
 * Invites someone by e-mail (owner only). Inviting the same address again changes the role of
 * the invitation; an address of somebody on the team already is `already_member`.
 */
export async function invite(
  db: Database,
  user: SessionUser,
  projectId: string,
  request: { email: string; role: TeamRole },
  delivery: InvitationDelivery,
): Promise<Team> {
  const userId = user.id;
  await requireRole(db, userId, projectId, 'owner');
  const email = normalEmail(request.email);
  const [member] = await db
    .select({ id: users.id })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(and(eq(projectMembers.projectId, projectId), eq(users.email, email)))
    .limit(1);
  if (member) {
    throw new HttpError(400, 'already_member', 'This person is on the team already');
  }
  // A new secret every time: inviting again sends a new link and the old one stops working.
  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashInvitationToken(token);
  await db
    .insert(invitations)
    .values({ projectId, email, role: request.role, tokenHash, invitedBy: userId })
    .onConflictDoUpdate({
      target: [invitations.projectId, invitations.email],
      set: { role: request.role, tokenHash, invitedBy: userId, createdAt: sql`now()` },
    });
  const [project] = await db
    .select({ name: projects.name })
    .from(projects)
    .where(eq(projects.id, projectId));
  try {
    await delivery.mailer.send(
      invitationEmail({
        to: email,
        inviter: user.name,
        project: project?.name ?? '',
        role: request.role,
        link: `${delivery.studioUrl}/join/${token}`,
      }),
    );
  } catch {
    // The invitation stays; inviting the same address again sends a new e-mail.
    throw new HttpError(502, 'email_failed', 'The invitation could not be sent');
  }
  return teamOf(db, projectId, userId);
}

/** How invitations reach people: the mailer and the studio's address for the link. */
export interface InvitationDelivery {
  mailer: Mailer;
  studioUrl: string;
}

const roleNames: Record<TeamRole, string> = { editor: 'редактор', viewer: 'наблюдател' };

/** The e-mail of an invitation, in Bulgarian like the studio. */
export function invitationEmail(invitation: {
  to: string;
  inviter: string;
  project: string;
  role: TeamRole;
  link: string;
}): Email {
  return {
    to: invitation.to,
    subject: `Покана за сайта „${invitation.project}“`,
    text: [
      `${invitation.inviter} ви кани да работите по сайта „${invitation.project}“ като ` +
        `${roleNames[invitation.role]}.`,
      '',
      'Отворете връзката и влезте в профила си, за да приемете поканата:',
      invitation.link,
      '',
      'Ако не очаквате тази покана, просто не обръщайте внимание на писмото.',
    ].join('\n'),
  };
}

/** Only the SHA-256 of the secret of a link is kept, like session tokens. */
export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Cancels an open invitation (owner only). */
export async function cancelInvitation(
  db: Database,
  userId: string,
  projectId: string,
  invitationId: string,
): Promise<Team> {
  await requireRole(db, userId, projectId, 'owner');
  const removed = uuidPattern.test(invitationId)
    ? await db
        .delete(invitations)
        .where(and(eq(invitations.id, invitationId), eq(invitations.projectId, projectId)))
        .returning({ id: invitations.id })
    : [];
  if (removed.length === 0) throw notFound('Invitation');
  return teamOf(db, projectId, userId);
}

/** The role of a member of the project, or 404 when the id is not one of its people. */
async function memberRole(db: Executor, projectId: string, memberId: string): Promise<Role> {
  if (!uuidPattern.test(memberId)) throw notFound('Member');
  const [row] = await db
    .select({ role: projectMembers.role })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, memberId)));
  if (!row) throw notFound('Member');
  return row.role;
}

const ownerStays = () =>
  new HttpError(400, 'owner_role', 'The owner of a site always stays its owner');

/** Changes the role of a member (owner only); the owner's own role never changes. */
export async function changeRole(
  db: Database,
  userId: string,
  projectId: string,
  memberId: string,
  role: TeamRole,
): Promise<Team> {
  await requireRole(db, userId, projectId, 'owner');
  if ((await memberRole(db, projectId, memberId)) === 'owner') throw ownerStays();
  await addProjectMember(db, projectId, memberId, role);
  return teamOf(db, projectId, userId);
}

/**
 * Removes someone from the team: the owner may remove anybody but themselves, and every member
 * may leave. Somebody who left sees the project no more, so their answer is the empty team.
 */
export async function removeMember(
  db: Database,
  userId: string,
  projectId: string,
  memberId: string,
): Promise<Team> {
  const role = await requireRole(db, userId, projectId, 'viewer');
  const leaving = memberId === userId;
  if (!leaving && role !== 'owner') throw forbidden();
  if ((await memberRole(db, projectId, memberId)) === 'owner') throw ownerStays();
  await db
    .delete(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, memberId)));
  return leaving ? { members: [], invitations: [] } : teamOf(db, projectId, userId);
}

export interface InvitationDetails {
  projectId: string;
  projectName: string;
  role: TeamRole;
  /** The name of the person who invited, when their account still exists. */
  invitedBy: string | null;
}

/** What an invitation link offers, for the studio's page before accepting. 404 if unknown. */
export async function getInvitation(db: Database, token: string): Promise<InvitationDetails> {
  const [row] = await db
    .select({
      projectId: invitations.projectId,
      projectName: projects.name,
      role: invitations.role,
      invitedBy: users.name,
    })
    .from(invitations)
    .innerJoin(projects, eq(projects.id, invitations.projectId))
    .leftJoin(users, eq(users.id, invitations.invitedBy))
    .where(eq(invitations.tokenHash, hashInvitationToken(token)));
  if (!row) throw notFound('Invitation');
  return { ...row, role: row.role as TeamRole };
}

/**
 * Accepts an invitation link: the signed-in person joins the team with its role, and the link
 * stops working. Whoever has the link may use it, as with a key; the e-mail address only says
 * where it was sent. A higher role the person has already is kept. 404 if the link is unknown
 * or was used.
 */
export async function acceptInvitation(
  db: Database,
  userId: string,
  token: string,
): Promise<{ projectId: string; role: Role }> {
  return db.transaction(async (tx) => {
    const [invitation] = await tx
      .delete(invitations)
      .where(eq(invitations.tokenHash, hashInvitationToken(token)))
      .returning({ projectId: invitations.projectId, role: invitations.role });
    if (!invitation) throw notFound('Invitation');
    const { projectId, role } = invitation;
    const current = await findRole(tx, userId, projectId);
    if (current && hasRole(current, role)) return { projectId, role: current };
    await addProjectMember(tx, projectId, userId, role);
    return { projectId, role };
  });
}
