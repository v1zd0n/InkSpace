# API contract changes

What changed in `docs/api/openapi.yaml`, newest first. Student B reviews each change before
`services/api` implements it; the studio's mock implements every change already. What the AI
endpoints ask the model and what they must answer: [ai-prompts.md](ai-prompts.md).

## 0.27.0-draft (taking a site offline)

- New: `POST /projects/{projectId}/unpublish` (`unpublishProject`), editors and owners: `204`;
  `409 not_published` when the site is not online, `502 unpublish_failed` when the host did not
  remove the files (the site stays online), `503` without publishing. The project, its earlier
  publications, its address and its own domain stay, so publishing again brings the site back.
  Before this the only way to take a site down was to delete the project.

## 0.26.0-draft (deleting a person's data) - by B

- New: `DELETE /auth/me` (`deleteMyData`): `204`, `401` without a session. Sites the person
  owns alone are deleted (like `DELETE /projects/{projectId}`); shared sites stay for the other
  owners. Built in `services/api` and the studio's mock; "Изтрий профила" calls it before
  `delete_my_account`, so no sites, pictures or published pages stay behind on our server.

## 0.25.0-draft (limit on accessibility reports) - by B

- `POST /feedback` may answer `429` (`TooManyAttempts`) after 5 reports from one address in an
  hour, so nobody can flood the team's inbox. The studio's form then says to wait about an
  hour instead of blaming the connection.

## 0.24.0-draft (the check of the published site) - by A

- New: `POST /projects/{projectId}/site-check` (`runSiteCheck`) answers `200` `SiteCheck`: the
  publication online now, built again exactly as it went online, read file by file (links and
  pictures that lead nowhere, missing places on pages, titles, main headings, pictures without
  `alt`, heavy pages and pictures), and up to 40 links to other sites tried (public addresses
  only). Each `SiteCheckProblem` has its `address` on the site and, when it can be told, the
  `pageId`, `pageTitle` and `blockId` to go to in the editor. Editors and owners; `409`
  `not_published` when nothing is online.
- New: `GET /projects/{projectId}/site-check` (`getSiteCheck`) answers `SiteCheckResult`, the
  last report kept with the publication online now, or `check: null`. Any role.

## 0.23.0-draft (projects in order) - by A

- `Project` has four new fields: `favourite` and `archived`, marks of the current user alone;
  `pageCount`; and `preview` (`ProjectPreview`: the theme's `colours` and the `blocks` of the
  home page from afar, at most 6), for the little picture of the site on its card.
- New: `PATCH /projects/{projectId}/mark` (`markProject`, body `ProjectMarks`: `favourite`,
  `archived`, both optional) answers `200` with the `Project`. Any role; other members keep
  their own marks. Archiving deletes nothing.

## 0.22.0-draft (templates of one's own) - by A

- New: `GET /templates` (`listTemplates`, `TemplateList`), and `POST /templates`
  (`saveTemplate`, body `SaveTemplateRequest`: `projectId`, `name`) that answers `201`
  `Template`, a frozen copy of the site (pages, pictures copied, theme, modules, posts as
  drafts). A new site from a template: `POST /templates/{templateId}/sites`
  (`createSiteFromTemplate`, body `name`) answers `201` with the new `Project`. Deleting one:
  `DELETE /templates/{templateId}` (`deleteTemplate`) answers `204`; the sites made from it
  stay. A template is only its owner's; anything else is `404`.
- `GET /projects` no longer lists templates.

## 0.21.0-draft (downloading a site) - by A

- New: `GET /projects/{projectId}/export` (`exportSite`) answers `200` `application/zip`, the
  site as it is now, built as it would go online, as an attachment named after the site
  (`pekarna.zip`). Nothing goes online. Editors and owners (viewers `403`); `400`
  `invalid_site` when the site cannot be built. Works where publishing is not set up.

## 0.20.0-draft (the icon of a published site) - by A

- New: `GET /projects/{projectId}/icon` (`getSiteIcon`) and `PUT /projects/{projectId}/icon`
  (`saveSiteIcon`, body `SiteIcon`: `icon`, the file name of one of the project's pictures, or
  null). The next publish shows that picture as the site's icon; without one the site gets an
  icon made from the first letter of its name on its primary colour (`favicon.svg`), and every
  published site now has `site.webmanifest`. A picture of another project is `400`
  `validation_failed` (`fields.icon`); viewers get `403`.

## 0.19.0-draft (renaming, moving and copying pages) - by A

- New: `PATCH /projects/{projectId}/pages/{pageId}` (`changePage`, body `ChangePageRequest`:
  `title` and/or `position`) answers `200` with the site's pages (`PageList`). A new title gives
  a new address (the home page keeps `/`); a new position moves the page, the home page first.
  Every page's menu follows.
- `CreatePageRequest` may name `copyOf`, a page of the site to copy instead of a new one.
- Built in `services/api` and the studio's mock, with the rules of `@ssb/pages`.

## 0.18.0-draft (pages of a site) - by A

- New: `POST /projects/{projectId}/pages` (`createPage`, body `CreatePageRequest` with a
  `title`) answers `201` with the new `PageDocument`; `DELETE /projects/{projectId}/pages/{pageId}`
  (`deletePage`) answers `204`, or `400` `home_page` for the home page. Editors and owners.
- Pages are joined by the menu: on both, the `navigation` block of every page is changed to
  list every page (`Title | /slug/`), a new version of each page that changes; a new page takes
  the home page's menu and footer. The rules are pure, in the new package `@ssb/pages`, which
  `services/api` and the studio's mock both use. Built in `services/api` and the mock.

## 0.17.0-draft (deleting a project) - by B

- New: `DELETE /projects/{projectId}` (`deleteProject`), owner only: `204`; editors and
  viewers `403`, strangers `404`. Everything of the project goes, its pictures and its
  published site too. Built in `services/api`. Still needed in the studio (A): the mock handler
  and a "Изтрий сайта" button that asks first (for example, typing the site's name).

## 0.16.0-draft (limits on logins) - by B

- `POST /auth/register` and `POST /auth/login` may answer `429` (`TooManyAttempts`,
  `code` = `too_many_attempts`) after 20 attempts from one address in 15 minutes, with a
  `Retry-After` header and `retryAfterSeconds`. The studio signs in with Supabase, so it does
  not meet this answer.

## 0.15.0-draft (publishing) - by B

- `POST /projects/{projectId}/publish`, `GET /projects/{projectId}/publications` and
  `POST /projects/{projectId}/publications/{publicationId}/restore` are built. The shapes
  (`PublishResult`, `PublicationList`, `Publication`) did not change.
- New answers of publish and restore: `400 invalid_site` (with `issues`), `403` for viewers,
  `502 publish_failed` (the host did not take the files; the old site stays online) and
  `503 publishing_unavailable` (the server has no place for sites).
- The address comes from the project's name at the first publish and stays:
  "Пекарна Роза" → `https://pekarna-roza.<domain>/` (`-2`, `-3`, … when taken). In development
  it is `http://pekarna-roza.localhost:3000/`, served by the API itself.

## 0.14.0-draft (signing in with Supabase) - reviewed by B

- New security scheme `bearerAuth` (`Authorization: Bearer <JWT>`): the access token of a
  Supabase session of the project, which is how the studio signs people in now. Every endpoint
  that needs a user takes it as well as the old `sessionCookie`; nothing else changed.
- The API checks the token's signature against the project's public keys
  (`<SUPABASE_URL>/auth/v1/.well-known/jwks.json`), its issuer (`<SUPABASE_URL>/auth/v1`) and
  audience (`authenticated`). The person is the `users` row whose id is the token's `sub`, made
  on their first request (name from the account's metadata). The token's e-mail is never used to
  reach an existing account, since Supabase does not confirm it for now.
- A request with a token that is not valid is treated as having none (`401` where a user is
  needed).

## 0.13.0-draft (B5, picture uploads) - by B

- `POST /projects/{projectId}/media` is built. `Media` gets optional `width`, `height` and
  `variants` (smaller WebP versions, each `{ url, width, height }`); nothing that existed changed.
- `url` is `/media/<id>.<ext>`, the same shape as the studio's mock. The API serves these files
  publicly at `GET /media/<name>`; in development the studio's dev server needs to pass `/media`
  to the API instead of answering it itself.
- Uploading needs the `editor` role (viewer `403`); other answers as in 0.11.0, plus
  `400 not_an_image` for a file that starts like a picture but cannot be read.

## 0.12.0-draft (B2–B4, the real API) - by B

- `GET /projects/{projectId}/pages/{pageId}/versions` (`listPageVersions`): every saved version
  of a page, newest first (`PageVersion { version, kind, operationCount, restoredFrom, createdAt,
author }`).
- `POST /projects/{projectId}/pages/{pageId}/versions/{version}/restore` (`restorePageVersion`,
  body `{ baseVersion }`): brings an older page back as a new version; `400 already_current`.
- Roles per project (`owner`, `editor`, `viewer`): `Project.role` is the current user's role, and
  saving page or site operations as a viewer is `403 forbidden` (new `Forbidden` response).
- `services/api` implements auth, projects, site, pages and versions; every other endpoint is
  listed as "not built yet" in `services/api/src/openapi.test.ts`.

## 0.11.0-draft (A25, the blog editor) - needs review by B

- Posts (B19): `GET/POST /projects/{projectId}/posts`, `GET/PUT/DELETE
/projects/{projectId}/posts/{postId}`, `POST …/publish` (now, or scheduled with `at`) and
  `POST …/unpublish`. `Post` is a `PostSummary { id, title, slug, status, categories, publishAt,
publishedAt, updatedAt }` with `body`, `excerpt`, `version` and `createdAt`; saving needs
  `baseVersion` (`409 version_conflict` otherwise), like pages.
- `PostBody` is the ProseMirror document the studio's TipTap editor writes: paragraphs, headings
  2–3, lists, quotes, images with `alt`, bold, italic, links. The build service renders it.
- `POST /projects/{projectId}/media` (multipart `file`, JPEG/PNG/WebP/GIF up to 8 MB) → `Media
{ id, url, contentType, size }`.
- AI helpers (B22): `POST …/assistant/alt-text` suggests a picture's description (the author
  confirms it), `POST …/assistant/clean-text` adds punctuation to dictated text; the studio
  refuses a cleaned text whose words are not exactly the dictated ones.
- Questions for B:
  - Who publishes scheduled posts on time: a job in the API, or the runtime service?
  - Should a published post's edits wait for "Публикувай" again (as now), or go online at once?

- New endpoint `POST /projects/{projectId}/sketch/improve` (`improveSketch`): the optional
  improvement of a page drafted from a drawing. Request `SketchImproveRequest { image, draft,
blocks, language }` – a PNG of the sheet (SVG from the accuracy report), the pipeline's draft
  as page blocks, and the block catalogue `SketchBlockInfo { type, purpose, whenToUse,
allowedChildren }`. Answer `SketchImprovement { blocks, notes }`; `503 ai_unavailable`.
- The studio refuses any answer that is not a valid page (format, block types, props, allowed
  children, unique ids, at most 300 blocks) and shows the differences before anything changes.
- The accuracy report measures every page with and without the improvement
  (`pnpm --filter @ssb/sketch evaluate --ai-url <this endpoint>`); until the model answers, the
  numbers come from stand-in rules (`standInImprovement` of packages/sketch), and the mock
  answers with them too.
- Questions for B:
  - Which model reads the picture best for this, and what does a request cost? A drawing is a
    PNG of 640 × 900 px.
  - Should the model also return its confidence per block, so the studio can mark unsure
    blocks for "Did you mean…?" (A15)?

- New endpoint `POST /projects/{projectId}/sketch/photo` (`readSketchPhoto`), multipart with
  the photo in `file`. The API passes it on to the vision service (`services/vision`,
  `POST /photo`, same form) and returns its answer `PhotoSketch { sketch, sheet, marks }`:
  `sketch` is a `Sketch` of packages/sketch with pen strokes only, `sheet` says whether (and
  where) the edges of the sheet were found. `400 validation_failed` / `not_an_image`,
  `413 too_large` (12 MB), `415 unsupported_type` (JPEG, PNG, WebP), `503 vision_unavailable`.
- The photo is never stored. The studio checks the sketch with `sketchSchema` before it uses it.
- Questions for B:
  - Docker Compose already has the service (profile `vision`, port 8000, image built from
    `services/vision`); can the API reach it as `http://vision:8000` and the deploy run it
    next to the API?
  - Rate limit per user: reading takes about a second of CPU per photo.

## 0.8.0-draft (A24, "describe my page") - needs review by B

- New endpoint `POST /projects/{projectId}/assistant/describe` (`rewriteDescription`): the
  optional rewrite of a page description in more natural words. Request
  `DescriptionRewriteRequest { text, language, level }` (the description the studio made),
  answer `200 DescriptionRewrite { text }`, `400 validation_failed`, `503 assistant_unavailable`.
- The description itself never needs the API: the studio makes it from the page, offline. The
  rewrite may only change the wording – the same facts in the same order, nothing added – and the
  studio keeps the plain description when the answer is empty, fails or is far longer.
- Questions for B:
  - Can this use the same model and limits as the assistant chat, with a system prompt like
    "Rewrite this description of a web page for a blind person in plain Bulgarian. Keep every
    fact and the order; add nothing"?
  - Should the answer stream (it can be long for a detailed description), or is one JSON answer
    enough? The studio shows the plain description while it waits.

## 0.7.0-draft (A19, accessibility) - needs review by B

- New endpoint `POST /feedback` without a session (`security: []`): a report about an
  accessibility problem from the form of the accessibility statement (`/accessibility`).
  `FeedbackRequest` `{ kind: 'accessibility', message, page, assistiveTech, email }` (only `kind`
  and `message` must have content; `email` is `null` when the person wants no answer),
  `201 FeedbackReceipt { id, receivedAt }`, `400 validation_failed`.
- Questions for B:
  - Where should reports go: a table the team reads in an admin page, an email to the team, or
    both? The statement promises an answer within 10 working days when an email is given.
  - Rate limiting: the form is public, so the API should limit reports per address (and maybe
    ask for a simple, accessible check – never a picture CAPTCHA).

- New endpoint `POST /projects/{projectId}/assistant/chat` for the agent (B14). The request is
  what the AI SDK's `useChat` sends (`id`, `messages`, `trigger`, `messageId`) plus `pageId`,
  `pageVersion` and `language` (`AssistantChatRequest`). The answer is the AI SDK UI message
  stream (server-sent events): text parts, then at most one `data-proposal` part with an
  `AssistantProposal` `{ id, pageId, baseVersion, operations }`, where `operations` are page
  operations from `@ssb/schema`. The agent does not change the page; the studio shows the
  proposal, and when people accept it, saves the operations through the normal page operations
  endpoint (one undo step). `503 assistant_unavailable` when the model is down.
- On the server, `streamText(...).toUIMessageStreamResponse()` or `createUIMessageStream` with
  `writer.write({ type: 'data-proposal', data })` gives exactly this format; the studio's mock
  (`apps/studio/src/mocks/assistant.ts`) builds its answers the same way.
- Questions for B:
  - The studio validates every proposal with `operationSchema` and the blocks' rules before it
    shows it. Should the agent also run `checkOp` before sending, and retry the model when a
    proposal does not fit?
  - Should the agent see the whole page in each request (the studio sends only `pageId` now), or
    load it itself with the user's session?
  - Site changes (colours, fonts): a second part `data-site-proposal` with `SiteOperation`s
    later?

- Forms: `GET /projects/{projectId}/forms` (`FormList`: the recipient and every contact form of
  the site with its page and number of messages) and
  `GET /projects/{projectId}/forms/{formId}/submissions` (newest first).
- Publishing: `GET /projects/{projectId}/publications` (newest first, `current` marks the one
  online) and `POST …/publications/{publicationId}/restore` (puts an earlier one online again; the
  history stays). `POST …/publish` now also adds a publication.
- Search texts: `PUT /projects/{projectId}/pages/{pageId}/seo` with `{ baseVersion, seo }`
  (checked with `seoSchema` of `@ssb/schema`), `200 { version }`, `409 version_conflict` like page
  operations.
- Domain: `GET`, `PUT` (`{ name }`) and `DELETE /projects/{projectId}/domain`, and
  `POST …/domain/check`. `DomainState` has the site's own `address` and `custom`
  (`{ name, status: pending | active, records: DnsRecord[] }`).
- Visitors: `GET /projects/{projectId}/analytics?days=30` (1–365): visits per day, per page and
  the total; no cookies, no IP addresses.
- Team: `GET …/team` (members with roles owner / editor / viewer, open invitations),
  `POST …/team/invitations`, `DELETE …/team/invitations/{invitationId}`,
  `PATCH` and `DELETE …/team/members/{memberId}`.
- Advanced: `GET` and `POST …/api-keys` (the answer to `POST` holds the whole key once),
  `DELETE …/api-keys/{keyId}`; `GET` and `POST …/webhooks` (https address and events
  `published`, `form-submitted`), `DELETE …/webhooks/{webhookId}`.
- Feature modules: `GET …/modules` and `PATCH …/modules/{moduleId}` with `{ enabled }`.
- Questions for B:
  - Search texts are page data, and page data changes through operations. `@ssb/schema` has no
    operation for `page.seo` yet, so this draft uses its own endpoint with the page version. Would
    you rather add an `updateSeo` operation (with its inverse) and drop the endpoint? The studio
    would then save it like any page change, with undo.
  - Who may do what: should viewers see the form messages (they may contain personal data)?
  - Domain checks: the mock answers `active` on the second check. Will the real check run in the
    background (and send a webhook), or only when people press "Провери"?
  - Analytics: is one number per day and per page enough for B13, or should we add referrers?

- New endpoints `GET` and `PUT /projects/{projectId}/forms/settings` with `FormSettings`
  `{ recipient: string | null }`: the email address that receives the messages of the site's
  contact forms. The wizard sets it when people choose a contact form; the Management tab (A17)
  changes it. `400 validation_failed` when `recipient` is not an email address.
- Questions for B:
  - Should the forms service (B11) confirm the address (an email with a link) before sending
    messages to it? The studio can show "waiting for confirmation" if the API says so.

## 0.3.0-draft (A9, theme editor) - needs review by B

- `Site` has a new required field `version` (integer, from 0). It grows with every saved batch of
  site operations, separately from the page versions.
- New endpoint `POST /projects/{projectId}/site/operations` with `{ baseVersion, operations }`.
  `operations` are `SiteOperation`s from `@ssb/schema` (so far only `updateTokens`, a partial
  patch of colours, fonts, spacing and radii). Same rules as page operations: applied in order
  with `applySiteOp`, all or nothing, `200 { version }`, `400 invalid_operations`,
  `409 version_conflict` with `currentVersion`.
- Questions for B:
  - Should site settings (name, language) also change through site operations later
    (`updateSettings`)? The format allows adding it.
  - Storage: the site version can live next to the tokens in the projects table.

## 0.2.0-draft (Phase 0, step 0.11)

- Projects (list, create, open), the site (settings, tokens, pages), loading a page, saving page
  operations with a version check, publishing.

## 0.1.0-draft (A1)

- Session: register, log in, log out, current user.
