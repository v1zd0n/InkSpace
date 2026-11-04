/**
 * Supabase access tokens (JWT) as far as the studio and its mocks read them. Nothing here checks
 * a signature: the server does that. The studio's mock API reads who sends a request, and the
 * stand-in Supabase of development makes tokens of the same shape.
 */

/** The claims of an access token the studio uses. */
export interface TokenClaims {
  sub: string;
  email?: string;
  exp?: number;
  user_metadata?: Record<string, unknown>;
}

function decodeBase64Url(text: string): string {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The claims of a token, or null when it is not a token with a subject. */
export function readToken(token: string): TokenClaims | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const claims: unknown = JSON.parse(decodeBase64Url(payload));
    if (typeof claims !== 'object' || claims === null) return null;
    return typeof (claims as { sub?: unknown }).sub === 'string' ? (claims as TokenClaims) : null;
  } catch {
    return null;
  }
}

/** A token of the same shape with these claims, unsigned (for the stand-in Supabase only). */
export function unsignedToken(claims: TokenClaims & Record<string, unknown>): string {
  const header = encodeBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  return `${header}.${encodeBase64Url(JSON.stringify(claims))}.${encodeBase64Url('stand-in')}`;
}

/** The token of an `Authorization: Bearer …` header, or null. */
export function bearerToken(header: string | null | undefined): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header?.trim() ?? '');
  return match?.[1] ?? null;
}
