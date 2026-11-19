# Starter website templates

The five templates in `apps/studio/src/wizard/templates` are editable pages built
from the existing block registry. They are used when creating a site through
**Нов сайт**. The landing-page gallery draws its previews from the same block trees.

The JSON files are written by `apps/studio/scripts/site-templates.mjs`
(`pnpm --filter @ssb/studio templates`); change the templates there, not in the
JSON files.

## Every template is a world

Each template is built like the award-winning sites in the references (TAMU Datathon,
Hack the Hill, Porchlight) and like the sites the snail makes (`docs/site-maker.md`):
one idea carried through the whole page.

- **A painted scene at the top** (`scene` block): the painting fills the screen, and
  the name and the words about the site stand on a plaque that belongs to the world.
- **The character and the objects of the world further down** (`sticker` blocks):
  the same owl, cat or hedgehog appears again, peeking over a card or standing
  beside the questions.
- **Cards that are things of the world**: tickets, notes, polaroids, a chalkboard or
  stamps (the `look` of the card).
- **Numbered chapters**: the small line over a heading (`eyebrow`, "01 · Програма")
  and a word written by hand (`accent`).
- **A band of words** between the parts (`marquee`), where it fits the world.
- **Edges and surfaces**: a part's bottom edge (wave, torn paper, hills, zigzag) is
  given where the next part has another tone, so it is seen; soft parts get a surface
  (paper, grain, grid).

| Template       | World               | Scene and plaque                           | Cut-outs                  | Cards               | Optional sections                      |
| -------------- | ------------------- | ------------------------------------------ | ------------------------- | ------------------- | -------------------------------------- |
| Event          | Нощен панаир        | A night fair, the name on a marquee        | Owl usher, tickets        | Tickets, a note     | Програма, Място, Въпроси               |
| Small business | Улицата сутрин      | A street in the morning, a sheet of paper  | Ginger cat, basket        | Notes, a chalkboard | Услуги, За нас, Работно време, Въпроси |
| Organisation   | Общата градина      | A garden on the hills, a hanging sign      | Hedgehog gardener, basket | Stamps, a note      | Мисия, Дейности, Включете се           |
| Blog           | Нощната читалня     | A reading nook at night, frosted glass     | Sleeping cat, notebook    | Polaroids           | Статии, За мен                         |
| Portfolio      | Ателието на покрива | A rooftop studio at dusk, a sheet of paper | Easel, paint palette      | Polaroids           | Проекти, Умения, Отзиви                |

Every template ends with a contact form. A personal page uses the portfolio.

## Themes

Each template has a theme of its own (`theme` in the JSON): colours, fonts, spacing
and corners. The wizard asks no question about colours. The theme is changed later in
the editor (Тема), and everything follows it. `palette` names the ready-made theme
closest to it, for places that only know the ready-made ones.

- **Contrast:** every text colour is readable on the background (WCAG AA). A test
  checks the pairs of every theme.
- **Fonts:** a heading font and a text font from the fonts with Cyrillic
  (`packages/blocks/src/fonts.ts`). The handwritten word of a heading adds Caveat or
  Marck Script by itself.
- **Bulgarian letter forms:** Montserrat, Lora, Unbounded, Cormorant Garamond and
  Manrope draw the Bulgarian forms of the letters on a Bulgarian page (д like g,
  т like m). The two fonts of a theme agree: both have these forms (blog,
  portfolio) or neither has (event, business, organisation). A page never mixes them.

## Pictures

The pictures are in `apps/studio/src/wizard/templates/art`: one painted scene and
two cut-outs (with a transparent background) per template, WebP.

- **How they were made:** with AI Horde, through
  `pnpm --filter @ssb/agent art apps/studio/src/wizard/templates/art/manifest.json`.
  The script makes several candidates for each picture, and the best one was chosen
  by eye. The styles and every prompt are in `docs/site-worlds.md`.
- **In the templates:** a template points to a picture with `{{art:<id>}}`
  (`event-scene`, `event-owl`…).
- **In a new site:** `createSite` copies each picture the page uses into the
  project's media (`uploadMedia`). The published site has them, and they are
  changed or removed like any other picture. A picture that fails to upload is left
  out: its sticker goes, and the scene shows a sky in the theme's colours.
- **Painted again for the site:** when the snail can paint (a text model and AI Horde
  are connected) and the site has a description, the last step of the wizard offers
  "Охлювът да нарисува картините само за вашия сайт" (checked). The site is made at once
  with the template's pictures; then the editor opens and the snail paints the scene, the
  character and the object again, one by one (`templatePictures.ts`):
  - the agent first writes each subject for the site (`adaptSubject`): the world, the
    composition and the calm part for words stay, the place and the goods become the
    site's, and nothing that would be painted as letters is asked for;
  - each picture is painted in AI Horde, checked, sketched and coloured over its place, and
    goes into every place it stands (the owl of the opening and the one by the questions);
  - a picture that fails leaves the template's.
- **A photo from the wizard** takes the place of the painting at the top, with its
  description. The painted character goes with the painting.
- **Accessibility:** the paintings and cut-outs are decoration (`alt=""`); the
  words on the plaque carry the meaning. A photo keeps its description.

## Motion

- The plaque and the character come in once as the page opens. The painting and
  its layers move apart a little while the page is scrolled (parallax).
- The cut-outs pop in when they are scrolled to. The band of words slides only
  while the page is scrolled.
- Every part after the scene rises softly into view (`motion: rise` on the section).
- The air of a scene or a section (sparkles, fireflies) drifts in for a few
  seconds, then moves only with the scrolling.
- Nothing moves for people who asked for less motion, on paper, or while the page is
  edited. Nothing loops: what plays by itself is still within five seconds.

## Rules the templates keep

- **Blocks and tokens:** colours, fonts and spacing use theme tokens. Text, cards,
  icons, pictures, sections and forms remain normal editor blocks. Changes go
  through schema operations when the new site is created.
- **The wizard's answers:** `buildBlocks` applies the name, the description, the
  optional photo and the section choices.
- **Optional sections** keep their ids and anchors. Leaving one out removes its menu
  entry and every call to action targeting it, and the chapters are counted again
  (no "01, 03"). A site without a contact form keeps no contact buttons.
- **Cards:** a card fills the height of its column, so it always stands alone in one.
  Under a peeking sticker it keeps to its words.
- **Numbers** (`stats`) sit in a row, because placed straight in a section they would
  lose its centring.
- **Copy:** written as a Bulgarian copywriter would, without the phrases of templates
  and machines ("индивидуален подход", "иновативни решения", exclamation marks).
  Sample names, numbers, hours and addresses are starter content to personalise.
  Event dates and addresses are left explicitly unconfirmed.

## Gallery and checks

The gallery draws the scene as a band in the main colour with its plaque, the band
of words as a line and the cut-outs as patches. Its shapes remain decorative, and the
template names and sections are given as readable text.

**Unit checks** (`apps/studio/src/wizard/buildSite.test.ts`) cover:

- schema validity, heading structure and accessibility errors;
- the themes' contrast and fonts, the pictures (each has a file and a line in the
  manifest), the handwritten words;
- the answers, the photo in the place of the painting, the chapters counted again;
- every combination of optional sections.

`createSite` is checked with a fake API: the pictures are uploaded, put in the page,
and one that fails is left out.

**Browser checks.** `e2e/site-templates.spec.ts` renders the actual website documents
with self-hosted fonts and the real pictures, and does the following:

- checks that every picture loaded;
- scans accessibility (without motion);
- checks 768 px, 390 px and 320 px reflow;
- follows the contact link and fills the email field;
- with motion on, checks that the plaque and the character arrive and every part ends
  fully visible after scrolling.

Screenshots go to the ignored `.local` folder.
