# The film on the start page

Right under the title of the start page (`apps/studio/src/landing/LandingFilm.tsx`) there is a
place for a short film: a hand draws a page and it becomes a site. Until the film exists, its
first frame (`src/landing/media/film-poster.webp`) is shown, still, with a slow light over it.

## How to make it

1. Generate the film with an AI video model (Veo, Sora, Kling, Runway, Higgsfield…) from the
   prompt below. Several tries are normal; keep the one where the hand and the lines look right.
2. Check it: no text or logos in the picture (a model writes nonsense letters), no flashing
   faster than three times a second (WCAG 2.3.1), the last second close to the first one, so the
   loop is smooth.
3. Save it twice, 1920×1080, without sound, at most about 6 MB each:
   - `apps/studio/public/landing/film.webm` (VP9 or AV1)
   - `apps/studio/public/landing/film.mp4` (H.264, `+faststart`)

   ```sh
   ffmpeg -i film-original.mp4 -an -vf scale=1920:-2 -c:v libvpx-vp9 -b:v 0 -crf 34 film.webm
   ffmpeg -i film-original.mp4 -an -vf scale=1920:-2 -c:v libx264 -crf 24 -preset slow -movflags +faststart film.mp4
   ```

4. If the first frame changed, save it as `src/landing/media/film-poster.webp` (1376 px wide).
5. If the film shows something other than the text under it says, change
   `landing.film.description` in `src/i18n/locales/bg.json` and `en.json`: it is what people who
   cannot see the film get instead.

The page plays the film without sound, on a loop, only for people who did not ask for less
motion; "Спри филма" and "Спри анимациите" stop it.

## Prompt (20 seconds, 16:9)

```text
A 20-second cinematic product film, 16:9, 24 fps, photorealistic, no text, no logos, no sound.

Setting: a quiet design studio at dusk, warm and dark. A black marble desk, soft out-of-focus
city lights behind a glass wall, warm practical lamps. Colour palette: deep warm black (#120c09),
coral red (#ff5a5a), orange (#ff8b5a), amber (#ffa95a) and gold (#ffd45a). Shallow depth of
field, anamorphic lens, gentle film grain, slow and calm camera movement.

0–5 s: Close-up of a hand holding a matte black stylus, drawing on a thin tablet lying on the
desk. With a few confident strokes it draws a simple web page as a sketch: a short thick line at
the top (a heading), a large rectangle with an X inside (a picture), two zigzag lines (text) and
a small wide rectangle (a button). Each stroke leaves a softly glowing coral-to-gold line.

5–10 s: The hand lifts away. The camera slowly rises and circles a little. The sketched lines
light up one after another, like being recognised, and tiny warm sparks drift up from them.

10–16 s: The sketch rises above the tablet and unfolds into a floating, glowing website made of
translucent glass panels: a menu bar, a picture of warm hills at sunset, lines of text and a gold
button, each panel landing exactly where its sketch symbol was. Smooth, weightless motion.

16–20 s: The camera settles on a calm, wide view of the finished floating site above the tablet,
softly glowing, with the city lights behind. Hold the final composition so that it can loop back
to the hand starting to draw.

Style: premium technology commercial, elegant and minimal, Apple-keynote lighting, realistic
reflections on the marble, no people's faces, no readable text or letters anywhere, no brand
names, no flashing lights, no fast cuts.
```

Negative prompt (for models that take one):

```text
text, letters, words, logos, watermarks, subtitles, faces, extra fingers, distorted hands,
flashing, strobe, fast cuts, cartoon, low resolution, blurry lines, cluttered background
```
