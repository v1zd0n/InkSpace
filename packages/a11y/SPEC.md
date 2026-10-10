# @ssb/a11y

## Purpose

Accessibility helpers used by the studio. announce() sends messages to screen readers and describePage() produces a text description of a page.

## Inputs

- `announce(message, { politeness, document })`: a short message in the UI language.
- `describePage()` (task A24): a page from `@ssb/schema`.

## Outputs

- `announce` writes the message into a visually hidden `aria-live` region (`polite` or `assertive`), created once at the end of `<body>`. Nothing visible changes and focus does not move.
- `prepareAnnouncer()` adds both live regions ahead of time; the studio calls it at start-up.

## Depends on

- Nothing; DOM APIs only.

## Rules

- The region is emptied and filled 50 ms later, so the same message twice in a row is still announced; when messages come quickly, only the latest one is said.
- Use `polite` for status (selected, saved, deleted) and `assertive` only for problems that need attention now (lost connection).
- Messages are short, plain sentences, e.g. "Избрано: Заглавие, ниво 1: Моята история".

## Done when

- `announce()` is covered by tests: hidden live regions created once, repeated messages announced again, latest message wins, separate assertive region.

## Out of scope

- Focus management and dialogs (the studio's components do that).
