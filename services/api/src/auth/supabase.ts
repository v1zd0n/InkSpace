import { randomBytes } from 'node:crypto';

import { eq } from 'drizzle-orm';
import {
  createLocalJWKSet,
  createRemoteJWKSet,
  decodeJwt,
  type JSONWebKeySet,
  type JWTPayload,
  jwtVerify,
} from 'jose';

import type { Database } from '../db/client.js';
import { users } from '../db/schema.js';
import { hashPassword } from './passwords.js';
import type { SessionUser } from './sessions.js';

/**
 * Signing in with Supabase (the studio's only way in): the studio sends the Supabase access
 * token as `Authorization: Bearer …`. Its signature is checked against the project's public keys
 * (JWKS), and it must come from the project's Auth (`iss`) for a signed-in person
 * (`aud: authenticated`). The person is the `users` row with the token's `sub` as its id, made on
 * the first request.
 */

export interface SupabaseSettings {
  /** The project's address, e.g. `https://<ref>.supabase.co`. */
  url: string;
  /** The project's public keys; read from `<url>/auth/v1/.well-known/jwks.json` when left out. */
  jwks?: JSONWebKeySet;
}

export interface SupabaseAuth {
  /** The person of an access token, or null when it is not a valid one of the project. */
  userOf(token: string): Promise<SessionUser | null>;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Who a verified token is: its id, e-mail and a name for the account. */
export function personOf(claims: JWTPayload): { id: string; email: string; name: string } | null {
  const id = typeof claims.sub === 'string' && uuidPattern.test(claims.sub) ? claims.sub : null;
  if (!id) return null;
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  const metadata =
    typeof claims.user_metadata === 'object' && claims.user_metadata !== null
      ? (claims.user_metadata as Record<string, unknown>)
      : {};
  const name =
    [metadata.name, metadata.full_name, metadata.user_name, email.split('@')[0]]
      .find((value): value is string => typeof value === 'string' && value.trim() !== '')
      ?.trim()
      .slice(0, 100) ?? 'Artist';
  return { id, email, name };
}

/** The claims of a token of the project, or null when it is not one (bad, expired, foreign). */
export async function verifiedClaims(
  token: string,
  keys: Parameters<typeof jwtVerify>[1],
  issuer: string,
): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, keys, { issuer, audience: 'authenticated' });
    return payload;
  } catch {
    return null;
  }
}

export function supabaseAuth(db: Database, settings: SupabaseSettings): SupabaseAuth {
  const issuer = `${settings.url.replace(/\/+$/, '')}/auth/v1`;
  const keys = settings.jwks
    ? createLocalJWKSet(settings.jwks)
    : createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  return personAuth(db, (token) => verifiedClaims(token, keys, issuer));
}

/**
 * The claims of a token of the studio's stand-in Supabase (development without a Supabase
 * project, `apps/studio/src/mocks/supabase`): it makes tokens of the same shape, but without a
 * signature, so only that they are for a signed-in person and not expired is checked.
 */
export function standInClaims(token: string, now = new Date()): JWTPayload | null {
  let claims: JWTPayload;
  try {
    claims = decodeJwt(token);
  } catch {
    return null;
  }
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes('authenticated')) return null;
  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= now.getTime()) return null;
  return claims;
}

/**
 * Development only: trusts the tokens of the studio's stand-in Supabase. Anyone can make such a
 * token, so `loadConfig` refuses `SUPABASE_STAND_IN` in production.
 */
export function standInAuth(db: Database): SupabaseAuth {
  return personAuth(db, async (token) => standInClaims(token));
}

/** The `users` row of the person a token's claims name, made on their first request. */
function personAuth(
  db: Database,
  claimsOf: (token: string) => Promise<JWTPayload | null>,
): SupabaseAuth {
  // People of Supabase have no password here: a hash of something nobody knows.
  let noPassword: Promise<string> | null = null;

  const find = async (id: string) => {
    const [row] = await db
      .select({ id: users.id, email: users.email, name: users.name })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return row ?? null;
  };

  return {
    async userOf(token) {
      const claims = await claimsOf(token);
      const person = claims && personOf(claims);
      if (!person) return null;
      const known = await find(person.id);
      if (known) return known;
      // The e-mail is not confirmed in Supabase: it is never used to reach another account. When
      // an account of the old sign-in has it, this one gets an address of its own.
      const [taken] = person.email
        ? await db.select({ id: users.id }).from(users).where(eq(users.email, person.email))
        : [];
      noPassword ??= hashPassword(randomBytes(32).toString('base64url'));
      await db
        .insert(users)
        .values({
          id: person.id,
          email: person.email && !taken ? person.email : `${person.id}@users.invalid`,
          name: person.name,
          passwordHash: await noPassword,
        })
        .onConflictDoNothing();
      return find(person.id);
    },
  };
}
