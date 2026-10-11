# API contract changes

What changed in `docs/api/openapi.yaml`, newest first. Student B reviews each change before
`services/api` implements it; the studio's mock implements every change already.

## 0.5.0-draft (A17, Management tab) - needs review by B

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
