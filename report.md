# Sketch recognizer accuracy

Run of 2026-11-04 on commit `5bf75e7`. Test set: 200 shape drawings and 17 page drawings (and 20 photos of pages drawn on paper), all by the synthetic hand (`packages/sketch/src/evaluate/synthetic.ts`).

> Only synthetic drawings so far. Collect drawings from people with the studio's /lab/collect page, label them at /lab/label and add the files to `packages/sketch/test-set/` (docs/accuracy/README.md).

## Summary

| Measure | Value |
| --- | ---: |
| Shapes recognized (accuracy) | 90.5 % (181 of 200) |
| Blocks recognized right (block accuracy) | 97.3 % |
| Produced tree vs expected (tree similarity) | 95.5 % |
| Photos of paper sketches: blocks right | 96.7 % (20 photos) |
| With AI (the stand-in rules): blocks right | 97.7 % |

## Shapes: precision and recall

Precision: of the drawings recognized as a shape, how many were that shape. Recall: of the drawings of a shape, how many were recognized as it.

| Shape | Drawings | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: |
| rectangle | 25 | 79.2 % | 76.0 % | 77.6 % |
| circle | 25 | 77.4 % | 96.0 % | 85.7 % |
| line | 25 | 82.8 % | 96.0 % | 88.9 % |
| triangle | 25 | 95.7 % | 88.0 % | 91.7 % |
| x | 25 | 100.0 % | 96.0 % | 98.0 % |
| zigzag | 25 | 96.2 % | 100.0 % | 98.0 % |
| check | 25 | 100.0 % | 80.0 % | 88.9 % |
| hamburger | 25 | 100.0 % | 92.0 % | 95.8 % |

## Confusion table

Rows: the shape that was drawn; columns: what the recognizer saw. The diagonal (bold) is right.

| Drawn \ Recognized | rectangle | circle | line | triangle | x | zigzag | check | hamburger |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| rectangle | **19** | 6 | · | · | · | · | · | · |
| circle | 1 | **24** | · | · | · | · | · | · |
| line | · | · | **24** | · | · | 1 | · | · |
| triangle | 2 | 1 | · | **22** | · | · | · | · |
| x | · | · | · | 1 | **24** | · | · | · |
| zigzag | · | · | · | · | · | **25** | · | · |
| check | · | · | 5 | · | · | · | **20** | · |
| hamburger | 2 | · | · | · | · | · | · | **23** |

## Pages

Block accuracy: expected blocks found with the right type in the right reading order. Tree similarity: 1 − tree edit distance (Zhang–Shasha) / size of the larger tree.

| Page | Expected blocks | Produced | Right | Block accuracy | Tree similarity |
| --- | ---: | ---: | ---: | ---: | ---: |
| synthetic-page-palette | 5 | 5 | 5 | 100.0 % | 100.0 % |
| synthetic-page-blog-n2-1 | 20 | 20 | 20 | 100.0 % | 100.0 % |
| synthetic-page-two-columns-n2-1 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| synthetic-page-blog-n2-2 | 20 | 20 | 20 | 100.0 % | 100.0 % |
| synthetic-page-two-columns-n2-2 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| synthetic-page-blog-n4-1 | 20 | 20 | 20 | 100.0 % | 100.0 % |
| synthetic-page-two-columns-n4-1 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| synthetic-page-blog-n4-2 | 20 | 20 | 20 | 100.0 % | 100.0 % |
| synthetic-page-two-columns-n4-2 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| synthetic-page-blog-n6-1 | 20 | 20 | 19 | 95.0 % | 95.0 % |
| synthetic-page-two-columns-n6-1 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| synthetic-page-blog-n6-2 | 20 | 20 | 19 | 95.0 % | 95.0 % |
| synthetic-page-two-columns-n6-2 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| synthetic-page-blog-n8-1 | 20 | 26 | 18 | 90.0 % | 65.4 % |
| synthetic-page-two-columns-n8-1 | 7 | 7 | 6 | 85.7 % | 85.7 % |
| synthetic-page-blog-n8-2 | 20 | 23 | 19 | 95.0 % | 82.6 % |
| synthetic-page-two-columns-n8-2 | 7 | 7 | 7 | 100.0 % | 100.0 % |

## With AI

Every page drawn on the screen, as the pipeline drafted it, improved by the stand-in rules (A23): a model gets a picture of the sheet, the draft and the block catalogue; the stand-in rules work on the draft alone, until B's model answers. Each answer is checked against the page format and the block rules; 0 of 17 were refused, and their drafts kept.

| Pages drawn on the screen | Blocks right | Tree similarity |
| --- | ---: | ---: |
| Without AI | 97.3 % | 95.5 % |
| With the stand-in rules | 97.7 % | 96.4 % |

## Photos of paper sketches

20 pages drawn on paper, photographed and read by the vision service (`services/vision`), then made into pages by the same pipeline as drawings on the screen. The synthetic photos are drawn and photographed by the program (`services/vision/scripts/photo_test_set.py`): pen lines on paper, at an angle on a table, in uneven light, with noise and JPEG.

| Drawings | Pages | Blocks right | Tree similarity |
| --- | ---: | ---: | ---: |
| Photographed on paper | 20 | 96.7 % | 93.6 % |
| The same drawings on the screen | 16 | 97.2 % | 95.2 % |
| Photographed by people | 0 | – | – |

| Page | Expected blocks | Produced | Right | Block accuracy | Tree similarity |
| --- | ---: | ---: | ---: | ---: | ---: |
| photo-synthetic-page-blog-n2-1 | 20 | 20 | 20 | 100.0 % | 100.0 % |
| photo-synthetic-page-two-columns-n2-1 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| photo-synthetic-page-blog-n2-2 | 20 | 21 | 20 | 100.0 % | 95.2 % |
| photo-synthetic-page-two-columns-n2-2 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| photo-synthetic-page-blog-n4-1 | 20 | 22 | 20 | 100.0 % | 90.9 % |
| photo-synthetic-page-two-columns-n4-1 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| photo-synthetic-page-blog-n4-2 | 20 | 21 | 20 | 100.0 % | 95.2 % |
| photo-synthetic-page-two-columns-n4-2 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| photo-synthetic-page-blog-n6-1 | 20 | 22 | 19 | 95.0 % | 81.8 % |
| photo-synthetic-page-two-columns-n6-1 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| photo-synthetic-page-blog-n6-2 | 20 | 21 | 18 | 90.0 % | 81.0 % |
| photo-synthetic-page-two-columns-n6-2 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| photo-synthetic-page-blog-n8-1 | 20 | 25 | 16 | 80.0 % | 60.0 % |
| photo-synthetic-page-two-columns-n8-1 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| photo-synthetic-page-blog-n8-2 | 20 | 22 | 18 | 90.0 % | 81.8 % |
| photo-synthetic-page-two-columns-n8-2 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| photo-synthetic-page-blog-n2-1-2 | 20 | 22 | 20 | 100.0 % | 90.9 % |
| photo-synthetic-page-two-columns-n2-1-2 | 7 | 7 | 7 | 100.0 % | 100.0 % |
| photo-synthetic-page-blog-n2-2-2 | 20 | 21 | 20 | 100.0 % | 95.2 % |
| photo-synthetic-page-two-columns-n2-2-2 | 7 | 7 | 7 | 100.0 % | 100.0 % |

## Over time

![Sketch recognizer accuracy over time](accuracy.svg)

| Date | Drawings | By people | Shapes | Blocks | Tree |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2026-11-04 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
| 2026-11-03 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
| 2026-11-02 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
| 2026-11-01 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
| 2026-10-29 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
| 2026-10-28 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
| 2026-10-27 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
| 2026-10-26 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
| 2026-10-25 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
| 2026-10-24 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
