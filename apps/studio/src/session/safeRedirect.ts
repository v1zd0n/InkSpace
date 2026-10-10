import { paths } from '../paths';

const studioOrigin = 'https://studio.invalid';

/**
 * The page to open after logging in. Only paths inside the studio are allowed, so a link
 * like `/login?redirectTo=https://evil.example` cannot send people to another site.
 */
export function safeRedirectPath(
  value: string | null | undefined,
  fallback: string = paths.projects,
): string {
  if (!value?.startsWith('/')) return fallback;
  try {
    const url = new URL(value, studioOrigin);
    return url.origin === studioOrigin ? `${url.pathname}${url.search}${url.hash}` : fallback;
  } catch {
    return fallback;
  }
}
