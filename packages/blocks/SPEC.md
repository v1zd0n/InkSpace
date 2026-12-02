# @ssb/blocks

## Purpose

The library of blocks that pages are built from. Each block is declared with defineBlock() and picked up by an auto-registry; the package also holds the HTML renderers and the CSS generator.

## Inputs

- Pages, tokens and site settings in the format of `@ssb/schema`.
- Block definitions: one file per block in `src/blocks/`, each `export default defineBlock({...})`.

## Outputs

- `registry`: every block definition, found automatically by `scripts/generate-registry.mjs` (it writes `src/registry.gen.ts`, which is not committed; `pnpm install` and every build, typecheck and test regenerate it). `registry` implements `BlockRegistryLike`, so `validate()` and `checkOp()` from `@ssb/schema` work with it.
- `renderDocument(page, { registry, tokens, settings, mode })`: a complete HTML document. `renderPage` and `renderBlock` give the body or one block.
- `generateCss(page, { tokens, registry })`: the whole stylesheet of a page.
- `checkA11y(page, registry)`: accessibility issues of a page; `a11yMessage(issue, 'bg' | 'en')` explains one.
- `newBlock(type, init)`: a block with its type's default props and style.
- `fonts`: system fonts and web fonts with Cyrillic (SIL OFL 1.1, self-hosted from Fontsource packages, docs/fonts.md): six plain ones, display and text faces for sites with a character of their own, and two handwriting fonts that only write the accent word of a heading. `textFonts` are the ones a theme may use. `fontFiles(ids)` lists the files and `fontFaceCss(ids, url)` writes their `@font-face` rules; the preview passes data: URLs, the build passes file addresses. `siteFontIds(tokens, pages, registry)` names the fonts a site needs: the theme's two and those its blocks ask for (a block's `fonts(block)`). `headingWeight(id)`: headings are bold unless their font has one weight only.

## Depends on

- `@ssb/schema` for the page format, tokens, breakpoints and style values.
- `zod` for the props schemas.

## A block definition

| Field             | What it is                                                                         |
| ----------------- | ---------------------------------------------------------------------------------- |
| `type`            | Unique name, e.g. `heading`                                                        |
| `category`        | `structure`, `layout` or `content`                                                 |
| `props`           | Zod object; every field has `.describe('<prop name>')`, used for its label         |
| `defaults`        | Props of a new block (must pass `props`, the registry checks it)                   |
| `defaultStyle`    | Style of a new block (optional), e.g. a new column is 6 of 12 wide                 |
| `styles`          | Style properties people can change on the block; the properties panel shows these  |
| `allowedChildren` | Types allowed inside; `@content` means every content block                         |
| `render`          | Semantic HTML; user text through `ctx.esc`, URLs through `ctx.url`                 |
| `css`             | Styles shared by the type, every selector inside `:where(...)`                     |
| `headingLevel`    | For heading-like blocks: their level, for the page outline and heading order       |
| `a11y`            | Accessibility rules: `{ id, check(block, context) }`                               |
| `sketch`          | How people draw the block on paper (used by the meaning rules, A13)                |
| `docs`            | English purpose, when to use, example props (for developers and the AI assistant)  |
| `labels`          | Bulgarian and English: block name, description, prop labels, help and option names |

## Props and the properties panel

The studio builds the settings of a block from its definition, so a block needs no UI code:

- `.describe('<prop>')` names the prop's label, help and option names in `labels`.
- Strings that may be longer than 200 characters get a text area; `.meta({ control: 'textarea' | 'url' | 'image' | 'colour' })` asks for one of these controls, `.meta({ control: '<name>' })` for a custom control the studio registered.
- `.meta({ group: 'advanced' })` shows the prop under "Advanced", e.g. the address of a section.
- `styles` lists the style properties the block offers; the panel shows only those.

## The first blocks

| Block                | HTML                                                                                                                                                                                                                                                                      | Allowed inside                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `page` (root)        | skip link, menu, `<main>`, then footers                                                                                                                                                                                                                                   | navigation, section, columns, spacer, footer                         |
| `section`            | `<section>` (a named region with a label); a bottom edge cut as a wave, torn paper, scallops, a zigzag or hills that laps over the next part, a surface (grain, paper, dots, grid) and air (particles)                                                                    | content, columns, spacer                                             |
| `columns` / `column` | 12-column grid / one column                                                                                                                                                                                                                                               | column / content, columns, spacer                                    |
| `heading`            | `<h1>`…`<h6>`; with a line above it (`eyebrow`, "01 · Програмата") an `<hgroup>` with that line in a `<p>`; one accent word written by hand, calligraphic, highlighted or underlined (`accent`, `accentStyle`)                                                            | –                                                                    |
| `text`               | paragraphs `<p>`                                                                                                                                                                                                                                                          | –                                                                    |
| `image`              | `<figure>` with `<img>` and `<figcaption>`                                                                                                                                                                                                                                | –                                                                    |
| `button`             | `<a>` styled as a button                                                                                                                                                                                                                                                  | –                                                                    |
| `spacer`             | empty `<div aria-hidden="true">`                                                                                                                                                                                                                                          | –                                                                    |
| `footer`             | `<footer>`                                                                                                                                                                                                                                                                | content, columns, spacer                                             |
| `navigation`         | `<header>` with a named `<nav>` and a list of links (one per line, "text \| address")                                                                                                                                                                                     | –                                                                    |
| `video`              | `<figure>` with a YouTube (nocookie) or Vimeo (dnt) player with a title, or `<video controls>`; a placeholder in the editor                                                                                                                                               | –                                                                    |
| `contact-form`       | `<form method="post">`: name, email, message with labels, types, autocomplete and "(задължително)" in words                                                                                                                                                               | –                                                                    |
| `card`               | `<div>` box: raised, outlined, tinted or plain; a first picture runs to its edges, a button sits at the bottom; a look as an object of the site's world: ticket, framed photo, sticky note, chalkboard, stamp                                                             | heading, text, image, button, feature, quote, stats, spacer, divider |
| `feature`            | an icon (one of 36 from Lucide, inline SVG hidden from screen readers), a heading of level 2–4 and a sentence                                                                                                                                                             | –                                                                    |
| `quote`              | `<figure>` with `<blockquote>` (paragraphs) and `<figcaption>`: author, role, a round photo as decoration                                                                                                                                                                 | –                                                                    |
| `gallery`            | `<ul>` of described pictures ("address \| description" per line), 2–4 columns (2 on phones), square, wide, tall or natural                                                                                                                                                | –                                                                    |
| `faq`                | native `<details>`/`<summary>` per question ("question \| answer" per line)                                                                                                                                                                                               | –                                                                    |
| `stats`              | `<dl>`: big numbers with what they count ("number \| what" per line)                                                                                                                                                                                                      | –                                                                    |
| `divider`            | `<hr>`: line, dots, a short accent or a wave                                                                                                                                                                                                                              | –                                                                    |
| `illustration`       | a hand-drawn picture (one of 14, inline SVG in the theme's colours), decoration or `role="img"` with a description; may draw itself in                                                                                                                                    | –                                                                    |
| `scene`              | the opening of a site as a world: a `<section>` with a painting across it (`fetchpriority="high"`), cut-out layers and a character (decoration), air, and the words on a plaque (paper, glass, a sign, a marquee, a ticket, or over a shade); may be a page's first block | heading, text, button, spacer, divider, stats                        |
| `sticker`            | a cut-out character or object (`<img>` with a transparent background), decoration or described; stands, peeks over the next part or tilts                                                                                                                                 | –                                                                    |
| `marquee`            | a band of short words between parts: the words once as a visually hidden list, the repeated band `aria-hidden`; slides only while scrolling                                                                                                                               | –                                                                    |

## Rules

- The editor preview and the published site use the same `renderDocument` and `generateCss`, so the editor shows exactly what gets published. In editor mode every block also gets `data-block-id` and `data-block-type`; nothing else differs.
- All user text is escaped; links and images only accept http(s), mailto, tel, site paths and #anchors. Unknown or invalid blocks render as a fixed comment that never repeats user data.
- CSS: tokens become custom properties (`--color-primary`, `--space-4`, …); every block gets the classes `t-<type>` and `b-<id>`. Type styles have zero specificity (`:where`), so styles set on one block always win; the element defaults of the base styles (`a`, `p`, `img`, headings) are inside `:where` too, so they never beat a type style. Styles follow base → tablet → mobile, except column spans: phones stack columns unless a phone span is set. `hidden` uses non-overlapping media ranges.
- A section can have a tone (`soft`, `brand`, `dark`: colours from the tokens, so text keeps its contrast; links and buttons inside turn round), a picture behind its content (a decorative `<img>`, darkened by default or lightened, a warning when it is neither) a height (`tall`, `screen`: centred content, a bigger first heading and paragraph) and a drawing over it (`drawing`: a transparent picture painted over the site in the studio, laid over the section from its top – 1280 px wide and centred, so it lies exactly where it was painted on a desktop, is cut at the sides on narrower screens and is as wide as the screen on phones; decoration with `alt=""`, not lazy, since a lazy picture of no size never loads).
- Icons: `iconIds` and `iconSvg(id)` – a fixed list, so a site can only name an icon, never send markup.
- Drawings: `illustrationIds` and `illustrationSvg(id, label?)` (`illustrations.ts`) – a fixed list too, drawn on a 320 × 240 sheet: outlines in the text colour (`currentColor`), patches of the main, accent and second colour, `paper` in the page colour. Their parts are typed strokes and patches, so new pictures follow the same look.
- Worlds: a `scene` opens a page with a painting and its layers; `sticker`s carry its character down the page; section edges, surfaces and air, card looks, a heading's handwritten accent word and a `marquee` band make the page one world instead of stacked boxes (see the snail's site maker, docs/site-maker.md). The air (`atmosphere.ts`) drifts in for under four seconds, then moves only with the scrolling; the layers of a scene move apart while scrolling (parallax); the character peeks in once; the bulbs of a marquee plaque blink three times; a band slides only while scrolling. The page clips anything that reaches past its sides (`overflow-x: clip` on `<main>`). A test checks that no animation of a page's stylesheet is `infinite`.
- Motion: an `illustration` with `motion: appear` draws itself in when the page opens (each small part then plays twice, all still within five seconds, WCAG 2.2.2); `scroll` draws it while it is scrolled into view; a section with `motion: rise` lets its content rise softly into place while scrolling. Scroll motion needs `animation-timeline: view()` (inside `@supports`); without it the content just stands there. All motion sits in `@media screen and (prefers-reduced-motion: no-preference)`, and editor mode renders none, so the page holds still while it is edited, for people who asked for less motion and on paper. Nothing needs JavaScript.
- Accessibility rules so far: one h1 per page, no skipped heading levels, images and drawings need a description unless decorative, buttons need a working address and a label that says where they lead, text must not be empty.
- Built-in texts of the published site (skip link, "opens in a new tab") follow the site language, not the studio language.

## Done when

- `defineBlock`, the auto-registry and the CSS generator are covered by tests.
- Each of the 8 blocks has tests: it renders valid HTML (html-validate), escapes user text and passes or reports its accessibility rules.
- Every prop has a label, and every enum option a name, in Bulgarian and English.

## Out of scope

- Turning sketches into blocks (`@ssb/sketch`), editing UI (`apps/studio`), deploying (`services/build`, `services/deploy`).
