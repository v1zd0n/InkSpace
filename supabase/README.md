# Supabase

Accounts, profiles, friends and drawing together run on Supabase (Auth, Postgres, Storage,
Realtime). The projects stay in `services/api`, which accepts the Supabase session.

## Folders

- `migrations/`: the database, in the order it was built. Each file is applied once, in order,
  to the project (with the Supabase MCP server's `apply_migration`, or pasted into the SQL editor).
  Never change an applied file; add a new one.

The migrations, in order:

1. `20261031130000_profiles.sql`: profiles, settings, usernames, the `avatars` bucket.
2. `20261031150000_friends.sql`: friend requests, friends, blocks, invite links, notifications.
3. `20261101100000_rooms.sql`: rooms, their people, the steps of their drawing, snapshots, the
   chat, the private `rooms` bucket and the policies of the rooms' Realtime channels.
4. `20261101120000_room_page.sql`: the owner keeps the guests' copy of the page up to date.

After applying them: the advisors (security and performance) should have nothing to say, and the
types can be generated for the studio.

## How the studio talks to it

- Every rule is in the database: row level security on every table, and the studio reads and
  writes through functions (`security definer`, `search_path = ''`). A function's error has a
  code as its message (`username_taken`, `not_signed_in`, …), which the studio turns into words.
- The browser has only the publishable key and the person's session. The secret key is for local
  scripts (`SUPABASE_SECRET_KEY` in `.env`) and never reaches the browser or git.
- Without the keys, in tests and in the e2e tests the studio talks to a stand-in on its own origin
  (`apps/studio/src/mocks/supabase`) that answers like these migrations.

## Settings of the project (in the dashboard)

- Authentication → Sign In / Providers → Email: on; "Confirm email" off (no SMTP yet; Supabase's
  own e-mail only reaches the team's addresses, two an hour).
- Authentication → URL Configuration: Site URL `https://inkspace.app`, Redirect URLs
  `https://inkspace.app/**` and, for development, `http://localhost:5173/**`. Without the
  published studio's address here, sign-in with Google or GitHub and the links in Supabase's
  e-mails do not come back to inkspace.app.
- Google and GitHub: an OAuth client whose redirect URI is
  `https://<project ref>.supabase.co/auth/v1/callback`; its client id and secret go into the
  provider's settings in Supabase, never into the repository.
- Authentication → Sign In / Providers → "Allow manual linking": on, so an account that signs in with
  a password or Google can add GitHub ("Свържи GitHub"). Without it the studio says to sign in with
  GitHub instead.
- Realtime: "Allow public access" off, so only private channels with their policies work (a
  room's channel is `room:<id>`; only its members receive and send).
