# @ssb/api

## Purpose

The Fastify REST API behind the studio. It manages users, sessions, projects, pages, page versions, uploaded pictures and publications, stored in PostgreSQL through Drizzle and an S3-compatible file storage. Every page change arrives as operations from `@ssb/schema` and is checked before it is saved.

## Inputs

- HTTP requests from the studio under `/api`, as described in `docs/api/openapi.yaml`. Bodies are JSON and checked with the Zod schemas in `src/schemas.ts`.
- The access token of a Supabase session (`Authorization: Bearer <JWT>`), which is how the studio signs people in; or the older session cookie `ssb_session` (HTTP-only, SameSite=Lax, HTTPS-only in production).
- Page operations (`Operation`) and site operations (`SiteOperation`) from `@ssb/schema`.
- Settings from the environment or the root `.env`: `DATABASE_URL`, `API_HOST`, `API_PORT`, `NODE_ENV`, `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_REGION`, `SUPABASE_URL` (else the studio's `VITE_SUPABASE_URL`; without either only the cookie signs in), and for published sites `SITES_ROOT` (default `.sites/` in the repository), `SITES_DOMAIN` (default `localhost:<API_PORT>`), `SITES_SCHEME` (`http` for localhost, else `https`) and `SITES_SERVE` (the API serves the sites itself; on by default outside production); for the runtime of published sites `RUNTIME_PORT` (3002), `RUNTIME_URL` (its public address, default `http://127.0.0.1:<RUNTIME_PORT>`), `RUNTIME_MANAGE_TOKEN` (random when not set) and `TURNSTILE_SECRET`; and `STUDIO_URL` (default `http://localhost:5173`) for the links in e-mails.
- Pictures as `multipart/form-data` (field `file`).

## Outputs

| Endpoint                                                   | What it does                                       | Role needed     |
| ---------------------------------------------------------- | -------------------------------------------------- | --------------- |
| `GET /api/health`                                          | API and database up (200) or database down (503)   | –               |
| `POST /api/auth/register`, `POST /api/auth/login`          | Create an account / log in; set the session cookie | –               |
| `POST /api/auth/logout`, `GET /api/auth/me`                | End the session / the current user                 | logged in       |
| `GET /api/projects`, `POST /api/projects`                  | The user's projects / a new one (creator = owner)  | logged in       |
| `GET /api/projects/{projectId}`                            | One project, with the user's role                  | viewer          |
| `GET /api/projects/{projectId}/site`                       | Settings, design tokens, page list                 | viewer          |
| `POST /api/projects/{projectId}/site/operations`           | Change design tokens with site operations          | editor          |
| `GET /api/projects/{projectId}/pages/{pageId}`             | A page and its version                             | viewer          |
| `POST /api/projects/{projectId}/pages/{pageId}/operations` | Save a batch of operations                         | editor          |
| `PUT /api/projects/{projectId}/pages/{pageId}/seo`         | Change the page's search and sharing texts         | editor          |
| `GET /api/projects/{projectId}/pages/{pageId}/versions`    | Every saved version, newest first                  | viewer          |
| `POST …/pages/{pageId}/versions/{version}/restore`         | Bring an older version back as a new version       | editor          |
| `POST /api/projects/{projectId}/media`                     | Upload a picture; smaller WebP versions are made   | editor          |
| `GET /media/{name}`                                        | A stored picture or version (public)               | –               |
| `POST /api/projects/{projectId}/sketch/photo`              | Read a photo of a paper sketch into strokes        | editor          |
| `POST /api/projects/{projectId}/sketch/improve`            | Improve a page drafted from a drawing (AI, A23)    | editor          |
| `POST /api/projects/{projectId}/assistant/describe`        | A page description in more natural words (A24)     | viewer          |
| `POST /api/projects/{projectId}/assistant/alt-text`        | A first description of a blog picture              | editor          |
| `POST /api/projects/{projectId}/assistant/clean-text`      | Dictated text with punctuation and capitals        | editor          |
| `POST /api/projects/{projectId}/publish`                   | Build the site and put it online                   | editor          |
| `GET /api/projects/{projectId}/publications`               | Every publication, newest first, the current one   | viewer          |
| `GET /api/projects/{projectId}/analytics?days=30`          | Visits per day (Bulgarian time) and per page       | viewer          |
| `POST …/publications/{publicationId}/restore`              | Put an earlier publication online again            | editor          |
| `GET /` on `<name>.<SITES_DOMAIN>` (development)           | The published site's files                         | –               |
| `GET`, `PUT /api/projects/{projectId}/forms/settings`      | Where the forms' messages go (`recipient`)         | viewer / editor |
| `GET /api/projects/{projectId}/forms`                      | The forms on the site's pages, messages per form   | viewer          |
| `GET /api/projects/{projectId}/domain`                     | The site's address and its own domain, if any      | viewer          |
| `PUT /api/projects/{projectId}/domain`                     | Start using an own domain: the DNS records to add  | owner           |
| `DELETE /api/projects/{projectId}/domain`                  | Stop using the own domain                          | owner           |
| `POST /api/projects/{projectId}/domain/check`              | Look the DNS records up; active when they are in   | editor          |
| `GET /api/projects/{projectId}/api-keys`                   | The site's API keys (only their last characters)   | editor          |
| `POST /api/projects/{projectId}/api-keys`                  | A new API key, shown whole only in this answer     | owner           |
| `DELETE /api/projects/{projectId}/api-keys/{keyId}`        | Delete an API key                                  | owner           |
| `GET /api/projects/{projectId}/webhooks`                   | The site's webhooks (secrets for the owner only)   | editor          |
| `POST /api/projects/{projectId}/webhooks`                  | Add a webhook (public https address, events)       | owner           |
| `DELETE /api/projects/{projectId}/webhooks/{webhookId}`    | Delete a webhook                                   | owner           |
| `GET …/forms/{formId}/submissions`                         | One form's messages, newest first (at most 500)    | editor          |
| `GET /api/projects/{projectId}/posts`                      | The blog's posts, the most recently changed first  | viewer          |
| `POST /api/projects/{projectId}/posts`                     | Start a post, as a draft                           | editor          |
| `GET`, `PUT`, `DELETE …/posts/{postId}`                    | One post with its text / save it / delete it       | viewer / editor |
| `POST …/posts/{postId}/publish`, `…/unpublish`             | Publish now or schedule (`at`) / back to a draft   | editor          |
| `GET /api/projects/{projectId}/team`                       | The team (owner first) and open invitations        | viewer          |
| `POST /api/projects/{projectId}/team/invitations`          | Invite by e-mail; the e-mail has a secret link     | owner           |
| `DELETE …/team/invitations/{invitationId}`                 | Cancel an invitation                               | owner           |
| `PATCH …/team/members/{memberId}`                          | Make someone editor or viewer                      | owner           |
| `DELETE …/team/members/{memberId}`                         | Remove someone (owner), or leave (oneself)         | owner / any     |
| `GET /api/invitations/{token}`                             | What an invitation link offers                     | logged in       |
| `POST /api/invitations/{token}/accept`                     | Join the team of the link; the link stops working  | logged in       |
| `GET /api/docs`, `GET /api/openapi.json`                   | OpenAPI document generated from the Zod schemas    | –               |

Errors are `{ code, message, fields? }` (`validation_failed`, `unauthorized`, `forbidden`, `not_found`, `email_taken`, `invalid_credentials`, `invalid_operations`, `version_conflict` with `currentVersion`, `already_current`, `too_large`, `unsupported_type`, `not_an_image`, `invalid_site` with `issues`, `publish_failed`, `publishing_unavailable`, `site_name_taken`, `already_member`, `owner_role`, `email_failed`).

## Depends on

- `@ssb/schema`: `operationSchema`, `applyOps`, `validate`, `siteOperationSchema`, `applySiteOps`, `createPage`, `defaultTokens`, fixtures for the seed.
- `@ssb/blocks`: the block `registry` for `validate()`.
- `@ssb/content`: the posts' text format (`postBodySchema`), `excerptOf`, `slugify`.
- `@ssb/build`: `buildSite` turns the saved site into files. `@ssb/deploy`: `subdomainAdapter` puts them online, `isValidSubdomain`, `contentType`.
- @fastify/multipart, sharp (Apache-2.0; its libvips binaries are LGPL-3.0, which is GPL-compatible) and @aws-sdk/client-s3 (Apache-2.0) for pictures.
- jose (MIT) to check Supabase access tokens against the project's public keys.
- fastify, @fastify/cookie, fastify-type-provider-zod, @fastify/swagger, @fastify/swagger-ui, zod, drizzle-orm, pg, @node-rs/argon2 (all MIT or Apache-2.0); drizzle-kit and tsx for development.

## Rules

- Pages change only through operations. A batch is applied with `applyOps`, the result is checked with `validate(page, registry)`, and it is saved all or nothing in one transaction. An operation that has the wrong shape, does not fit the page or breaks a block rule is answered with 400 `invalid_operations` and nothing changes.
- Every batch must name the version it was made on (`baseVersion`). If the page changed since, the answer is 409 `version_conflict` with `currentVersion`. The page row is locked during a save, so two saves never interleave.
- Every saved batch is a row in `page_versions` with its operations and their inverses. Restoring version N applies the inverses of every later version, newest first, which gives exactly the page of version N (the property `@ssb/schema` tests); the result is saved as a new version (`kind: restore`), so nothing is lost and a restore can itself be undone.
- A page's search and sharing texts (`seo`, checked with `seoSchema`) have no operation in `@ssb/schema`, so saving them is a version of its own (no operations, same `baseVersion` rule) whose row keeps the texts before and after (`page_versions.seo`). Restoring an older version applies the inverses as usual and then takes the texts from before the first later change of them, so texts come back with the rest of the page, and a restore that changed them records that too.
- Roles per project: owner > editor > viewer. People who are not members get 404, never 403, so they cannot find out a project exists. A member whose role is too low gets 403.
- Passwords are hashed with argon2id (OWASP minimum: 19 MiB, 2 passes). A wrong password and an unknown email get the same answer, and an unknown email is still checked against a dummy hash so both take the same time.
- Development without a Supabase project (`SUPABASE_STAND_IN=true`): the tokens of the studio's stand-in Supabase are accepted without a signature, when they are for a signed-in person (`aud: authenticated`) and not expired, so the studio can run against the real API. Anyone could make such a token, so the API refuses to start with it in production.
- A Supabase access token is accepted only when its signature matches the project's public keys (`<SUPABASE_URL>/auth/v1/.well-known/jwks.json`, kept and refreshed by jose), its issuer is `<SUPABASE_URL>/auth/v1` and its audience `authenticated`, and it has not expired; any other token counts as none. The person is the `users` row whose id is the token's `sub`, made on their first request with a password nobody knows. The token's e-mail is never used to reach an existing account (Supabase does not confirm e-mails for now): when an account of the cookie sign-in has it, the new one gets `<sub>@users.invalid`.
- Team: everybody on it sees it; only the owner invites, cancels, changes roles and removes people. The owner's own place never changes (400 `owner_role`); anybody else may leave. Inviting the address of a member is 400 `already_member`; inviting an address again changes the role and sends a new link (the old one stops working).
- Invitations reach people by e-mail with a link `<STUDIO_URL>/join/<secret>`: 32 random bytes, of which only the SHA-256 is stored. Whoever opens the link signed in may accept it, once; the address only says where it went. Joining is never by a matching e-mail address, because the studio signs people up without confirming their address. A higher role the person has already stays. The e-mail goes through a `Mailer` (`src/mail.ts`); until a real provider is chosen, the API writes the e-mails to its log, and a mailer that fails is 502 `email_failed` with the invitation kept.
- Session tokens are 32 random bytes; the database stores only their SHA-256, so a leaked database gives no working cookies. Sessions last 30 days; logout deletes the session.
- Emails are stored trimmed and in lower case, so one address can register only once.
- Field errors use the codes the studio translates: `required`, `invalid_email`, `too_short`, `too_long`.
- Pictures: at most 8 MB; the type is read from the first bytes (JPEG, PNG, WebP, GIF), never from the name or the browser's type, so an SVG or HTML file is refused (415). JPEG, PNG and WebP are re-encoded with sharp: turned the right way up and without metadata (EXIF, GPS), so a photo never tells where it was taken. Smaller WebP versions 480, 960 and 1600 px wide are made when the picture is wider. GIFs are kept as they are (animations). Pictures over 50 megapixels are refused, so a small file cannot fill the memory.
- Files are stored under `<id>.<ext>` and `<id>-<width>.webp` with random ids and served at `/media/<name>` with a one-year immutable cache and `nosniff`; any other name is 404.
- Publishing: the whole site (every page, the tokens, the settings) is built with `@ssb/build` and put on our own subdomain with `@ssb/deploy`, which swaps the folder whole, so visitors never see half a site. The site name comes from the project's name at the first publish, in Latin letters ("Пекарна Роза" → `pekarna-roza`, then `-2`, `-3` when taken) and never changes. The site as it was published is kept in `publications`, so a restore builds exactly that site again. Only the project's own uploaded pictures are copied into a site. When the build or the host fails, nothing is kept and the site that was online stays.
- Visitor stats (B13): every published page ends with the runtime's visit counter (`visitBeaconScript` of `@ssb/runtime`, through `buildSite`'s `bodyEnd`), which sends only the page's path. `GET …/analytics?days=N` (1–365, default 30) adds up the `visits` records of `module_records`: every day of the period, oldest first, with zeros for quiet days, counted in Bulgarian time (Europe/Sofia); the 50 most visited paths; and the total. A site that was never published has no days (the studio says so). No cookies and nothing personal are kept, so there is no consent banner.
- The runtime of published sites (`@ssb/runtime`, with the contact form) runs in the same process on `RUNTIME_PORT`, on the API's database: a site is a published project with a site key (`site_…`, made at the first publish and kept); what visitors send is kept in `module_records`, one site and one module per row. Every contact form without an address of its own is published with the runtime's address of this site (`<RUNTIME_URL>/sites/<key>/m/contact-form/submit?formId=<block id>`); the saved pages are not changed. The messages are emailed to the address set in the Management tab (`projects.form_recipient`, trimmed and in lower case, used at once), and while none is set to the owner's account (not to `@users.invalid` addresses); with no email provider yet, the email is written to the log.
- API keys (Management tab → Advanced): a program sends `Authorization: Bearer ssb_…` and may then only read (GET, HEAD) its own site's endpoints, under `/api/projects/<its site>`, as the owner who made the key; a change is 403 `api_key_read_only`, anything else (another site, the list of sites, the account) 403 `api_key_scope`, and an unknown or deleted key is nobody (401). Only the SHA-256 of a key is kept, with its last 4 characters to tell keys apart; the whole key is in the answer that makes it and never again. At most 20 keys per site (400 `too_many_keys`); each use notes `lastUsedAt`.
- Own domains: the name is kept in lower case, ASCII (`пекарна.бг` as `xn--…`), without `www.` or the rest of an address; not a domain, `localhost` or our own sites' domain is 400 `fields.name: invalid`. Setting one up chooses the site's subdomain if it was never published (the CNAME points at it) and gives three records: `A @` → `SITES_IPV4` (only when it is set), `CNAME www` → the subdomain, `TXT _ssb` → `ssb-verify=<random token>`. The check looks them up (3 s at most) and the domain is active while the TXT record has its token and `www` or the domain itself leads to us; records taken away make it pending again. Only one site can have a domain active (409 `domain_taken`); several may have it pending, so nobody can block a domain by typing it. Once active, published forms are taken from `https://<name>` and `https://www.<name>`, and the next publish uses `https://www.<name>/` for the pages' addresses (canonical, sitemap). Serving the own domain with its certificate is the production web server's job (not set up yet).
- Webhooks: `published` goes out after every publish or restore, `form-submitted` after every contact form message the runtime keeps (with the message), as a POST of JSON `{ id, event, createdAt, site: { id, url }, data }` with `X-SSB-Event`, `X-SSB-Delivery`, `X-SSB-Timestamp` and `X-SSB-Signature: sha256=<HMAC-SHA256 of "<timestamp>.<body>" with the webhook's secret>`. Each webhook gets its own secret (`whsec_…`), shown to the owner only. Addresses must be https, with no user name or password, not `localhost` and not a private IP (`fields.url: invalid`); when sending, the name is looked up once and refused if any of its addresses is private, local or reserved, so a webhook can never reach our own network. A delivery waits at most 5 s and is not tried again; failures go to the log and never stop the publish or the message. At most 10 webhooks per site (`too_many_webhooks`).
- In development the API also answers requests for `<name>.<SITES_DOMAIN>` with the site's files (browsers send every `*.localhost` to this computer). Paths with `..`, `\`, `:` or bad encoding are 404; only GET and HEAD. In production a web server serves `SITES_ROOT` instead.
- The Management tab's forms are the contact-form blocks of the saved pages (at any depth, in page order), each with the number of messages kept for its id; messages of a form no longer on the site are kept but not listed. The messages are what visitors wrote about themselves, so only editors and owners read them; viewers see the forms and the address.
- Blog (B19): a post's text is checked with `postBodySchema` of `@ssb/content` (and nests at most 20 deep), else 400 `fields.body`. The title is trimmed (blank: `required`), categories are trimmed and kept once, an empty excerpt is made from the text. The address comes from the title when none is given; when another post of the project has it, `-2`, `-3`, … is added. Saving needs the post's `version` (409 `version_conflict` otherwise); saving, publishing and taking back each add one.
- Publishing a post: without `at` or with a past time it is online now (and keeps the time it first went online); with a later `at` it is scheduled. A scheduled post whose time has come is answered as published at once; a job in the server marks it every minute and builds the site again. Publishing, taking back or deleting a post builds the site that is online again from its current publication with the posts as they are now, so the post shows at once and page changes that are not published stay offline; a site that is not online is left alone, and a failed build leaves the post saved (it shows with the next publish). Every publish of the site includes the posts that are online.
- A photo of a paper sketch (at most 12 MB, JPEG, PNG or WebP by its first bytes) goes to the vision service (`services/vision`, `POST /photo`, at `VISION_URL`, by default `http://127.0.0.1:<VISION_PORT or 8000>`) and its strokes come back as they are; the photo is not kept. What the service says about a photo it cannot read (400, 413, 415) is passed on; when it is not running, fails or answers another shape, the answer is 503 `vision_unavailable`, so the studio can say to draw on the screen instead.
- AI helpers: the studio's "Подобри с изкуствен интелект" after a drawing, "По-естествен език" in "Опиши страницата", and the blog's picture description and dictated text call the API behind `AiHelper` (`src/ai/standIn.ts`). Until an AI model is connected, the answers come from fixed rules, the same as the studio's mock API: the description is reworded part by part with the same facts, the sketch draft gets the rules of `standInImprovement` (`@ssb/sketch`) with a note for each one used, a picture gets "Снимка към „<title of the post>“", dictated text gets capitals and a full stop. Nothing is saved; the studio shows the answer and people accept it or not. Notes come in Bulgarian unless `language: "en"`. When the helper fails, the answer is 503 (`assistant_unavailable`, `ai_unavailable`) and the studio keeps what it had. Alt text is at most 250 characters.
- The schema changes only through Drizzle migrations in `drizzle/` (`db:generate`, then commit).
- Tests run against a real PostgreSQL database (`<name>_test`), never the development data.

## Done when

- Every endpoint above has tests through `app.inject` on the real test database: success, 400, 401, 403, 404 and 409 where they apply.
- Saving refuses invalid operations and saves nothing; restoring gives back exactly the old page, its search texts included.
- Uploads: stored with versions, served back, wrong type 415, broken picture 400, too large 413, viewer 403, stranger 404, metadata removed.
- Blog: a draft with its address, excerpt and categories; the next free address; the list without texts, newest change first; save with 409 on an old version; blank title, bad address and a text that is not a document 400; delete; publish now / later / in the past, take back; a due post answered as published and marked by the job; the online site shows a published post at once without unpublished page changes, loses it when taken back, gets a scheduled one by itself; viewer reads only, stranger 404.
- Sketch photos: the strokes come back, a GIF or other file 415, no photo 400, over 12 MB 413, the vision service's own refusals passed on, no service / down / failing / wrong shape 503, viewer 403, stranger 404; and the HTTP client against a stand-in vision service.
- AI helpers: the rewording, punctuation, picture description and sketch rules with their notes in both languages; viewers get a description, only editors improve a draft, describe a picture or clean text (403), strangers 404; blank text, an image that is not a PNG or SVG data address, a draft that is not blocks and no recognised blocks 400; a failing helper 503.
- A test checks that the generated OpenAPI document covers every endpoint of `docs/api/openapi.yaml` (the endpoints of later tasks are listed in `src/openapi.test.ts`).
- `db:seed` creates one test account per role (listed in README.md) and can run twice.
- Publishing: the site is served at its address, a second project with the same name gets `-2`, an earlier publication comes back exactly, only the project's own pictures are copied, viewer 403, stranger 404, host failure 502 with nothing kept.
- API keys: the key shown once, only its hash kept, its last characters listed; it reads its own site, changes nothing (403), reaches no other site, the list of sites or the account (403), even by a path that only starts like its own; unknown and deleted keys 401; `lastUsedAt` noted; editors list, viewers 403, only the owner makes and deletes keys; blank and too long names 400, at most 20.
- Own domains: names as typed, Cyrillic and refused ones; the records with and without `SITES_IPV4`; the subdomain chosen; the same name keeps its records, a new one gets new ones; pending until both TXT and CNAME (or A) are found, pending again without them; one active site per domain (409); forms from the domain and the pages' address once active; viewer reads, editor checks, owner sets and removes, stranger 404; 503 without publishing.
- Webhooks: added with a secret, listed (the secret for the owner only), deleted, 404 for unknown ones; editors and viewers cannot add, viewers cannot list, strangers 404; http, private IPs, `localhost`, too long addresses, no events and unknown events 400, at most 10; a signed `published` after publish and restore, only to the site's own webhooks for that event; `form-submitted` with the message from the runtime; a failing receiver logged, the others still sent; private, local and mapped addresses refused, also by name (`localhost`); the signature.
- Visitor stats: days in Bulgarian time, other sites' and modules' records left out, empty days as zeros, the default 30 days, 400 for a period outside 1–365, viewer yes, stranger 404; a published page's counter reaches the runtime and shows in the stats.

## Out of scope

- How sites are built and uploaded (`services/build`, `services/deploy`); custom domains and other hosts than our subdomains (later); the modules themselves (`services/runtime`), the AI assistant (`services/agent`), listing and deleting pictures (later).
- Sending e-mail through a real provider (SMTP or an e-mail API); deleting projects or accounts: later tasks.
- Rate limiting of login attempts: later, before the API is public.
