---
paths:
  - 'apps/studio/**'
---

# Studio accessibility rules

Every UI element in apps/studio works by keyboard and screen reader (WCAG 2.2 AA).

- Use native elements first (`button`, `a`, `input`, `label`, `dialog`). Add ARIA only when no native element fits.
- Everything clickable is reachable with Tab and works with Enter / Space. Focus order follows the visual order.
- Focus is always visible. Do not remove outlines without a replacement that meets 3:1 contrast.
- Every control has an accessible name: a visible `label`, or `aria-label` / `aria-labelledby`.
- Dialogs and popovers move focus in, trap it while open, close on Escape and return focus to the trigger.
- Status changes (save, publish, errors, AI results) are announced through `announce()` from packages/a11y.
- The drawing canvas has a keyboard and voice alternative for every action, and a text description of the page (`describePage()`).
- Text contrast at least 4.5:1 (3:1 for large text and UI parts). Do not convey meaning by colour alone.
- Pointer targets at least 24x24 CSS px. Drag actions have a single-pointer or keyboard alternative.
- UI text is Bulgarian and comes from translation keys; set `lang="bg"` on the document.
- `eslint-plugin-jsx-a11y` (strict) must pass. Do not disable its rules inline.
