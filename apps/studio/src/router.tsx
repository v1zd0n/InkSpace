import type { ComponentType } from 'react';
import { createBrowserRouter, redirect, type RouteObject } from 'react-router';

import { AccessibilityPage } from './accessibility/AccessibilityPage';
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
import { friendsAction, friendsLoader, inviteAction, inviteLoader } from './friends/friendsActions';
import { FriendsPage } from './friends/FriendsPage';
import { InvitePage } from './friends/InvitePage';
import { editorLoader, editorShouldRevalidate } from './editor/editorLoader';
import { HelpArticlePage, HelpPage } from './help/HelpPage';
import { LandingPage } from './landing/LandingPage';
import { PrivacyPage, TermsPage } from './legal/LegalPages';
import { withPageTransitions } from './components/pageTransitions';
import { AppLayout } from './layout/AppLayout';
import { PublicLayout } from './layout/PublicLayout';
import { RootLayout } from './layout/RootLayout';
import { LoadingPage, NotFoundPage, ProjectErrorPage, RouteErrorPage } from './layout/StatusPages';
import { registerBuiltInPanels } from './manage/builtInPanels';
import { ManageLayout, manageRoutes } from './manage/ManagePages';
import { paths } from './paths';
import {
  projectIndexLoader,
  projectLoader,
  projectRouteId,
  projectsLoader,
} from './projects/loaders';
import { ProjectsPage } from './projects/ProjectsPage';
import { joinTeamAction, joinTeamLoader } from './team/joinTeam';
import { JoinTeamPage } from './team/JoinTeamPage';
import { ensureSession, guestOnlyMiddleware, requireUserMiddleware } from './session/session';
import { PersonPage, personLoader } from './profile/PersonPage';
import { profileAction, profileLoader } from './profile/profileActions';
import { ProfilePage } from './profile/ProfilePage';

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
 * the start page, login and the projects list should not wait for them.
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
            Component: AccessibilityPage,
            loader: async () => {
              await ensureSession();
              return null;
            },
          },
          {
            path: 'privacy',
            Component: PrivacyPage,
            loader: async () => {
              await ensureSession();
              return null;
            },
          },
          {
            path: 'terms',
            Component: TermsPage,
            loader: async () => {
              await ensureSession();
              return null;
            },
          },
          {
            path: 'help',
            Component: HelpPage,
            loader: async () => {
              await ensureSession();
              return null;
            },
          },
          {
            path: 'help/:articleId',
            Component: HelpArticlePage,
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
            Component: InvitePage,
            loader: inviteLoader,
            action: inviteAction,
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
              { path: 'projects', Component: ProjectsPage, loader: projectsLoader },
              {
                path: 'profile',
                Component: ProfilePage,
                loader: profileLoader,
                action: profileAction,
              },
              { path: 'u/:username', Component: PersonPage, loader: personLoader },
              {
                path: 'friends',
                Component: FriendsPage,
                loader: friendsLoader,
                action: friendsAction,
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
                Component: JoinTeamPage,
                loader: joinTeamLoader,
                action: joinTeamAction,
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
                lazy: later(async () => (await import('./editor/EditorPage')).EditorPage),
                loader: editorLoader,
                shouldRevalidate: editorShouldRevalidate,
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
