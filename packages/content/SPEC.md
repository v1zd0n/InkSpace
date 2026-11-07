# @ssb/content

## Purpose

The blog's content model (B19), shared by the API, which keeps the posts, and the build service, which puts them on the published site: the format of a post's text, the helpers that read it, and its HTML.

## Inputs

- A post's text: a ProseMirror document, what the studio's TipTap editor writes (`PostBody` in `docs/api/openapi.yaml`): `{ type: 'doc', content: [...] }`.
- A post's title, for its address.

## Outputs

- `postBodySchema` (Zod): checks the shape of a document (nodes with `type`, `text`, `attrs`, `content`, `marks`), with limits on sizes; `maxDepth` and `depthOf` for how deep it nests.
- `docText`, `excerptOf(doc, 160)`: the text on one line, and its start for the post list and for sharing (cut at a word, with "…").
- `mediaOf(doc)`: the site's own pictures (`/media/<name>`) a post shows, so a build can copy them.
- `slugify(title)`: the post's address after `/blog/`, the same rule as the studio's editor; `postSlugPattern`.
- `renderPostBody(doc)`: the text as HTML; `safeHref`: the addresses a link or picture may have.
- `postStatuses`, `PostStatus`, `PublishedPost` (what the build needs of a post).

## Depends on

- zod (MIT).

## Rules

- HTML: paragraphs, headings (level 2 and 3 only: the title is the page's h1; others become the nearest), bullet and numbered lists (with `start`), quotes, pictures, line breaks; text bold, italic or a link. Empty paragraphs are left out.
- Every text and attribute is escaped. Links keep only `http(s):`, `mailto:`, `tel:`, `/…` and `#…`; pictures only `http(s):` and `/…`; anything else (`javascript:`, `data:`, `//other.site`) is dropped, the text stays. Links to other sites get `rel="noopener"`.
- A picture's description (`alt`) is trimmed; a picture marked decorative gets `alt=""`.
- Nodes the site does not know (a table, an embed) keep their text, without their look: nothing the editor adds later can put markup on the site.
- Addresses: Bulgarian letters in Latin by the Transliteration Act ("ия" at the end of a word is "ia", "България" is "Bulgaria"), other characters a hyphen, whole words up to 80 characters, `post` when nothing is left.

## Done when

- Tests: the schema takes the editor's documents and refuses other shapes; text and excerpt; depth; pictures of the site only; addresses from Bulgarian titles; safe and unsafe addresses; the HTML of every node and mark; no way to put a script on the site.

## Out of scope

- Keeping posts (`services/api`) and their pages on the site (`services/build`).
- The editor itself and its checks before publishing (the studio).
