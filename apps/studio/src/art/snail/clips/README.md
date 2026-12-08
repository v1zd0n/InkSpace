# Snail video clips

The clips come from the videos made with [PROMPTS.md](PROMPTS.md) and the start images in `assets/sources/snail/video-start`. Each video had its purple background and its shadow keyed out, the colour spill cleaned from the edges, and was cropped to one square shared by all clips (so the snail does not jump between them), scaled to 320 px and encoded as VP9 WebM with alpha, without audio. Next to each clip is its first frame as a still (`<name>.webp`).

The clips are `idle`, `listen`, `think`, `talk`, `paint`, `crawl`, `wave`, `happy` and `sleep` (`snailMoves.ts` lists them with their lengths). Loops were cut where the last frame meets the first, with a few frames faded across. One-shot clips were cut to the gesture (`wave` 1-6 s, `happy` 0-2.25 s of the video).

Gestures without a clip are still pictures in `../stills`, cut from the reference sheets at the same size. With less motion, a missing clip, or a browser without WebM transparency (Safari), the still frame is shown.
