"""Thinning: lines of any width become lines one pixel wide, along their middle."""

from __future__ import annotations

import numpy as np


def thin(binary: np.ndarray) -> np.ndarray:
    """The skeleton of the white parts of `binary` (Zhang and Suen, 1984), as 0 / 255.

    Each pass removes the outer pixels of every line that are not needed to keep it in one piece
    and not its end, first from the south-east, then from the north-west, until nothing changes.
    """
    image = np.pad((binary > 0).astype(np.uint8), 1)
    while True:
        changed = False
        for second in (False, True):
            p2 = image[:-2, 1:-1]
            p3 = image[:-2, 2:]
            p4 = image[1:-1, 2:]
            p5 = image[2:, 2:]
            p6 = image[2:, 1:-1]
            p7 = image[2:, :-2]
            p8 = image[1:-1, :-2]
            p9 = image[:-2, :-2]
            ring = (p2, p3, p4, p5, p6, p7, p8, p9, p2)
            neighbours = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9
            # How often the ring of neighbours goes from background to line: 1 on a line's edge.
            crossings = sum((ring[i] == 0) & (ring[i + 1] == 1) for i in range(8))
            if second:
                first_pair, second_pair = p2 * p4 * p8, p2 * p6 * p8
            else:
                first_pair, second_pair = p2 * p4 * p6, p4 * p6 * p8
            remove = (
                (image[1:-1, 1:-1] == 1)
                & (neighbours >= 2)
                & (neighbours <= 6)
                & (crossings == 1)
                & (first_pair == 0)
                & (second_pair == 0)
            )
            if remove.any():
                image[1:-1, 1:-1][remove] = 0
                changed = True
        if not changed:
            return image[1:-1, 1:-1] * 255
