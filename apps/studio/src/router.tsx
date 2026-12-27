import type { ComponentType } from 'react';
import { createBrowserRouter, redirect, type RouteObject } from 'react-router';

import {
  forgotPasswordAction,
  loginAction,
  logoutAction,
  registerAction,
  resetPasswordAction,
} from './auth/actions';
import { LoginPage } from './auth/LoginPage';
import {
  AuthCallbackPage,
  authCallbackLoader,
  ForgotPasswordPage,
  ResetPasswordPage,
  resetPasswordLoader,
} from './auth/PasswordPages';
import { RegisterPage } from './auth/RegisterPage';
import { LandingPage } from './landing/LandingPage';
import { withPageTransitions } from './components/pageTransitions';
import { AppLayout } from './layout/AppLayout';
import { PublicLayout } from './layout/PublicLayout';
import { RootLayout } from './layout/RootLayout';
import { LoadingPage, NotFoundPage, ProjectErrorPage, RouteErrorPage } from './layout/StatusPages';
import { registerBuiltInPanels } from './manage/builtInPanels';
import { ManageLayout, manageRoutes } from './manage/ManagePages';
import { paths } from './paths';
import { projectIndexLoader, projectLoader, projectRouteId } from './projects/loaders';
import { ensureSession, guestOnlyMiddleware, requireUserMiddleware } from './session/session';

/**
 * All studio routes:
 *   /                              start page: the idea, and the way in (everyone)
 *   /accessibility                 accessibility statement and problem reports (everyone)
 *   /privacy, /terms               privacy and cookies, terms of use (everyone)
 *   /login, /register              guests only (Supabase Auth: e-mail, Google, GitHub)
 *   /forgot-password               guests only: the e-mail with a link to a new password
 *   /reset-password                the new password, after that link
 *   /auth/callback                 where Google and GitHub send people back
 *   /projects                      project list
 *   /profile                       the signed-in person's profile, password and account
 *   /u/:username                   someone's public profile
 *   /friends                       finding people, friend requests, friends, an invite link
 *   /invite/:code                  a friend's invite link (everyone; accepting needs an account)
 *   /rooms/:roomId                 a friend's room: drawing together, its people and chat
 *   /new                           guided wizard (A16)
 *   /dev/templates                 template recorder for the recognizer (A12, `pnpm dev` only)
 *   /lab/collect, /lab/label       collecting and labelling drawings for the test set (A21)
 *   /lab/session                   the facilitator's page for user testing (Phase 3)
 *   /p/:projectId/edit             editor
 *   /p/:projectId/sketch           drawing canvas (A10)
 *   /p/:projectId/preview          the site as visitors see it
 *   /p/:projectId/ready            end of the wizard (A16): preview, edit, publish
 *   /p/:projectId/blog             the blog's posts (A25)
 *   /p/:projectId/blog/:postId     writing a post (A25); its editor loads only here
 *   /p/:projectId/manage/*         management tab (A17): one route per panel of the panel slot
 */
// The Management tab's panels go into its slot before the routes are made from it.
registerBuiltInPanels();

/**
 * A page whose code loads when it is first opened. The editor (painting, the sketch sheet,
 * the drawing assistant), rooms, the wizard and the lab tools are most of the studio's code;
 * the start page should not wait for them, nor for the pages behind a link from it.
 */
function later(load: () => Promise<ComponentType>) {
  return async () => ({ Component: await load() });
}

export const routes: RouteObject[] = [
  {
    Component: RootLayout,
    ErrorBoundary: RouteErrorPage,
    HydrateFallback: LoadingPage,
    children: [
      {
        Component: PublicLayout,
        children: [
          {
            index: true,
            Component: LandingPage,
            // Knows who is logged in, so the page offers the projects instead of the login.
            loader: async () => {
              await ensureSession();
              return null;
            },
          },
          {
            path: 'accessibility',
            lazy: later(
              async () => (await import('./accessibility/AccessibilityPage')).AccessibilityPage,
            ),
            loader: async () => {
              await ensureSession();
              return null;
            },
          },
          {
            path: 'privacy',
            lazy: later(async () => (await import('./legal/LegalPages')).PrivacyPage),
            loader: async () => {
              await ensureSession();
              return null;
            },
          },
          {
            path: 'terms',
            lazy: later(async () => (await import('./legal/LegalPages')).TermsPage),
            loader: async () => {
              await ensureSession();
              return null;
            },
          },
          {
            path: 'help',
            lazy: later(async () => (await import('./help/HelpPage')).HelpPage),
            loader: async () => {
              await ensureSession();
              return null;
            },
          },
          {
            path: 'help/:articleId',
            lazy: later(async () => (await import('./help/HelpPage')).HelpArticlePage),
            loader: async () => {
              await ensureSession();
              return null;
            },
          },
        ],
      },
      {
        middleware: [guestOnlyMiddleware],
        Component: PublicLayout,
        children: [
          { path: 'login', Component: LoginPage, action: loginAction },
          { path: 'register', Component: RegisterPage, action: registerAction },
          { path: 'forgot-password', Component: ForgotPasswordPage, action: forgotPasswordAction },
        ],
      },
      {
        Component: PublicLayout,
        children: [
          {
            path: 'reset-password',
            Component: ResetPasswordPage,
            loader: resetPasswordLoader,
            action: resetPasswordAction,
          },
          { path: 'auth/callback', Component: AuthCallbackPage, loader: authCallbackLoader },
          {
            path: 'invite/:code',
            lazy: async () => {
              const [{ InvitePage }, { inviteAction, inviteLoader }] = await Promise.all([
                import('./friends/InvitePage'),
                import('./friends/friendsActions'),
              ]);
              return { Component: InvitePage, loader: inviteLoader, action: inviteAction };
            },
          },
        ],
      },
      { path: 'logout', action: logoutAction, loader: () => redirect(paths.home) },
      {
        middleware: [requireUserMiddleware],
        children: [
          {
            Component: AppLayout,
            children: [
              {
                path: 'projects',
                lazy: async () => {
                  const [{ ProjectsPage }, { projectsLoader }] = await Promise.all([
                    import('./projects/ProjectsPage'),
                    import('./projects/loaders'),
                  ]);
                  return { Component: ProjectsPage, loader: projectsLoader };
                },
              },
              {
                path: 'profile',
                lazy: async () => {
                  const [{ ProfilePage }, { profileAction, profileLoader }] = await Promise.all([
                    import('./profile/ProfilePage'),
                    import('./profile/profileActions'),
                  ]);
                  return { Component: ProfilePage, loader: profileLoader, action: profileAction };
                },
              },
              {
                path: 'u/:username',
                lazy: async () => {
                  const { PersonPage, personLoader } = await import('./profile/PersonPage');
                  return { Component: PersonPage, loader: personLoader };
                },
              },
              {
                path: 'friends',
                lazy: async () => {
                  const [{ FriendsPage }, { friendsAction, friendsLoader }] = await Promise.all([
                    import('./friends/FriendsPage'),
                    import('./friends/friendsActions'),
                  ]);
                  return { Component: FriendsPage, loader: friendsLoader, action: friendsAction };
                },
              },
              {
                path: 'rooms/:roomId',
                lazy: async () => {
                  const { RoomPage, roomLoader } = await import('./rooms/RoomPage');
                  return { Component: RoomPage, loader: roomLoader };
                },
              },
              {
                path: 'join/:token',
                lazy: async () => {
                  const [{ JoinTeamPage }, { joinTeamAction, joinTeamLoader }] = await Promise.all([
                    import('./team/JoinTeamPage'),
                    import('./team/joinTeam'),
                  ]);
                  return {
                    Component: JoinTeamPage,
                    loader: joinTeamLoader,
                    action: joinTeamAction,
                  };
                },
              },
              {
                path: 'new',
                lazy: later(async () => (await import('./wizard/WizardPage')).WizardPage),
              },
              {
                path: 'lab/collect',
                lazy: later(async () => (await import('./lab/CollectPage')).CollectPage),
              },
              {
                path: 'lab/label',
                lazy: later(async () => (await import('./lab/LabelPage')).LabelPage),
              },
              {
                path: 'lab/session',
                lazy: later(async () => (await import('./lab/UsabilityPage')).UsabilityPage),
              },
              // A tool for building the recognizer, never in the production build.
              ...(import.meta.env.DEV
                ? [
                    {
                      path: 'dev/templates',
                      lazy: later(
                        async () =>
                          (await import('./sketch/TemplateRecorderPage')).TemplateRecorderPage,
                      ),
                    },
                  ]
                : []),
            ],
          },
          {
            id: projectRouteId,
            path: 'p/:projectId',
            loader: projectLoader,
            ErrorBoundary: ProjectErrorPage,
            children: [
              { index: true, loader: projectIndexLoader },
              {
                path: 'edit',
                lazy: async () => {
                  const [{ EditorPage }, { editorLoader, editorShouldRevalidate }] =
                    await Promise.all([
                      import('./editor/EditorPage'),
                      import('./editor/editorLoader'),
                    ]);
                  return {
                    Component: EditorPage,
                    loader: editorLoader,
                    shouldRevalidate: editorShouldRevalidate,
                  };
                },
              },
              {
                Component: AppLayout,
                children: [
                  // The sketch is a mode of the editor now; old links still lead to it.
                  {
                    path: 'sketch',
                    loader: ({ params }) => redirect(paths.sketch(params.projectId ?? '')),
                  },
                  {
                    path: 'preview',
                    lazy: async () => {
                      const { PreviewPage, previewLoader } = await import('./preview/PreviewPage');
                      return { Component: PreviewPage, loader: previewLoader };
                    },
                  },
                  {
                    path: 'ready',
                    loader: ({ params }) =>
                      redirect(`${paths.editor(params.projectId ?? '')}?mode=blocks`),
                  },
                  {
                    path: 'blog',
                    lazy: later(async () => (await import('./blog/BlogPage')).BlogPage),
                  },
                  {
                    path: 'blog/:postId',
                    // The rich-text editor (TipTap) is large; it loads when a post is opened.
                    lazy: async () => ({
                      Component: (await import('./blog/PostEditorPage')).PostEditorPage,
                    }),
                  },
                  {
                    path: 'manage',
                    Component: ManageLayout,
                    children: manageRoutes(),
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        Component: PublicLayout,
        children: [{ path: '*', Component: NotFoundPage }],
      },
    ],
  },
];

export function createAppRouter() {
  return withPageTransitions(createBrowserRouter(routes), document);
}
