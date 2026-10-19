# @ssb/a11y

## Purpose

Accessibility helpers used by the studio. announce() sends messages to screen readers, the contrast functions check colour pairs against WCAG, and describePage() produces a text description of a page.

## Inputs

- `announce(message, { politeness, document })`: a short message in the UI language.
- `contrastRatio(a, b)`, `checkContrast(text, background)`, `fixContrast(colour, against, target)`: colours as `#rrggbb` (or `{ r, g, b }`).
- `describePage(page, words, { level, issues, isContainer })` (task A24): a page (a `Page` of `@ssb/schema` fits), the words of the language the description is said in (`DescribeWords`, the studio builds them from its translations), `"summary"` or `"detailed"`, the page's accessibility issues (e.g. `checkA11y` of `@ssb/blocks`) and which blocks hold others.
- `naturalDescription(plain, rewrite?)`: the plain description and an optional AI rewrite.

## Outputs

- `announce` writes the message into a visually hidden `aria-live` region (`polite` or `assertive`), created once at the end of `<body>`. Nothing visible changes and focus does not move.
- `prepareAnnouncer()` adds both live regions ahead of time; the studio calls it at start-up.
- `contrastRatio` gives the WCAG ratio (1 to 21); `checkContrast` says whether it passes AA for normal text (4.5:1) and large text or UI parts (3:1).
- `fixContrast` returns the closest colour that passes: it changes the lightness one percent at a time, darker or lighter (whichever needs fewer steps), and keeps hue and saturation.
- `parseHex`, `toHex`, `rgbToHsl`, `hslToRgb` convert between the forms the colour picker shows.
- `describePageSentences` returns the description as sentences: the summary (the parts of the page, how many blocks of each kind, the main heading, what needs fixing) and, when detailed, one sentence per part with what it holds, the blocks inside columns grouped by column. `describePage` joins them. `pageFacts` gives the same facts without words.
- `excerpt(text, maxLength)` shortens a long text for a description at the last whole word, line breaks becoming pauses.
- `naturalDescription` returns the rewrite, or the plain description when the rewrite fails, is empty or is far longer than the description (then it must have added things that are not on the page).

## Depends on

- Nothing; DOM APIs only.

## Rules

- The region is emptied and filled 50 ms later, so the same message twice in a row is still announced; when messages come quickly, only the latest one is said.
- Use `polite` for status (selected, saved, deleted) and `assertive` only for problems that need attention now (lost connection).
- Messages are short, plain sentences, e.g. "Избрано: Заглавие, ниво 1: Моята история".
- Contrast uses the WCAG 2.2 relative luminance (sRGB, threshold 0.04045). Contrast results are always shown in words too, never only as a colour.
- The description is deterministic and works offline: the same page always gives the same words, without AI. Blocks are read in reading order; boxes that only hold others (sections, columns) say what they hold instead of being listed themselves. AI may only rewrite the finished text, never add facts.

## Done when

- `announce()` is covered by tests: hidden live regions created once, repeated messages announced again, latest message wins, separate assertive region.
- Contrast and "fix it" are tested with known colour pairs (#767676 on white 4.54:1, #777777 4.48:1, blue 8.59:1, red 4:1, black on white 21:1).
- `describePage()` is tested with English test words here and with the studio's Bulgarian and English words for every block type in apps/studio (src/editor/describe).

## Out of scope

- Focus management and dialogs (the studio's components do that).
