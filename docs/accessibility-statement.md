# Accessibility statement

The studio shows this statement at `/accessibility` (in Bulgarian and English, from
`apps/studio/src/i18n/locales`); this file is the version for the project documentation.
Review it with every release and update `statementDate` in
`apps/studio/src/accessibility/AccessibilityPage.tsx`.

## Aim

Sketch Site Builder aims for level AA of the Web Content Accessibility Guidelines (WCAG) 2.2.
Everyone should be able to build a site with it: with a keyboard, a screen reader, their voice,
enlarged text or a shaking hand.

## Status: partly meets WCAG 2.2 AA

The automatic checks pass on every screen and dialog, in every accessibility mode. The manual
check with screen readers (docs/a11y-test-protocol.md) is under way; this statement says "partly"
until its results are in. Known gaps and their alternatives:

| Gap                                                                       | Alternative                                                                  |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Drawing a sketch with a mouse, finger or pen needs movement (2.5.7).      | Ready-made shapes placed and resized with the keyboard; the question wizard. |
| Voice control needs Chrome or Edge (the only browsers with speech input). | Every voice command is also a keyboard action and a typed command.           |
| The preview of the site is for looking; its links do not work.            | The layers tree and the settings change the site.                            |
| Texts and image descriptions of sites are written by their makers.        | The studio warns about missing descriptions and low contrast.                |
| The assistant's answers come from AI and can be wrong.                    | Every change is shown in words and in the preview and waits for Accept.      |

## What people can adjust

The "Достъпност" button at the top of every page opens the accessibility settings: large buttons
and text (targets of at least 48 px), high contrast, an easier-to-read font (Andika, SIL OFL
1.1, with Cyrillic), no motion, and plain language. They apply at once and are kept in the
browser. The studio also follows the system's "more contrast" and "reduce motion" wishes, and
Windows high-contrast themes.

## How it is checked

- axe (WCAG 2.0–2.2 A and AA rules and best practices) on every screen and dialog in CI, also in
  every accessibility mode and in forced colours.
- The whole flow (wizard → edit → publish → form messages) by keyboard only, in CI.
- A blog post written, illustrated (with a description of the picture) and published by keyboard
  alone and by voice alone, in CI.
- Reflow at 320 px wide (WCAG 1.4.10), also with large text, in CI.
- Accessibility-tree snapshots of the editor in CI.
- Manual runs with NVDA, VoiceOver and TalkBack (docs/a11y-test-protocol.md).
- Testing with people with disabilities (docs/user-testing).

## Feedback

The statement page has a form ("Съобщете за проблем") that sends `POST /feedback` (API draft
0.7.0). The team reads every report and answers within 10 working days when an email is given.
