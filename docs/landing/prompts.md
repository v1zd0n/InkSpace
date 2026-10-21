# Pictures and films for the start page

The start page is one child's drawing on paper, light all the way down. Everything on it is drawn in
SVG and CSS so it can draw itself; generated pictures add what code cannot: the real tooth of paper,
the grain of wax crayon and real crayons lying on the sheet. These are the prompts for them.

## How to generate

- Write the prompts in English; generators follow English best. Never ask for words or letters in a
  picture: generators garble them (Cyrillic most of all), and text belongs in the HTML.
- Start every prompt with the shared style below, so the pictures look like one set. Keep the seed
  (or a style reference) of the first picture you like and reuse it.
- "Isolated" pictures: on a pure white background if the tool cannot make a transparent one; the
  background is then removed before use. Shadows stay soft and close to the object.
- Save as `.webp` (or `.png` when transparent) in `apps/studio/src/landing/media/` under the name
  given. Largest side at most 2400 px; the page loads them only where they are used.
- Use a generator whose terms let you use the pictures in your own (GPL) project.

Shared style:

> Style: a real child's drawing, age 6 to 8, in wax crayons and soft graphite pencil on warm
> off-white drawing paper. Visible crayon grain and paper tooth, uneven pressure, strokes that go
> over the lines. Bright but soft colours: sunflower yellow #FFC93A, tangerine #FF8A3D, tomato red
> #E5483A, bubblegum pink #F48FB1, lavender #9A7AD6, grass green #59AB45, sky blue #4F9FE3. Soft
> natural daylight. No text, no letters, no numbers, no logos, no watermark.

## 1. Paper and edges

**1.1 `paper.webp` – the sheet itself** (1:1, 2048 × 2048, seamless)

> Top-down macro scan of warm off-white cold-press drawing paper, colour #FFFAF2, fine cotton fibres
> and a gentle paper tooth, perfectly even soft light, no shadows, no vignette, no folds, no marks.
> Seamless tileable texture.

Used as the background of the drawing at the top and of every section (instead of the generated
noise it has now).

**1.2 `notebook.webp` – a school notebook page** (1:1, 2048 × 2048, seamless)

> Top-down scan of a page from a school squared notebook: fine light-blue grid of 5 mm squares on
> warm white paper, soft paper fibres, very slightly uneven printing, even light, no shadows, no
> margin line, no writing. Seamless tileable texture.

Used for the sheet of "Опитайте сами" and the steps of "Как работи".

**1.3 `torn-edge.png` – a torn edge between sections** (8:1, 3200 × 400, transparent)

> A long horizontal strip of torn warm off-white drawing paper, photographed from above: the top edge
> torn by hand, ragged, with loose white paper fibres and a thin lighter rim where the paper split;
> the bottom edge straight. Isolated on transparent background, tiny soft shadow under the torn edge.

Each section starts with it, as if torn from the same pad.

## 2. Crayon you can feel

**2.1 `crayon-texture.webp` – the grain of a wax crayon** (1:1, 1024 × 1024, black and white)

> A square patch coloured in fast with one black wax crayon on white paper, top-down scan: dense
> diagonal strokes, small white gaps where the paper tooth shows through, slightly darker where
> strokes overlap, edges of the patch rough. High contrast black and white only, no grey background.

Laid over the coloured parts of the drawings (as a CSS mask), so the sun, the roof and the tree
look coloured with real crayons instead of flat stripes.

**2.2 `pencil-texture.webp` – graphite shading** (1:1, 1024 × 1024, black and white)

> A square patch of soft graphite pencil shading on white drawing paper, top-down scan: even hatching
> in one direction, the grain of the paper visible through it, a metallic sheen kept neutral grey.
> High contrast, no background tone.

For the shadows under the buttons and the frame of the sheet.

## 3. Real things on the paper

Put in the corners of the drawing at the top on wide screens, half off the sheet, as if lying on the
desk where the drawing is made. Hidden on phones.

**3.1 `crayons.png` – a handful of crayons** (3:2, transparent)

> Top-down flat-lay photograph of five used wax crayons in yellow, red, blue, green and purple, paper
> wrappers half torn, tips worn round, a few crayon shavings, lying loosely in a diagonal fan.
> Product photography, soft window light from the top left, gentle realistic contact shadows, ultra
> sharp, isolated on transparent background.

**3.2 `pencil.png` – a pencil and an eraser** (3:2, transparent)

> Top-down photograph of a yellow graphite pencil with a pink eraser on the end, freshly sharpened,
> curled wooden shavings and graphite dust next to its tip, a small pink rubber eraser beside it
> with a worn corner. Soft window light from the top left, gentle contact shadows, ultra sharp,
> isolated on transparent background.

**3.3 `paper-clip.png` and `tape.png` – holding the sheet** (1:1, transparent)

> A single silver paper clip seen from above, slightly bent, soft shadow, isolated on transparent
> background.

> A torn piece of matte washi tape, pale yellow with tiny white dots, slightly translucent, ragged
> torn ends, seen from above, soft shadow, isolated on transparent background.

## 4. Stickers for the sections

One picture per sticker, all with the same prompt and seed, changing only `{thing}`. Used next to the
section headings and in the tiles, peeling slightly when the mouse is over them.

`sticker-{thing}.png` (1:1, 1024 × 1024, transparent), things: `sun`, `rainbow`, `heart`, `star`,
`rocket`, `paper-plane`, `pencil`, `light-bulb`, `speech-bubble`, `microphone`, `camera`, `smiley`.

> A die-cut paper sticker of a child's wax crayon drawing of a {thing}, thick white sticker border
> following its outline, the paper of the sticker slightly glossy, one corner lifting a little,
> soft realistic drop shadow. Isolated on transparent background, centred, nothing else.

## 5. Films

Both silent, short, looping without a visible jump, 1080p or better, `.mp4` (H.264) plus a still of
the first frame. They never carry text; the page says in words what they show.

**5.1 `drawing-comes-alive.mp4` – between the top and "Как работи"** (16:9, 8–10 s)

> Top-down macro shot on warm cream drawing paper. A child's hand with a yellow wax crayon finishes
> a simple drawing of a web page: a box at the top, a box with an X inside it, three wavy lines, a
> round button. The crayon lifts away. The drawn lines then gently peel up from the paper and fold
> into a small paper-craft web page standing on the sheet: a coloured header strip, a picture
> card, text lines, a round button, all made of cut paper with crayon texture. Stop-motion paper
> craft feel, soft daylight from the left, shallow depth of field, slow cinematic push-in. Bright
> soft colours: sunflower yellow, tangerine, tomato red, sky blue, grass green. No text, no logos, no
> faces, the hand only up to the wrist.

**5.2 `paper-world.mp4` – behind the call at the end** (16:9, 6–8 s, calm)

> Slow sideways camera glide over a desk covered with children's crayon drawings on warm off-white
> paper: suns, houses, trees, rainbows, kites. Paper cut-outs of these drawings stand up from the
> sheets like a tiny pop-up book world and sway gently as if in a light breeze. Soft golden morning
> light, very shallow depth of field, dreamy and warm, light colours only, nothing dark. Seamless
> loop. No text, no logos, no people.

## What happens to them

When the files are in `apps/studio/src/landing/media/`, they are built into the next parts of the
start page: paper and edges first (the whole page), then crayon textures over the drawings, the
real things around the sheet, the stickers in the sections and the films. Every picture is
decoration (empty `alt`); every film is muted, can be stopped and has a text saying what it shows.
Nothing moves for people who asked for less motion.
