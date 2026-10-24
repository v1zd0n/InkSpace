"""Step 5: the marks in the sketch format of packages/sketch, ready for its pipeline (A11–A14)."""

from __future__ import annotations

import math
from typing import Any

from vision.marks import Mark
from vision.sheet import SKETCH_HEIGHT, SKETCH_WIDTH
from vision.trace import Point

#: 1 January 2026 in milliseconds since 1970: a fixed start keeps the output repeatable.
STARTED_AT = 1_767_225_600_000
#: Time per point and between the strokes of one mark: like quick drawing by hand.
POINT_MS = 6
STROKE_GAP_MS = 120
#: Time between two marks: well over the 500 ms within which the pipeline joins strokes.
MARK_GAP_MS = 2000


def reading_order(marks: list[Mark], row: float = 40.0) -> list[Mark]:
    """Top to bottom, and left to right within a row (tops less than `row` units apart)."""
    return sorted(marks, key=lambda mark: (round(mark.box[1] / row), mark.box[0]))


def densify(points: list[Point], step: float = 4.0) -> list[Point]:
    """Points at most `step` units apart along the line, like a pointer sampling a drawing."""
    if len(points) < 2:
        return list(points)
    result = [points[0]]
    for start, end in zip(points, points[1:]):
        pieces = max(1, math.ceil(math.dist(start, end) / step))
        result.extend(
            (
                start[0] + (end[0] - start[0]) * piece / pieces,
                start[1] + (end[1] - start[1]) * piece / pieces,
            )
            for piece in range(1, pieces + 1)
        )
    return result


def to_sketch(
    marks: list[Mark], started_at: int = STARTED_AT, step: float | None = 4.0
) -> dict[str, Any]:
    """A `Sketch` (packages/sketch/src/types.ts): pen strokes with times that keep each mark's
    strokes together and the marks apart, in reading order.

    Points are `step` units apart, like a pointer's; without a step only the corners of each line
    are kept (the pipeline puts points 4 units apart itself), for small test set files. Times
    follow the length of the line either way: `POINT_MS` for every 4 units.
    """
    strokes = []
    clock = started_at
    for mark_number, mark in enumerate(reading_order(marks), start=1):
        for stroke_number, line in enumerate(mark.strokes, start=1):
            points = densify(line, step) if step else list(line)
            travelled = [0.0]
            for before, point in zip(points, points[1:]):
                travelled.append(travelled[-1] + math.dist(before, point))
            strokes.append(
                {
                    "id": f"photo-{mark_number}-{stroke_number}",
                    "pointer": "pen",
                    "points": [
                        [round(x, 1), round(y, 1), clock + round(POINT_MS * distance / 4.0), 0.5]
                        for (x, y), distance in zip(points, travelled)
                    ],
                }
            )
            clock += round(POINT_MS * travelled[-1] / 4.0) + STROKE_GAP_MS
        clock += MARK_GAP_MS
    return {"width": SKETCH_WIDTH, "height": SKETCH_HEIGHT, "strokes": strokes, "shapes": []}
