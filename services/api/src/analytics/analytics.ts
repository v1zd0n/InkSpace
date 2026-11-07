import { VISITS_MODULE_ID } from '@ssb/runtime';
import { and, count, desc, asc, eq, gte, sql } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { moduleRecords, projects } from '../db/schema.js';
import { notFound } from '../errors.js';
import { requireRole } from '../projects/members.js';

/**
 * Visitor stats of a published site (B13), added up from the runtime's visit records: one record
 * per opened page, with only its path and time. Days are counted in Bulgaria's time, like the
 * people who use the studio.
 */

export const statsTimeZone = 'Europe/Sofia';

/** At most this many pages in the list, the most visited first. */
export const topPages = 50;

export interface Analytics {
  total: number;
  /** Every day of the period, the oldest first, also the days without visits. */
  days: { date: string; visits: number }[];
  pages: { path: string; visits: number }[];
}

/** A date (`YYYY-MM-DD`) as it is in Bulgaria at that moment. */
export function localDate(moment: Date, timeZone = statsTimeZone): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(moment);
}

/** The `days` dates that end with `last`, the oldest first. */
export function periodDates(last: string, days: number): string[] {
  const end = Date.parse(`${last}T00:00:00Z`);
  return Array.from({ length: days }, (_, index) =>
    new Date(end - (days - 1 - index) * 86_400_000).toISOString().slice(0, 10),
  );
}

export async function getAnalytics(
  db: Database,
  userId: string,
  projectId: string,
  days: number,
  now = new Date(),
): Promise<Analytics> {
  await requireRole(db, userId, projectId, 'viewer');
  const [project] = await db
    .select({ publishedAt: projects.publishedAt })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project) throw notFound('Project');
  // The studio says "not published yet" for a site without days.
  if (!project.publishedAt) return { total: 0, days: [], pages: [] };

  const dates = periodDates(localDate(now), days);
  const first = dates[0]!;
  // The zone is written into the query (a constant, never user input): with a parameter, the
  // grouped expression and the selected one would not be the same for PostgreSQL.
  const zone = sql.raw(`'${statsTimeZone}'`);
  const day = sql<string>`((${moduleRecords.createdAt} at time zone ${zone})::date)::text`;
  const path = sql<string>`${moduleRecords.data}->>'path'`;
  const visits = and(
    eq(moduleRecords.projectId, projectId),
    eq(moduleRecords.moduleId, VISITS_MODULE_ID),
    eq(moduleRecords.collection, 'hits'),
    // From the start of the first day in Bulgaria.
    gte(moduleRecords.createdAt, sql`(${first}::date::timestamp at time zone ${zone})`),
  );

  const perDay = await db
    .select({ date: day, visits: count() })
    .from(moduleRecords)
    .where(visits)
    .groupBy(day);
  const byDate = new Map(perDay.map((row) => [row.date, row.visits]));
  const list = dates.map((date) => ({ date, visits: byDate.get(date) ?? 0 }));

  const perPage = await db
    .select({ path, visits: count() })
    .from(moduleRecords)
    .where(visits)
    .groupBy(path)
    .orderBy(desc(count()), asc(path))
    .limit(topPages);

  return {
    total: list.reduce((sum, entry) => sum + entry.visits, 0),
    days: list,
    pages: perPage,
  };
}
