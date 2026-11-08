import { randomBytes, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';

import { and, asc, count, eq, sql } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { projects, type WebhookEvent, webhooks } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';
import { requireRole } from '../projects/members.js';
import { bareHost, isPublicAddress, type WebhookSender, webhookSignature } from './deliver.js';

/**
 * Webhooks (Management tab → Advanced): https addresses that get a signed POST when the site
 * is published or a visitor sends a contact form. Editors see them; only the owner adds and
 * deletes them, and only the owner sees the signing secret.
 */

/** At most this many webhooks per site. */
export const maxWebhooks = 10;

export interface WebhookInfo {
  id: string;
  url: string;
  events: WebhookEvent[];
  createdAt: string;
  /** For checking the signature; shown to the owner only. */
  secret?: string;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function newWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString('base64url')}`;
}

const invalidUrl = () =>
  new HttpError(400, 'validation_failed', 'A webhook needs a public https address', {
    fields: { url: 'invalid' },
  });

/**
 * The address a webhook may have: https, no user name or password in it, and not this computer
 * or a private IP address (names are checked again, by their addresses, when sending).
 */
export function checkWebhookUrl(text: string): string {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    throw invalidUrl();
  }
  const host = bareHost(url.hostname).toLowerCase();
  const local = host === 'localhost' || host.endsWith('.localhost');
  if (url.protocol !== 'https:' || url.username || url.password || !host || local) {
    throw invalidUrl();
  }
  if (isIP(host) && !isPublicAddress(host)) throw invalidUrl();
  url.hash = '';
  return url.href;
}

async function hooksOf(db: Database, projectId: string, withSecret: boolean) {
  const rows = await db
    .select()
    .from(webhooks)
    .where(eq(webhooks.projectId, projectId))
    .orderBy(asc(webhooks.createdAt), asc(webhooks.id));
  return rows.map((row): WebhookInfo => ({
    id: row.id,
    url: row.url,
    events: row.events,
    createdAt: row.createdAt.toISOString(),
    ...(withSecret && { secret: row.secret }),
  }));
}

/** The site's webhooks (editors and the owner; the secrets for the owner only). */
export async function listWebhooks(db: Database, userId: string, projectId: string) {
  const role = await requireRole(db, userId, projectId, 'editor');
  return { items: await hooksOf(db, projectId, role === 'owner') };
}

/** Adds a webhook (owner only) with a new signing secret. */
export async function createWebhook(
  db: Database,
  userId: string,
  projectId: string,
  request: { url: string; events: WebhookEvent[] },
) {
  await requireRole(db, userId, projectId, 'owner');
  const url = checkWebhookUrl(request.url);
  const [existing] = await db
    .select({ count: count() })
    .from(webhooks)
    .where(eq(webhooks.projectId, projectId));
  if ((existing?.count ?? 0) >= maxWebhooks) {
    throw new HttpError(400, 'too_many_webhooks', `A site has at most ${maxWebhooks} webhooks`);
  }
  await db.insert(webhooks).values({
    projectId,
    url,
    events: [...new Set(request.events)],
    secret: newWebhookSecret(),
  });
  return { items: await hooksOf(db, projectId, true) };
}

/** Deletes a webhook (owner only). */
export async function deleteWebhook(
  db: Database,
  userId: string,
  projectId: string,
  webhookId: string,
) {
  await requireRole(db, userId, projectId, 'owner');
  const removed = uuidPattern.test(webhookId)
    ? await db
        .delete(webhooks)
        .where(and(eq(webhooks.id, webhookId), eq(webhooks.projectId, projectId)))
        .returning({ id: webhooks.id })
    : [];
  if (removed.length === 0) throw notFound('Webhook');
  return { items: await hooksOf(db, projectId, true) };
}

/** Tells a site's webhooks about an event; never fails (problems go to the log). */
export type NotifyWebhooks = (
  projectId: string,
  event: WebhookEvent,
  data: object,
) => Promise<void>;

export function webhookNotifier(
  db: Database,
  sender: WebhookSender,
  log: (message: string) => void,
  now: () => Date = () => new Date(),
): NotifyWebhooks {
  return async (projectId, event, data) => {
    try {
      const rows = await db
        .select({ url: webhooks.url, secret: webhooks.secret, siteUrl: projects.url })
        .from(webhooks)
        .innerJoin(projects, eq(projects.id, webhooks.projectId))
        .where(and(eq(webhooks.projectId, projectId), sql`${event} = ANY(${webhooks.events})`));
      await Promise.all(
        rows.map(async ({ url, secret, siteUrl }) => {
          const id = randomUUID();
          const createdAt = now();
          const timestamp = String(Math.floor(createdAt.getTime() / 1000));
          const body = JSON.stringify({
            id,
            event,
            createdAt: createdAt.toISOString(),
            site: { id: projectId, url: siteUrl },
            data,
          });
          try {
            await sender.send({
              url,
              body,
              headers: {
                'x-ssb-event': event,
                'x-ssb-delivery': id,
                'x-ssb-timestamp': timestamp,
                'x-ssb-signature': webhookSignature(secret, timestamp, body),
              },
            });
          } catch (error) {
            log(`webhook ${event} to ${url} failed: ${(error as Error).message}`);
          }
        }),
      );
    } catch (error) {
      log(`webhooks ${event} for site ${projectId} failed: ${(error as Error).message}`);
    }
  };
}
