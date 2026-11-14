# @ssb/build

## Purpose

The compiler that turns a saved site (pages, design tokens, settings) into a folder of static files that any web host can serve: HTML with its CSS, the web fonts of the theme and the uploaded pictures the pages use. Nothing runs on a server afterwards.

## Inputs

- A `Site` of `@ssb/schema`: `{ pages, tokens, settings }`.
- `BuildOptions`:
  - `siteUrl`: the public address of the site (e.g. `https://pekarna.example.bg`), for `sitemap.xml` and canonical addresses.
  - `icon`: the site's own icon, an uploaded picture's name under /media; without it the build makes `favicon.svg`, the first letter of the site's name on its primary colour (white or the text colour, whichever reads better).
  - `readMedia(name)`: the bytes of an uploaded picture by its file name under `/media/` (the API passes its file storage), or `null`.
  - `posts`: the blog's published posts (`PublishedPost` of `@ssb/content`), B19.
  - `bodyEnd`: trusted HTML at the end of every page's `<body>`, the blog's pages too (the visit counter of the runtime, B13). Never user content.
  - `readFont(path)`: the bytes of a Fontsource font file; by default read from `node_modules`.

## Outputs

- `buildSite(site, options)` → `BuiltSite { files, warnings }`: a map of paths (with `/`) to contents.
  - `index.html` for the home page (slug `""`), `<slug>/index.html` for every other page, so `/za-nas` works on every static host.
  - `fonts/<font>-<subset>-<weight>.woff2` for the web fonts of the theme (none for system fonts), with their `@font-face` rules in the page head.
  - `media/<name>` for every picture a page names under `/media/` (image `src`, links, `og:image`).
  - SEO (B7): `robots.txt` (with the sitemap's address when `siteUrl` is known), `sitemap.xml` (only with `siteUrl`; pages marked `noindex` left out), `404.html` (a "page not found" page in the site's language with a link home, `noindex`, between the menu and the footer of the home page, copied with ids of their own), and in every page's head: canonical link, `og:url`, `og:type`, `og:site_name`, `og:locale`, `twitter:card`, `twitter:image` and the page as schema.org `WebPage` JSON-LD. Title, description, `og:title`, `og:description`, `og:image` and `robots noindex` come from `renderDocument`.
  - The icon: `favicon.svg` (or the site's own picture) and `site.webmanifest` (name, language, colours, icon), named in every page's head with `apple-touch-icon` and `theme-color`.
  - The blog (B19), when there are posts: `blog/index.html`, the posts' list (the newest first, with the date and excerpt), and `blog/<slug>/index.html` for each post (title, date, categories, the text from `renderPostBody`, a link back to the list); both in `sitemap.xml`.
- `checkBuiltSite(files, { siteUrl?, pageLimit?, imageLimit? })` → `SiteCheck { pages, bytes, problems, external }`: what a visitor of the built site would run into, read from the files themselves ("Проверка на публикувания сайт").
  - `must`: links and pictures that lead to no file (`missingFile`), links to a place on a page that is not there (`missingAnchor`, `#top` and `#` always work), pages without a `<title>` (`noTitle`), pictures without an `alt` attribute (`imageNoAlt`; `alt=""` is a decorative picture and fine).
  - `should`: no `<h1>` or more than one (`noH1`, `manyH1`), a title two pages share (`duplicateTitle`), a page heavier than 1.5 MB with its pictures, fonts and styles (`heavyPage`), a picture over 400 KB (`heavyImage`, once per picture).
  - `external`: the links and embeds to other sites with the first page they are on; trying them needs the internet, so the API does it. Links to `siteUrl` count as inside the site.
  - The HTML is our own (attributes in double quotes), so `extractRefs(html)` reads it with regular expressions, and `resolveRef(ref, from, files)` finds the file a link leads to (`/za-nas`, `../media/a.jpg`, `kontakti` → `kontakti/index.html`).
- `writeSite(built, folder)`: writes the files into a folder.
- `pagePath(slug)`, `fontUrl(file)`, `BuildError` (with `issues`); `seoHead`, `sitemapXml`, `robotsTxt`, `notFoundPage`, `pageUrl`, `pageTitle`; `siteIconSvg`, `siteInitial`, `siteManifest`, `iconHead`.
- CLI: `pnpm --filter @ssb/build site --fixture smallBusiness <folder>` or `pnpm --filter @ssb/build site <site.json> <folder> [--media <folder>]`.

## Depends on

- `@ssb/schema`: `siteSchema`, `validate`, fixtures for the CLI.
- `@ssb/blocks`: `renderDocument`, `registry`, `fontFiles`, `fontFaceCss`.
- `@ssb/content`: `renderPostBody`, `PublishedPost`.
- `@fontsource/*` (SIL OFL 1.1, allowed for fonts by docs/fonts.md): the font files.

## Rules

- The HTML comes from the same `renderDocument` as the editor preview, in `publish` mode, so the published site looks exactly like the preview and has no `data-block-*` attributes.
- A site that is not valid (`siteSchema`, `validate()` with the block registry: two pages with one slug, unknown blocks, invalid props) is refused with a `BuildError` listing every problem; nothing is built.
- A missing picture does not stop the build: it is left out and named in `warnings`.
- Addresses are absolute (`/media/…`, `/fonts/…`): the site is served from the root of its domain, like the studio preview.
- The blog's pages are made of the site's own parts: the first top-level part of the home page with a navigation, a section with the title (the page's only `h1`) and a text block, and the last part with a footer; the post's HTML takes the text block's place after rendering, so it gets the theme's type. Their texts are in the site's language (Bulgarian, else English), dates in Bulgarian time.
- A page of the site with the address `/blog/` wins over the posts' list (with a warning); the posts' own pages are still made.
- `writeSite` refuses any path that would leave the output folder.
- JSON-LD is written with `<` as `<`, so no page text can close its script early.
- Page addresses end with `/` (`/za-nas/`), the address static hosts serve `za-nas/index.html` at without a redirect.

## Done when

- One HTML file per page, equal to `renderDocument` of the page; every sample page builds into valid HTML (html-validate).
- Used pictures are copied, missing ones are warnings; only the theme's web fonts are shipped.
- Invalid sites are refused with the reasons; `writeSite` writes a folder ready to host.
- Blog: a page per post with the menu, footer, date, categories and escaped text, its pictures copied; the list newest first; both in the sitemap; valid HTML; no blog without posts; a page at `/blog/` kept.
- sitemap.xml, robots.txt and 404.html are written; every page, the 404 page included, keeps valid HTML with the SEO tags.

## Out of scope

- Putting the folder online: `services/deploy` (B8).
- Loading the site from the database: the API's publish endpoint calls `buildSite`.
- Keeping posts and choosing which are published (the API); the scripts of feature modules (`services/runtime`).
