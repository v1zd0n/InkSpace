import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { moduleRecords, projects } from '../db/schema.js';
import { addProjectMember } from '../projects/members.js';
import { createProject, registerUser, type TestProject, useTestApp } from '../test/helpers.js';
import { getAnalytics, localDate, periodDates } from './analytics.js';

describe('localDate and periodDates', () => {
  it('counts days in Bulgarian time', () => {
    // 23:30 UTC on 7 November is already 8 November in Sofia (UTC+2), 03:00 in summer (UTC+3).
    expect(localDate(new Date('2026-11-07T22:30:00Z'))).toBe('2026-11-08');
    expect(localDate(new Date('2026-11-07T21:30:00Z'))).toBe('2026-11-07');
    expect(localDate(new Date('2026-07-01T21:30:00Z'))).toBe('2026-07-02');
  });

  it('lists the days of a period, the oldest first, across months and leap days', () => {
    expect(periodDates('2026-11-08', 3)).toEqual(['2026-11-06', '2026-11-07', '2026-11-08']);
    expect(periodDates('2028-03-01', 2)).toEqual(['2028-02-29', '2028-03-01']);
    expect(periodDates('2026-01-01', 1)).toEqual(['2026-01-01']);
  });
});

describe('GET /projects/{id}/analytics', () => {
  const context = useTestApp();

  async function publishedSite() {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    await context.db
      .update(projects)
      .set({ publishedAt: new Date('2026-10-01T10:00:00Z') })
      .where(eq(projects.id, project.id));
    return { owner, project };
  }

  async function visit(project: TestProject, path: string, at: string, moduleId = 'visits') {
    await context.db.insert(moduleRecords).values({
      projectId: project.id,
      moduleId,
      collection: 'hits',
      data: { path },
      createdAt: new Date(at),
    });
  }

  it('adds up the visits per day, in Bulgarian time, and per page', async () => {
    const { owner, project } = await publishedSite();
    await visit(project, '/', '2026-11-06T09:00:00Z');
    await visit(project, '/', '2026-11-07T08:00:00Z');
    await visit(project, '/menu/', '2026-11-07T12:00:00Z');
    // Late on the 7th in UTC, but the 8th in Sofia.
    await visit(project, '/menu/', '2026-11-07T22:30:00Z');
    await visit(project, '/za-nas/', '2026-11-08T07:00:00Z');
    // Before the period, another module's data, another site: none of them count.
    await visit(project, '/', '2026-11-05T21:59:00Z');
    await visit(project, '/', '2026-11-07T10:00:00Z', 'contact-form');
    const other = await createProject(context.app, owner, 'Друг');
    await visit(other, '/', '2026-11-07T10:00:00Z');

    const stats = await getAnalytics(
      context.db,
      owner.id,
      project.id,
      3,
      new Date('2026-11-08T10:00:00Z'),
    );
    expect(stats).toEqual({
      total: 5,
      days: [
        { date: '2026-11-06', visits: 1 },
        { date: '2026-11-07', visits: 2 },
        { date: '2026-11-08', visits: 2 },
      ],
      pages: [
        { path: '/', visits: 2 },
        { path: '/menu/', visits: 2 },
        { path: '/za-nas/', visits: 1 },
      ],
    });
  });

  it('gives every day of the period, also the empty ones, and 30 days by default', async () => {
    const { owner, project } = await publishedSite();
    await visit(project, '/', new Date().toISOString());
    const response = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/analytics`,
      cookies: owner.cookies,
    });
    expect(response.statusCode).toBe(200);
    const stats = response.json();
    expect(stats.days).toHaveLength(30);
    expect(stats.days.at(-1)).toEqual({ date: localDate(new Date()), visits: 1 });
    expect(stats.total).toBe(1);
    expect(stats.pages).toEqual([{ path: '/', visits: 1 }]);

    const week = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/analytics?days=7`,
      cookies: owner.cookies,
    });
    expect(week.json().days).toHaveLength(7);
  });

  it('has no days for a site that was never published', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner);
    const response = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/analytics`,
      cookies: owner.cookies,
    });
    expect(response.json()).toEqual({ total: 0, days: [], pages: [] });
  });

  it('lets everyone on the team see it, and nobody else; checks the period', async () => {
    const { owner, project } = await publishedSite();
    const viewer = await registerUser(context.app);
    const stranger = await registerUser(context.app);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    const get = (cookies: Record<string, string>, query = '') =>
      context.app.inject({
        method: 'GET',
        url: `/api/projects/${project.id}/analytics${query}`,
        cookies,
      });
    expect((await get(viewer.cookies)).statusCode).toBe(200);
    expect((await get(stranger.cookies)).statusCode).toBe(404);
    expect((await get({})).statusCode).toBe(401);
    for (const query of ['?days=0', '?days=366', '?days=abc']) {
      expect((await get(owner.cookies, query)).statusCode).toBe(400);
    }
  });
});
