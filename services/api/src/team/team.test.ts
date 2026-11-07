import { beforeEach, describe, expect, it } from 'vitest';

import { invitations } from '../db/schema.js';
import { type Email, type Mailer } from '../mail.js';
import { addProjectMember } from '../projects/members.js';
import { createProject, registerUser, type TestUser, useTestApp } from '../test/helpers.js';
import { hashInvitationToken, invitationEmail, normalEmail, type Team } from './team.js';

/** Keeps the e-mails; `failing` makes it throw, like a provider that is down. */
const mailer: Mailer & { sent: Email[]; failing: boolean } = {
  sent: [],
  failing: false,
  async send(email) {
    if (this.failing) throw new Error('provider down');
    this.sent.push(email);
  },
};

describe('team', () => {
  const context = useTestApp({ mailer, studioUrl: 'https://studio.test' });

  beforeEach(() => {
    mailer.sent = [];
    mailer.failing = false;
  });

  async function site() {
    const owner = await registerUser(context.app, { name: 'Ана' });
    const editor = await registerUser(context.app, { name: 'Борис' });
    const viewer = await registerUser(context.app, { name: 'Вера' });
    const stranger = await registerUser(context.app);
    const project = await createProject(context.app, owner);
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    const base = `/api/projects/${project.id}/team`;
    return { owner, editor, viewer, stranger, project, base };
  }

  function call(
    user: TestUser,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
  ) {
    return context.app.inject({ method, url, cookies: user.cookies, payload });
  }

  it('every member sees the team, the owner first, and which one they are', async () => {
    const { owner, editor, viewer, base } = await site();
    for (const user of [owner, editor, viewer]) {
      const response = await call(user, 'GET', base);
      expect(response.statusCode).toBe(200);
      const team = response.json<Team>();
      expect(team.members.map((member) => [member.name, member.role, member.you])).toEqual([
        ['Ана', 'owner', user === owner],
        ['Борис', 'editor', user === editor],
        ['Вера', 'viewer', user === viewer],
      ]);
      expect(team.members[0]).toMatchObject({ id: owner.id, email: owner.email });
      expect(team.invitations).toEqual([]);
    }
  });

  it('people who are not on the team cannot find it', async () => {
    const { stranger, base } = await site();
    expect((await call(stranger, 'GET', base)).statusCode).toBe(404);
    expect(
      (await call(stranger, 'POST', `${base}/invitations`, { email: 'x@y.bg', role: 'editor' }))
        .statusCode,
    ).toBe(404);
    const anonymous = await context.app.inject({ method: 'GET', url: base });
    expect(anonymous.statusCode).toBe(401);
  });

  it('the owner invites by e-mail; the same address again changes the role', async () => {
    const { owner, base } = await site();
    const first = await call(owner, 'POST', `${base}/invitations`, {
      email: 'Gosho@Primer.BG',
      role: 'editor',
    });
    expect(first.statusCode).toBe(201);
    expect(first.json<Team>().invitations).toEqual([
      { id: expect.any(String), email: 'gosho@primer.bg', role: 'editor' },
    ]);
    const again = await call(owner, 'POST', `${base}/invitations`, {
      email: 'gosho@primer.bg',
      role: 'viewer',
    });
    expect(again.json<Team>().invitations).toEqual([
      { id: first.json<Team>().invitations[0]?.id, email: 'gosho@primer.bg', role: 'viewer' },
    ]);
  });

  it('checks invitations: a valid address, no owners, nobody on the team already', async () => {
    const { owner, editor, base } = await site();
    const bad = await call(owner, 'POST', `${base}/invitations`, {
      email: 'not-an-address',
      role: 'owner',
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toMatchObject({
      code: 'validation_failed',
      fields: { email: 'invalid_email', role: 'invalid' },
    });
    const member = await call(owner, 'POST', `${base}/invitations`, {
      email: editor.email.toUpperCase(),
      role: 'viewer',
    });
    expect(member.statusCode).toBe(400);
    expect(member.json()).toMatchObject({ code: 'already_member' });
  });

  it('only the owner changes the team', async () => {
    const { editor, viewer, base } = await site();
    const tries = [
      call(editor, 'POST', `${base}/invitations`, { email: 'x@y.bg', role: 'viewer' }),
      call(editor, 'PATCH', `${base}/members/${viewer.id}`, { role: 'editor' }),
      call(editor, 'DELETE', `${base}/members/${viewer.id}`),
      call(viewer, 'DELETE', `${base}/members/${editor.id}`),
    ];
    for (const response of await Promise.all(tries)) {
      expect(response.statusCode).toBe(403);
    }
  });

  it('the owner cancels an invitation; unknown ones are 404', async () => {
    const { owner, base } = await site();
    const invited = await call(owner, 'POST', `${base}/invitations`, {
      email: 'gosho@primer.bg',
      role: 'editor',
    });
    const id = invited.json<Team>().invitations[0]?.id;
    const cancelled = await call(owner, 'DELETE', `${base}/invitations/${id}`);
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json<Team>().invitations).toEqual([]);
    expect((await call(owner, 'DELETE', `${base}/invitations/${id}`)).statusCode).toBe(404);
    expect((await call(owner, 'DELETE', `${base}/invitations/nonsense`)).statusCode).toBe(404);
  });

  it("the owner changes roles and removes people, but never the owner's own place", async () => {
    const { owner, editor, viewer, project, base } = await site();
    const changed = await call(owner, 'PATCH', `${base}/members/${viewer.id}`, { role: 'editor' });
    expect(changed.statusCode).toBe(200);
    expect(changed.json<Team>().members.find((m) => m.id === viewer.id)?.role).toBe('editor');

    const removed = await call(owner, 'DELETE', `${base}/members/${editor.id}`);
    expect(removed.json<Team>().members.map((m) => m.id)).toEqual([owner.id, viewer.id]);
    expect((await call(editor, 'GET', `/api/projects/${project.id}`)).statusCode).toBe(404);

    for (const response of [
      await call(owner, 'PATCH', `${base}/members/${owner.id}`, { role: 'viewer' }),
      await call(owner, 'DELETE', `${base}/members/${owner.id}`),
    ]) {
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ code: 'owner_role' });
    }
    expect(
      (await call(owner, 'PATCH', `${base}/members/${editor.id}`, { role: 'viewer' })).statusCode,
    ).toBe(404);
    expect((await call(owner, 'DELETE', `${base}/members/nonsense`)).statusCode).toBe(404);
  });

  it('a member may leave the team', async () => {
    const { owner, viewer, base } = await site();
    const left = await call(viewer, 'DELETE', `${base}/members/${viewer.id}`);
    expect(left.statusCode).toBe(200);
    expect(left.json()).toEqual({ members: [], invitations: [] });
    const team = (await call(owner, 'GET', base)).json<Team>();
    expect(team.members.map((m) => m.id)).not.toContain(viewer.id);
  });

  /** The secret of the link in the last invitation e-mail. */
  function lastLinkToken(): string {
    const text = mailer.sent.at(-1)?.text ?? '';
    const token = /https:\/\/studio\.test\/join\/([\w-]+)/.exec(text)?.[1];
    if (!token) throw new Error(`no invitation link in: ${text}`);
    return token;
  }

  it('an invitation e-mail carries a secret link to the studio', async () => {
    const { owner, project, base } = await site();
    await call(owner, 'POST', `${base}/invitations`, { email: 'Gosho@Primer.BG', role: 'editor' });
    expect(mailer.sent).toEqual([
      {
        to: 'gosho@primer.bg',
        subject: `Покана за сайта „${project.name}“`,
        text: expect.stringContaining(
          `Ана ви кани да работите по сайта „${project.name}“ като редактор.`,
        ),
      },
    ]);
    const token = lastLinkToken();
    expect(token).toHaveLength(43);
    // Only its hash is kept.
    const [row] = await context.db.select().from(invitations);
    expect(row?.tokenHash).toBe(hashInvitationToken(token));
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it('whoever opens the link signed in sees the offer and joins with its role', async () => {
    const { owner, stranger, project, base } = await site();
    await call(owner, 'POST', `${base}/invitations`, { email: 'gosho@primer.bg', role: 'editor' });
    const token = lastLinkToken();

    const anonymous = await context.app.inject({ method: 'GET', url: `/api/invitations/${token}` });
    expect(anonymous.statusCode).toBe(401);
    const offer = await call(stranger, 'GET', `/api/invitations/${token}`);
    expect(offer.statusCode).toBe(200);
    expect(offer.json()).toEqual({
      projectId: project.id,
      projectName: project.name,
      role: 'editor',
      invitedBy: 'Ана',
    });

    const accepted = await call(stranger, 'POST', `/api/invitations/${token}/accept`);
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json()).toEqual({ projectId: project.id, role: 'editor' });
    expect((await call(stranger, 'GET', `/api/projects/${project.id}`)).json()).toMatchObject({
      role: 'editor',
    });
    const team = (await call(owner, 'GET', base)).json<Team>();
    expect(team.invitations).toEqual([]);
    expect(team.members.map((m) => m.id)).toContain(stranger.id);

    // A link works once.
    expect((await call(stranger, 'POST', `/api/invitations/${token}/accept`)).statusCode).toBe(404);
    expect((await call(stranger, 'GET', `/api/invitations/${token}`)).statusCode).toBe(404);
    expect((await call(stranger, 'GET', '/api/invitations/nonsense')).statusCode).toBe(404);
  });

  it('inviting again sends a new link and the old one stops working', async () => {
    const { owner, stranger, base } = await site();
    await call(owner, 'POST', `${base}/invitations`, { email: 'gosho@primer.bg', role: 'editor' });
    const old = lastLinkToken();
    await call(owner, 'POST', `${base}/invitations`, { email: 'gosho@primer.bg', role: 'viewer' });
    const fresh = lastLinkToken();
    expect(fresh).not.toBe(old);
    expect((await call(stranger, 'POST', `/api/invitations/${old}/accept`)).statusCode).toBe(404);
    expect((await call(stranger, 'POST', `/api/invitations/${fresh}/accept`)).json()).toMatchObject(
      { role: 'viewer' },
    );
  });

  it('a member who accepts keeps a higher role they have', async () => {
    const { owner, editor, viewer, project } = await site();
    for (const [member, role, after] of [
      [editor, 'viewer', 'editor'],
      [viewer, 'editor', 'editor'],
    ] as const) {
      await context.db.insert(invitations).values({
        projectId: project.id,
        email: `${role}-${member.id}@primer.bg`,
        role,
        tokenHash: hashInvitationToken(`token-${member.id}`),
        invitedBy: owner.id,
      });
      const accepted = await call(member, 'POST', `/api/invitations/token-${member.id}/accept`);
      expect(accepted.json()).toEqual({ projectId: project.id, role: after });
    }
  });

  it('an e-mail that cannot be sent is 502 and keeps the invitation', async () => {
    const { owner, base } = await site();
    mailer.failing = true;
    const response = await call(owner, 'POST', `${base}/invitations`, {
      email: 'gosho@primer.bg',
      role: 'editor',
    });
    expect(response.statusCode).toBe(502);
    expect(response.json()).toMatchObject({ code: 'email_failed' });
    expect((await call(owner, 'GET', base)).json<Team>().invitations).toHaveLength(1);
  });

  it('normalEmail trims and lower-cases', () => {
    expect(normalEmail('  Ana@Primer.BG ')).toBe('ana@primer.bg');
  });

  it('invitationEmail names the role in Bulgarian and ends with the link', () => {
    const email = invitationEmail({
      to: 'ana@primer.bg',
      inviter: 'Борис',
      project: 'Пекарна',
      role: 'viewer',
      link: 'https://studio.test/join/abc',
    });
    expect(email.text).toContain('като наблюдател.');
    expect(email.text).toContain('\nhttps://studio.test/join/abc\n');
  });
});
