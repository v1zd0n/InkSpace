/**
 * The stand-in GitHub of development and tests: the stand-in Supabase gives a GitHub sign-in a
 * made-up OAuth token that carries the scopes asked for, and the mock API's "Създай GitHub
 * репо" reads them back. The two run in different places (the dev server and the browser), so
 * the token itself says what it may do. It imports nothing, so the dev server can use it too.
 */

const prefix = 'gho_standin_';

/** A made-up GitHub token with these scopes (comma or space separated, as OAuth gives them). */
export function standInGitHubToken(scopes: string, random: string = crypto.randomUUID()): string {
  const list = scopes
    .split(/[\s,]+/)
    .filter(Boolean)
    .join('+');
  return `${prefix}${list || 'none'}.${random.replace(/[^a-z0-9]/gi, '')}`;
}

/** The scopes of a stand-in token, or null for anything else (GitHub would refuse it). */
export function standInTokenScopes(token: string): string[] | null {
  if (!token.startsWith(prefix)) return null;
  const [scopes = '', random = ''] = token.slice(prefix.length).split('.');
  if (!random) return null;
  return scopes === 'none' ? [] : scopes.split('+');
}
