# The start page as an atelier – plan and picture prompts

The start page, after the way tamudatathon.com is built (apps/studio/SPEC.md says what each part
does): not a page with
pictures, but one world you scroll through. There it is a casino (curtains, a felt table, chips,
receipts, a dealer bear); here it is **a designer's desk**, on which one sketch travels from the
paper to a published site. Every section is an object on that desk, a mascot goes along, one red
thread runs through the whole page, and patterned tape joins the sections.

What we take from the reference is the idea – a themed world, sections as objects, a mascot, an
opening that pulls the curtain, bands between sections, small games – never its pictures or text.

## The world

- **Desk** – light birch wood, seen from above: the background of the whole page, one seamless
  tile, so every section lies on the same desk.
- **Cutting mat** – deep green with gold grid lines and centimetre numbers (our "felt table"):
  where the sketch is taken apart. Drawn in CSS (crisp at every size).
- **Paper** – cream sheets, a sketchbook, index cards, sticky notes, polaroids: everything that
  carries text is paper, so text always stands on a calm, high-contrast surface (never on wood).
- **The red thread** – one hand-drawn coral line that leaves the mascot's pencil in the hero and
  runs down the page through every section, drawn as you scroll, ending as the underline under
  the last button. It is what ties the sections together.
- **Tape bands** – between sections, a strip of washi tape or a ruler across the whole width (the
  reference's diamond bands).
- **Skitsko (Скицко)** – the mascot: a cheerful yellow pencil with a coral eraser as a beret. It
  peeks over the title, draws, points at the steps, waves at the questions and stamps the end.

### Palette

| Name              | Colour    | Where                                          |
| ----------------- | --------- | ---------------------------------------------- |
| Coral             | `#FF5A5A` | the way in, the red thread, the mascot's beret |
| Tangerine         | `#FF8B5A` | accents, tape                                  |
| Warm orange       | `#FFA95A` | hover, highlights                              |
| Gold              | `#FFD45A` | the mascot, grid lines of the mat, stars       |
| Paper             | `#FFF8EC` | every surface with text                        |
| Birch             | `#E9CFA6` | the desk                                       |
| Cutting-mat green | `#1E5A46` | the mat of chapter 2                           |
| Graphite          | `#2A2522` | text and pencil lines                          |
| Pencil blue       | `#3B6FD8` | what the studio recognizes (labels on tracing) |

### Type (all SIL OFL 1.1, all with Cyrillic)

- **Unbounded** – titles on paper signs: round, bold, friendly (the reference's Righteous).
- **Caveat** – handwritten notes, the mascot's speech, labels on the sketch.
- **Oswald** – short labels and numbers (the reference's Barlow Condensed).
- **Manrope** – the text, as now.

## Chapters

### 0–1. Hero – the tools letter the name

The tools on the desk letter **InkSpace** and go back to their places, in under five seconds. The
name is set like the title of the sign: the type of the logo at its boldest, in the dark coral of
"Ние ще го построим." The lamp turns to it and lights it; the coral pencil rules two guide lines;
the blue pencil sketches the axes of the letters, its tip on the line it leaves, and is sharpened;
the fine brush goes along the same axes and the letters show where it passes; the flat brush lays
a gold stroke under the name; the tangerine pencil draws three stars round it; the eraser rubs the
guides out. The paths and the timing are in `landing/toolScript.ts`; the lines and the tools move
on the same clock (SVG animations), so a tip is always at the end of its line. With less motion
the finished name lies there with the tools beside it. The name stands level with the title of
the sign.

- Around it the desk: the lamp, the ruler (the paper plane lies on it), the pencils, the two
  brushes, the eraser, the sharpener, and a cup of coffee high in the top right corner that tips over once
  the name is lettered; the rag beside it wipes the puddle where it passes.
- A paper sign taped beside it: **„Нарисувайте сайта. Ние ще го построим.“** (HTML text,
  Unbounded), with the way in.

Pictures: `lamp`, `ruler`, the pencils, `eraser`, `sharpener`, `mug`, `washi`. The bucket and the
paint are drawn (SVG).

### 2. How it works – on the cutting mat

The same sketch, in three stations along the mat, the red thread joining them:

1. **Рисуваш** – the sheet with the sketch.
2. **Разпознаваме** – tracing paper slides over it and blue labels appear: „Снимка 96 %“,
   „Текст“, „Бутон“.
3. **Подреждаме** – the blocks snap to the 12 columns of the mat, and a tablet slides in with the
   finished page on its screen.

On wide screens it is a pinned scroll story (the mat stays, the stations change as you scroll);
on phones the three stations stand one under another. Skitsko points at the current station.
Below, **the language of the sketch**: six index cards pinned to the mat (box with an X → Снимка …).

Pictures: `tablet`, `mascot-point`; the mat, paper, tracing and sketches are CSS and SVG.

### 3. Try it – your turn

A fresh sketchbook page to draw on (the current playground, working as it does now); its tool
buttons are **pencils** lying beside it – coral for a heading, blue for a picture, and so on – that
lift when pointed at, like the chips "to deal in" of the reference. „Твой ред е!“ in Caveat beside
it. The little site it makes appears on the tablet from chapter 2.

Pictures: `pencils` (the props sheet), `mascot-draw`.

### 4. The tools – the pencil case

Everything the studio does as objects in an open pencil case: a microphone (voice), a stylus
(drawing), headphones (hearing the page), a phone photographing paper (photo of a sketch), a
notebook (blog), a small friendly robot (AI that suggests), a paper plane (publishing). Each has
a paper tag tied to it with its title and one sentence; tags swing a little on hover.

Pictures: `tools` (7 objects).

### 5. For everyone – the cork board

A cork board leaning on the desk: the six accessibility promises as sticky notes (CSS, handwritten
titles, pinned), and **who it is for** as five round photo stickers – a teacher, a craftsman, a
community-centre volunteer, an event organiser, a student – pinned with the red thread running
from pin to pin. The link to the accessibility statement is an index card.

Pictures: `cork`, `people` (5 stickers), `pins` (in the props sheet).

### 6. The gallery – drying on the line

The five templates as **polaroids hanging on a twine with clothespins**, like photos drying in a
darkroom – each polaroid is the real template drawn from its blocks (as now), with its name written
under it in Caveat. They sway a little; one press (or Enter) opens it larger with its parts.

Pictures: `clothespin` (props sheet); twine and polaroids are SVG and CSS.

### 7. Questions – at the card catalogue

Skitsko behind the desk with a speech bubble „Имаш въпрос?“, beside a wooden card catalogue;
each question is an index card that opens when pressed (a real disclosure button). Questions to
answer (texts to agree on): do I need to know HTML; can I use only the keyboard / a screen reader;
can I photograph a drawing on paper; what is AI used for and can I say no; where is my site
published; is it open source.

Pictures: `mascot-wave`, `card-catalog`.

### 8. The end – the stamp

The largest words on the page, **„Готов ли си за първия си сайт?“**, and Skitsko holding a big
rubber stamp: pressing the coral button stamps „ГОТОВО“ beside it (short, once). The red thread
ends as the line under the button. The footer lies on kraft paper below a ruler band.

Pictures: `mascot-stamp`, `stamp`.

### Always on screen

- Left top: the name on a paper label held by tape; the badge „WCAG 2.2 AA“ is a round stamp on
  the corner of the sign (CSS).
- Right top: the menu, a pad of yellow sticky notes with „Меню“ written on it (at the bottom right
  on phones), opening a notebook sheet with the chapters, the pages, the settings and the language
  (a real dialog: focus inside, Escape closes, focus returns). The same pad is on every page of the
  studio outside the editor.
- Nothing sways or floats for more than 5 seconds by itself (WCAG 2.2.2): the notes, the polaroids, the thread and the plane in the air sway once and rest, so the page needs no „Спри анимациите“ button. Less motion (system or „Достъпност“) stops everything.

## Pictures to generate

One style for all of them, or the world falls apart. Make a **style test** first (prompt S0), and
reuse its seed or the picture as a style reference for every other prompt. Make the **mascot sheet**
(M0) before any pose, and give it as a reference for every pose.

Objects are cut out: ask for a solid magenta background (#FF00FF) – none of our colours is magenta,
so it is removed cleanly – or a transparent PNG where the generator can. Several objects may come
on one sheet with space between them; they are cut apart here.

| #   | File                    | What                                 | Size        | Background | Priority |
| --- | ----------------------- | ------------------------------------ | ----------- | ---------- | -------- |
| S0  | –                       | style test                           | 1536 × 1024 | any        | first    |
| G1  | `desk.webp`             | birch desk, seamless tile            | 1024 × 1024 | seamless   | must     |
| M0  | `mascot-sheet.png`      | Skitsko, front/side/back + 4 faces   | 2048 × 1152 | magenta    | must     |
| M1  | `mascot-peek.png`       | peeking over an edge, hands on it    | 1024 × 1024 | magenta    | must     |
| M2  | `mascot-draw.png`       | drawing with a big pencil            | 1024 × 1024 | magenta    | nice     |
| M3  | `mascot-point.png`      | pointing to the right                | 1024 × 1024 | magenta    | must     |
| M4  | `mascot-wave.png`       | waving, behind a desk edge           | 1024 × 1024 | magenta    | must     |
| M5  | `mascot-stamp.png`      | holding a big rubber stamp           | 1024 × 1024 | magenta    | nice     |
| H1  | `sketchbook-cover.png`  | closed sketchbook, top-down          | 2048 × 1365 | magenta    | dropped  |
| H2  | `sketchbook-spread.png` | open sketchbook, two blank pages     | 2400 × 1500 | magenta    | dropped  |
| P1  | `props.png`             | desk objects sheet (see prompt)      | 2048 × 2048 | magenta    | must     |
| P2  | `tablet.png`            | tablet with a blank screen, top-down | 1536 × 1152 | magenta    | must     |
| T1  | `tools.png`             | 7 tool objects sheet                 | 2048 × 2048 | magenta    | must     |
| K1  | `cork.webp`             | cork board, seamless tile            | 1024 × 1024 | seamless   | must     |
| K2  | `people.png`            | 5 round portrait stickers sheet      | 2048 × 1365 | magenta    | must     |
| F1  | `card-catalog.png`      | open card-catalogue drawer, top-down | 1536 × 1152 | magenta    | nice     |
| W1  | `washi.png`             | 4 washi tape strips sheet            | 2048 × 1024 | magenta    | nice     |

Must: 13 pictures. Nice: 4 more. The current blueprint, grid and studio pictures are not used in
this world (another style).

### Shared style (start every prompt with it)

> Flat 2D vector illustration with a fine soft grain texture and gentle shading, clean rounded
> shapes, warm, friendly and premium, like a modern children's book crossed with a design studio.
> Seen from directly above (top-down flat lay) unless said otherwise. Palette only: coral #FF5A5A,
> tangerine #FF8B5A, warm orange #FFA95A, golden yellow #FFD45A, cream paper #FFF8EC, birch wood
> #E9CFA6, deep green #1E5A46, graphite #2A2522, pencil blue #3B6FD8. Soft, short shadows. No text,
> no letters, no numbers, no logos, no watermark.

### Prompts

**S0 – style test**

> {Shared style} A designer's desk seen from above: an open sketchbook with a pencil sketch of a
> simple web page, three coloured pencils, an eraser, a pencil sharpener with curled shavings, a
> ruler and a coffee mug, on light birch wood.

**G1 – desk tile**

> {Shared style} Seamless tileable texture of a light birch plywood desk top seen from directly
> above: fine straight wood grain, very subtle, even soft light, no objects, no shadows, no
> vignette. The pattern must repeat without visible seams.

**M0 – Skitsko, character sheet**

> {Shared style} Character sheet of one mascot named Skitsko: a cheerful, chubby yellow pencil
> (#FFD45A hexagonal body, a little shorter than usual) with a coral eraser cap worn like a beret,
> a sharpened wooden tip with a graphite point as the feet, big round dark eyes with a white
> highlight, a small smile, rosy cheeks, thin graphite arms with round white gloved hands. Shown
> front, three-quarter, side and back in a row, and four face expressions below: happy, surprised,
> thinking, winking. Same proportions in every view. Seen from the front (not top-down). Isolated
> on a solid flat magenta #FF00FF background.

**M1 – peeking** (reference: M0)

> {Shared style} Skitsko, the yellow pencil mascot from the reference, seen from the front, peeking
> over the top edge of something: only the head and the gloved hands holding the edge are visible,
> eyes looking down at the viewer, happy. The edge is a straight horizontal line at the bottom of
> the frame. Isolated on a solid flat magenta #FF00FF background.

**M2 – drawing** (reference: M0)

> {Shared style} Skitsko, the yellow pencil mascot from the reference, full body, seen from the
> front, holding a big coral pencil with both hands and drawing a line, concentrated, tongue out a
> little. Isolated on a solid flat magenta #FF00FF background.

**M3 – pointing** (reference: M0)

> {Shared style} Skitsko, the yellow pencil mascot from the reference, full body, seen from the
> front, pointing to the right with one hand, the other hand on the hip, proud smile. Isolated on a
> solid flat magenta #FF00FF background.

**M4 – waving behind a desk** (reference: M0)

> {Shared style} Skitsko, the yellow pencil mascot from the reference, seen from the front from the
> waist up behind a straight horizontal desk edge at the bottom of the frame, waving with one hand,
> friendly, eyebrows raised as if asking a question. Isolated on a solid flat magenta #FF00FF
> background.

**M5 – stamp** (reference: M0)

> {Shared style} Skitsko, the yellow pencil mascot from the reference, full body, seen from the
> front, holding a big wooden rubber stamp with a coral handle above its head with both hands,
> excited, about to stamp. Isolated on a solid flat magenta #FF00FF background.

**H1 – closed sketchbook**

> {Shared style} A closed A4 landscape sketchbook seen from directly above: kraft-brown hard cover,
> rounded corners, a coral elastic band across it vertically near the right edge, a blank empty
> area in the middle of the cover, black binding on the left. Isolated on a solid flat magenta
> #FF00FF background, short soft shadow under it.

**H2 – open sketchbook**

> {Shared style} An open landscape sketchbook seen from directly above, lying flat: two blank cream
> pages (#FFF8EC) with a very faint paper grain, a wire spiral binding down the middle, kraft-brown
> cover edges showing around the pages, a coral ribbon bookmark hanging out at the bottom. The pages
> are completely empty. Isolated on a solid flat magenta #FF00FF background, short soft shadow.

**P1 – desk objects sheet**

> {Shared style} A sheet of separate desk objects seen from directly above, evenly spaced on a grid
> with generous empty space between them, none touching: five pencils lying horizontally (coral,
> tangerine, golden yellow, pencil blue, graphite), a pink eraser, a metal pencil sharpener with a
> few curled wood shavings, a long wooden ruler, three push pins (coral, gold, blue), a wooden
> clothespin lying vertically, a coffee mug with a latte heart, a desk lamp head with its arm
> (architect lamp) seen from above, a wooden rubber stamp lying on its side. Isolated on a solid
> flat magenta #FF00FF background, short soft shadows under each object.

**P2 – tablet**

> {Shared style} A modern tablet seen from directly above, lying flat, landscape, thin graphite
> bezel, rounded corners, the screen completely blank and flat white. Isolated on a solid flat
> magenta #FF00FF background, short soft shadow.

**T1 – tools sheet**

> {Shared style} A sheet of seven separate objects seen from directly above, evenly spaced with
> generous empty space between them, none touching, each about the same size: a retro microphone,
> a stylus pen, over-ear headphones, a smartphone, a spiral notebook with a pen, a small friendly
> round robot with a coral antenna, a paper plane. Isolated on a solid flat magenta #FF00FF
> background, short soft shadows.

**K1 – cork tile**

> {Shared style} Seamless tileable texture of a cork board seen from directly above: warm
> light-brown cork granules, even soft light, no pins, no objects, no vignette. The pattern must
> repeat without visible seams.

**K2 – people stickers**

> {Shared style} Five round die-cut portrait stickers with a white border, seen from the front,
> evenly spaced in a row with space between them, each a friendly head-and-shoulders portrait in a
> coloured circle: a teacher with glasses, a baker with an apron, an elderly community-centre
> volunteer with a scarf, an event organiser with a headset, a teenage student with headphones
> around the neck. Varied ages and looks, same drawing style. Isolated on a solid flat magenta
> #FF00FF background.

**F1 – card catalogue**

> {Shared style} An open wooden card-catalogue drawer seen from directly above, full of cream index
> cards standing on edge with a few coloured tab cards (coral, gold, blue), a small brass handle at
> the front. Isolated on a solid flat magenta #FF00FF background, short soft shadow.

**W1 – washi tapes**

> {Shared style} Four separate strips of washi tape seen from directly above, lying horizontally
> with space between them, with torn ends and slight translucency: coral with thin cream stripes,
> golden yellow with small white dots, deep green with a fine gold grid, plain kraft brown.
> Isolated on a solid flat magenta #FF00FF background.

### Round 2 – pictures the code already waits for

Each one is drawn in code until its file is there (`picture()` in `art.ts`): save it on magenta in
`assets/sources/landing/`, and it is cut out like the others and replaces the drawing by itself.

| #   | File              | What                                   | Size        | Background |
| --- | ----------------- | -------------------------------------- | ----------- | ---------- |
| R1  | `menu-pad.webp`   | a pad of yellow sticky notes, the menu | 1024 × 1024 | magenta    |
| R2  | `rag.webp`        | a folded gingham kitchen rag           | 1024 × 1024 | magenta    |
| R3  | `paper-ball.webp` | a crumpled ball of cream paper         | 1024 × 1024 | magenta    |

**R1 – menu pad**

> {Shared style} A square pad of golden yellow #FFD45A sticky notes seen from directly above, a
> few sheets visible as thin layered edges along the bottom and right side, the bottom right corner
> of the top sheet curling up slightly, a few faint graphite ruled lines on the lower half of the
> top sheet and the upper half left empty for a word. Isolated on a solid flat magenta #FF00FF
> background, short soft shadow.

**R2 – rag**

> {Shared style} A soft cotton kitchen rag with a blue and cream gingham check (pencil blue
> #3B6FD8 on cream #FFF8EC), loosely folded in two with soft wrinkles and a frayed hem, seen from
> directly above, wider than tall. Isolated on a solid flat magenta #FF00FF background, short soft
> shadow.

**R3 – paper ball**

> {Shared style} A sheet of cream paper #FFF8EC crumpled into a round ball the size of a fist,
> many sharp folds and facets with light and shadow, a few faint graphite pencil lines visible on
> it, seen from directly above. Isolated on a solid flat magenta #FF00FF background, short soft
> shadow.

### Round 3 – the tools of the editor

The paint mode and the editor's modes show line icons until these pictures are made; each file
that appears in `apps/studio/src/paint/media/` replaces its icon by itself (`toolArt.ts`). Make
them as three sheets on magenta; they are cut apart like the others (keep the order, left to
right, top to bottom, so each object gets its name).

Shared style for these (instead of the long one above, so the small objects stay readable):

> Flat 2D illustration of a single small object, seen at a slight three-quarter angle from above,
> chunky clean shapes with a thin graphite #2A2522 outline, soft grain, one short soft shadow,
> warm palette only: coral #FF5A5A, tangerine #FF8B5A, golden yellow #FFD45A, cream #FFF8EC,
> birch wood #E9CFA6, deep green #1E5A46, pencil blue #3B6FD8. Each object fills its cell, readable
> at 32 pixels. No text, no letters, no numbers. Solid flat magenta #FF00FF background.

**T1 – tools sheet** (4 × 3 grid, 2048 × 1536): `tool-brush` a round paintbrush with a coral
tip; `tool-line` a ruler with a straight pencil line; `tool-shape` a circle, a triangle and a
square stacked; `tool-burst` a small star burst of paint drops; `tool-fill` a tipping paint
bucket with a coral drip; `tool-text` a fat letter-less type block (a wooden printing block with
a raised blank face); `tool-select` a dashed selection rectangle with a corner handle;
`tool-eyedropper` a glass pipette with a coral drop; `tool-eraser` a pink-and-blue rubber eraser;
`tool-particles` a swirl of small glowing dots; `tool-hand` an open hand with a pointing index
finger; `tool-voice` a retro microphone with sound waves.

**T2 – brushes sheet** (4 × 2 grid, 2048 × 1024, the last cell empty): `brush-brush` a soft
round brush; `brush-pen` a ballpoint pen; `brush-pencil` a sharpened graphite pencil;
`brush-marker` a thick felt marker; `brush-calligraphy` a fountain pen nib; `brush-spray` a
spray can; `brush-neon` a glowing neon tube bent in a curve.

**T3 – modes sheet** (3 × 1, 1536 × 512): `mode-blocks` three stacked building blocks;
`mode-sketch` an open sketchbook with a pencil; `mode-paint` a painter's palette with a brush.

## What is built in code, not pictures

Text (always HTML, never in a picture), the cutting mat and its grid, paper sheets, tracing paper,
sticky notes, index cards, polaroid frames, the twine, the ruler bands, the red thread, the
sketches that draw themselves, the little sites, the ribbon badge, the menu button and the stamp's
imprint. Pictures are cut out, turned into WebP in two sizes and loaded only when near the screen;
the whole page stays under about 2.5 MB of pictures.

## What was built

- The pictures came from the prompts above; the mascot (M0–M5) is not made yet, so the paper plane
  goes along instead, flying over the page as it scrolls. The prompts stay for when it is.
- Extra pictures: a framed Mona Lisa (in the gallery), a paint brush, a fine brush and a big
  pencil (the one that draws the sketch), and crumpled squared paper (the sheets).
- They are in `apps/studio/src/landing/media/atelier/`: every object cut out of its magenta sheet
  (the magenta and its shadows made transparent, the tint taken off the edges, objects that stand
  apart saved as files of their own), given the same soft shadow and saved as WebP; the desk and
  the cork made seamless (near their edges they show themselves shifted by half). 40 objects and
  3 textures, under 800 KB.
- Round 2 (2026-10-23): the menu became a pad of sticky notes, the coffee got a rag and the paper
  plane crumples into a ball of paper; all three are drawn in code until R1–R3 are made. The other
  pages of the studio use the desk, the washi tape, the pins and the plane (for "not found").
- A new or replaced picture keeps its file name; anything placed by its coordinates (the pages of
  the sketchbook, the screen of the tablet) is measured again (`landing.css` says where).
