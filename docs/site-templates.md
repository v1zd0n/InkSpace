# Starter website templates

The five templates in `apps/studio/src/wizard/templates` are editable pages built
from the existing block registry. They are used when creating a site through
**Нов сайт**. The landing-page gallery draws its previews from the same block trees.

The JSON files are written by `apps/studio/scripts/site-templates.mjs`
(`pnpm --filter @ssb/studio templates`); change the templates there, not in the
JSON files.

| Template       | Theme   | Composition                                                                                                        | Optional sections                      |
| -------------- | ------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| Blog           | Elegant | An opening with a notebook, three article cards, a quote on a band of the main colour, the author with a cup       | Статии, За мен                         |
| Portfolio      | Night   | A dark opening with an easel, project cards, the way of working with numbers, a review with sparkles               | Проекти, Умения, Отзиви                |
| Small business | Classic | An opening with a little shop, service cards, a band of the main colour with numbers and a plant, hours, questions | Услуги, За нас, Работно време, Въпроси |
| Organisation   | Nature  | An opening with people together, the mission with a plant and numbers, activity cards, ways to help and a quote    | Мисия, Дейности, Включете се           |
| Event          | Bold    | A dark opening with balloons, a timed programme, the place with a calendar, questions with a microphone            | Програма, Място, Въпроси               |

Every template ends with a contact form beside an envelope or a paper plane.

## Colours

Each template comes with its own theme: the wizard asks no question about colours.
The theme is changed later in the editor (Тема), and everything follows it, the
drawings too.

## Drawings and motion

- The drawings are `illustration` blocks (hand-drawn, inline SVG in the theme's
  colours; see `packages/blocks/SPEC.md`). They are decoration, hidden from screen readers.
- The drawing at the top (`hero-art`) draws itself in when the page opens. The others
  draw themselves while they are scrolled into view.
- Every part after the first rises softly into view (`motion: rise` on the section).
- A photo from the wizard takes the place of the drawing at the top.
- Nothing moves for people who asked for less motion, on paper, or while the page is
  edited. Nothing loops: what plays by itself is still within five seconds.

## Rules the templates keep

- Colours, fonts and spacing use theme tokens. Text, cards, icons, drawings, sections
  and forms remain normal editor blocks. The wizard's name, description, optional photo
  and section choices are applied by `buildBlocks`. Changes go through schema
  operations when the new site is created.
- Optional sections keep their ids and anchors. Leaving one out removes its menu entry
  and every call to action targeting it. A site without a contact form keeps no contact
  buttons.
- A card fills the height of its column, so it always stands alone in one.
- Numbers (`stats`) sit in a row, because placed straight in a section they would lose
  its centring.
- Sample names, numbers, hours and addresses are starter content to personalise. Event
  dates and addresses are left explicitly unconfirmed.

## Gallery and checks

The gallery supports the same cards, features, numbers, questions, drawings, column
spans, dividers and section tones. Its shapes remain decorative, and the template
names and sections are given as readable text.

Checks cover schema validity, heading structure, personalised answers, the photo in
the place of the drawing and every combination of optional sections.

`e2e/site-templates.spec.ts` renders the actual website documents with self-hosted
fonts and does the following:

- scans accessibility (without motion);
- checks 768 px, 390 px and 320 px reflow;
- follows the contact link and fills the email field;
- with motion on, checks that the drawings draw themselves and every part ends fully
  visible after scrolling.

Screenshots go to the ignored `.local` folder.
