"""Shared pictures for the tests: drawings made by the program, on paper and photographed."""

from __future__ import annotations

import cv2
import numpy as np
import pytest

from vision.synthetic import (
    cross,
    draw_on_paper,
    ellipse,
    menu,
    photograph,
    rectangle,
    wobble,
    zigzag,
)


def page_lines(seed: int = 1) -> list[list[tuple[float, float]]]:
    """A home page as people draw it: a header with a menu, a heading, an image beside two lines
    of text and a button, a round picture and a footer – 10 marks, 5 of them closed shapes."""
    rng = np.random.default_rng(seed)
    lines = [
        rectangle(60, 60, 1150, 120),
        *menu(1080, 100, 80),
        zigzag(100, 250, 600, 50),
        rectangle(100, 380, 500, 350),
        *cross(100, 380, 500, 350),
        zigzag(700, 420, 450, 30),
        zigzag(700, 500, 400, 30),
        rectangle(700, 620, 220, 80),
        ellipse(640, 1000, 120, 120),
        rectangle(60, 1600, 1150, 140),
    ]
    return [wobble(line, 1.5, rng) for line in lines]


@pytest.fixture(scope="session")
def page_photo() -> tuple[np.ndarray, np.ndarray]:
    """The page drawn with a pen and photographed at an angle: the photo and the sheet's corners."""
    return photograph(draw_on_paper(page_lines(), seed=1), seed=1)


def ink_of(lines: list[list[tuple[float, float]]], size: tuple[int, int], pen: int = 5) -> np.ndarray:
    """Lines as ink (255 on 0), without paper or photo: for the steps after the ink is found."""
    width, height = size
    ink = np.zeros((height, width), dtype=np.uint8)
    for line in lines:
        points = np.round(np.asarray(line, dtype=np.float32)).astype(np.int32)
        cv2.polylines(ink, [points], False, 255, thickness=pen, lineType=cv2.LINE_8)
    return ink
