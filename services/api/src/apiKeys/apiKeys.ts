import { createHash, randomBytes } from 'node:crypto';

import { and, asc, count, eq } from 'drizzle-orm';

import type { SessionUser } from '../auth/sessions.js';
import type { Database } from '../db/client.js';
import { apiKeys, users } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';
import { requireRole } from '../projects/members.js';

/**
 * API keys (Management tab → Advanced): a program sends `Authorization: Bearer ssb_…` and may
 * then READ its own site's data through the API, as the owner who made the key. It cannot
 * change anything, and it cannot reach other sites or the account. Only the SHA-256 of a key
 * is stored, like session tokens; the whole key is shown once, when it is made.
 */

export const apiKeyPrefix = 'ssb_';

/** At most this many keys per site. */
export const maxApiKeys = 20;

export interface ApiKeyInfo {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** The last characters of the key, e.g. `…a1b2`. */
  preview: string;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether a bearer token is meant as an API key (and not as a Supabase access token). */
export function isApiKey(token: string): boolean {
  return token.startsWith(apiKeyPrefix);
}

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

/** A new key: the prefix and 32 random bytes. */
export function newApiKey(): string {
  return `${apiKeyPrefix}${randomBytes(32).toString('base64url')}`;
}

async function keysOf(db: Database, projectId: string): Promise<ApiKeyInfo[]> {
  const rows = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      createdAt: apiKeys.createdAt,
      lastUsedAt: apiKeys.lastUsedAt,
      preview: apiKeys.preview,
    })
    .from(apiKeys)
    .where(eq(apiKeys.projectId, projectId))
    .orderBy(asc(apiKeys.createdAt), asc(apiKeys.name));
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  }));
}

/** The site's keys, without the keys themselves (editors and the owner). */
export async function listApiKeys(db: Database, userId: string, projectId: string) {
  await requireRole(db, userId, projectId, 'editor');
  return { items: await keysOf(db, projectId) };
}

/** Makes a key (owner only); the answer is the only time the whole key is shown. */
export async function createApiKey(
  db: Database,
  userId: string,
  projectId: string,
  name: string,
): Promise<{ key: string; items: ApiKeyInfo[] }> {
  await requireRole(db, userId, projectId, 'owner');
  const trimmed = name.trim();
  if (!trimmed) {
    throw new HttpError(400, 'validation_failed', 'The key needs a name', {
      fields: { name: 'required' },
    });
  }
  const [existing] = await db
    .select({ count: count() })
    .from(apiKeys)
    .where(eq(apiKeys.projectId, projectId));
  if ((existing?.count ?? 0) >= maxApiKeys) {
    throw new HttpError(400, 'too_many_keys', `A site has at most ${maxApiKeys} API keys`);
  }
  const key = newApiKey();
  await db.insert(apiKeys).values({
    projectId,
    name: trimmed,
    keyHash: hashApiKey(key),
    preview: `…${key.slice(-4)}`,
    createdBy: userId,
  });
  return { key, items: await keysOf(db, projectId) };
}

/** Deletes a key (owner only): programs using it are refused from now on. */
export async function deleteApiKey(db: Database, userId: string, projectId: string, keyId: string) {
  await requireRole(db, userId, projectId, 'owner');
  const removed = uuidPattern.test(keyId)
    ? await db
        .delete(apiKeys)
        .where(and(eq(apiKeys.id, keyId), eq(apiKeys.projectId, projectId)))
        .returning({ id: apiKeys.id })
    : [];
  if (removed.length === 0) throw notFound('API key');
  return { items: await keysOf(db, projectId) };
}

export type ApiKeyAccess =
  | { kind: 'unknown' }
  | { kind: 'refused'; code: 'api_key_read_only' | 'api_key_scope'; message: string }
  | { kind: 'allowed'; user: SessionUser };

/** Whether a URL path is the site's own: `/api/projects/<id>` or below it. */
export function isUnderProject(path: string, projectId: string): boolean {
  const base = `/api/projects/${projectId}`;
  return path === base || path.startsWith(`${base}/`);
}

/**
 * What a request with this key may do: read (GET or HEAD) its own site's endpoints, as the
 * person who made the key. An unknown key is nobody, so the request gets the usual 401.
 */
export async function apiKeyAccess(
  db: Database,
  key: string,
  method: string,
  url: string,
  now = new Date(),
): Promise<ApiKeyAccess> {
  const [row] = await db
    .select({
      id: apiKeys.id,
      projectId: apiKeys.projectId,
      userId: users.id,
      email: users.email,
      name: users.name,
    })
    .from(apiKeys)
    .innerJoin(users, eq(users.id, apiKeys.createdBy))
    .where(eq(apiKeys.keyHash, hashApiKey(key)));
  if (!row) return { kind: 'unknown' };
  if (method !== 'GET' && method !== 'HEAD') {
    return {
      kind: 'refused',
      code: 'api_key_read_only',
      message: 'An API key can only read',
    };
  }
  const path = url.split('?')[0] ?? '';
  if (!isUnderProject(path, row.projectId)) {
    return {
      kind: 'refused',
      code: 'api_key_scope',
      message: 'An API key reads only its own site, under /api/projects/<its site>',
    };
  }
  await db.update(apiKeys).set({ lastUsedAt: now }).where(eq(apiKeys.id, row.id));
  return { kind: 'allowed', user: { id: row.userId, email: row.email, name: row.name } };
}
