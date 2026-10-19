# Sketch recognizer accuracy

Run of 2026-10-19 on commit `c389b0c`. Test set: 200 shape drawings and 17 page drawings, all by the synthetic hand (`packages/sketch/src/evaluate/synthetic.ts`).

> Only synthetic drawings so far. Collect drawings from people with the studio's /lab/collect page, label them at /lab/label and add the files to `packages/sketch/test-set/` (docs/accuracy/README.md).

## Summary

| Measure | Value |
| --- | ---: |
| Shapes recognized (accuracy) | 90.5 % (181 of 200) |
| Blocks recognized right (block accuracy) | 97.3 % |
| Produced tree vs expected (tree similarity) | 95.5 % |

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

## Over time

![Sketch recognizer accuracy over time](accuracy.svg)

| Date | Drawings | By people | Shapes | Blocks | Tree |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2026-10-19 | 217 | 0 | 90.5 % | 97.3 % | 95.5 % |
