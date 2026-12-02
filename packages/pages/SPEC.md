# @ssb/pages

## Purpose

The pages of a site and the menu that joins them. A site starts with its home page; more pages are added and taken away, and the menu (`navigation` block) of every page always lists every page, so a visitor can go from any page to any other. Pure rules: `services/api` runs them when a page is added or deleted, and the studio's mock API runs the same ones.

## Inputs

- A new page's title, and the addresses (slugs) the site's pages already have.
- The site's pages in their order (`PageEntry`: id, slug, title) and a page (`Page` from `@ssb/schema`).
- The home page, whose menu and footer a new page takes.

## Outputs

- `pageSlug(title, taken)`: the address of a new page from its title, in latin letters with the blog's rule (`slugify` of `@ssb/content`; "За нас" → `za-nas`), with `-2`, `-3`… when it is taken; never an address the site uses itself (`reservedSlugs`: `blog`, `media`, `fonts`, `assets`, `api`); `stranitsa` for a title with no letters.
- `pagePath(slug)`: where a page is on the published site (`/`, `/za-nas/`); `isPageLink(href)`, `pageOfLink(href, pages)`: whether a menu link leads to one of the pages, and to which (the studio's preview follows such links to the page in the editor).
- `menuLinks(current, pages)`: the links of a menu for these pages – one a page, in their order, as `Title | /slug/`, then the menu's other links (places on the page, other sites) that are not about a page. With one page left, only the other links stay (or a link to the top of the page).
- `menuOperations(page, pages, brand?)`: the `@ssb/schema` operations that make every menu of a page list the pages (`updateProps` of its `links`, only where they change); a page without a menu gets one at its top (`insert`, with the site's name as its brand) once the site has two pages.
- `newPage({ id, title, slug, home })`: a new page with copies of the home page's menu and footer (new block ids) and between them a section with the title as its heading (level 1) and a first text.
- `projectPreview(tokens, home)`: the little picture of a site on its card in "Моите проекти" – the theme's `colours` (background, text, primary) and what the home page is made of from afar, top to bottom (`navigation`, `hero` for the first part with a level-1 heading or a button, `text`, `columns`, `picture` (a photo, gallery, video or drawing), `form`, `footer`; at most 6, spacers and empty sections left out). The API sends it with every project; the mock makes the same.

## Depends on

- `@ssb/schema` (page format, operations), `@ssb/blocks` (`parseMenuLinks`, the menu's text format), `@ssb/content` (`slugify`).

## Rules

- Every change of a page is an operation of `@ssb/schema`; nothing here changes a page itself.
- No DOM, no database: the same rules on the server and in the studio.
