import { generatePath } from 'react-router';

/** Every address in the studio. Build links from here instead of writing paths by hand. */
export const paths = {
  home: '/',
  labCollect: '/lab/collect',
  labLabel: '/lab/label',
  labSession: '/lab/session',
  accessibility: '/accessibility',
  help: '/help',
  helpArticle: (articleId: string) => generatePath('/help/:articleId', { articleId }),
  login: '/login',
  register: '/register',
  logout: '/logout',
  forgotPassword: '/forgot-password',
  /** Where the e-mail's link to a new password leads. */
  resetPassword: '/reset-password',
  /** Where Google and GitHub send people back after signing in. */
  authCallback: '/auth/callback',
  projects: '/projects',
  /** The signed-in person's own profile. */
  profile: '/profile',
  /** Someone's public profile. */
  person: (username: string) => generatePath('/u/:username', { username }),
  friends: '/friends',
  /** A room of friends who draw together. */
  room: (roomId: string) => generatePath('/rooms/:roomId', { roomId }),
  /** A link that makes the one who opens it a friend of the one who sent it. */
  invite: (code: string) => generatePath('/invite/:code', { code }),
  /** The link of an invitation to the team of a site (sent by e-mail). */
  joinTeam: (token: string) => generatePath('/join/:token', { token }),
  newSite: '/new',
  /** Development only (A12). */
  templates: '/dev/templates',
  editor: (projectId: string) => generatePath('/p/:projectId/edit', { projectId }),
  /** The editor in its sketch mode (the old `/p/:projectId/sketch` leads there too). */
  sketch: (projectId: string) => `${generatePath('/p/:projectId/edit', { projectId })}?mode=sketch`,
  preview: (projectId: string) => generatePath('/p/:projectId/preview', { projectId }),
  /** The end of the wizard for a project it just made. */
  wizardReady: (projectId: string) => generatePath('/p/:projectId/ready', { projectId }),
  manage: (projectId: string) => generatePath('/p/:projectId/manage', { projectId }),
  blog: (projectId: string) => generatePath('/p/:projectId/blog', { projectId }),
  post: (projectId: string, postId: string) =>
    generatePath('/p/:projectId/blog/:postId', { projectId, postId }),
  managePanel: (projectId: string, panel: string) =>
    generatePath('/p/:projectId/manage/:panel', { projectId, panel }),
} as const;

/** The login page, set to come back to `url` after logging in. */
export function loginPathFor(url: string): string {
  const { pathname, search, hash } = new URL(url);
  const target = `${pathname}${search}${hash}`;
  if (target === paths.projects) return paths.login;
  return `${paths.login}?${new URLSearchParams({ redirectTo: target }).toString()}`;
}
