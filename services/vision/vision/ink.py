"""Step 2: the lines of the drawing on the flat sheet, as white on black."""

from __future__ import annotations

import cv2
import numpy as np


def remove_specks(binary: np.ndarray, min_area: int) -> np.ndarray:
    """`binary` without the white pieces smaller than `min_area` pixels (dust, paper texture)."""
    count, labels, stats, _ = cv2.connectedComponentsWithStats(binary, connectivity=8)
    keep = np.zeros(count, dtype=bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= min_area
    return np.where(keep[labels], 255, 0).astype(np.uint8)


def extract_ink(sheet: np.ndarray, *, min_area: int = 40, margin: int = 8) -> np.ndarray:
    """Where the sheet has pen or pencil lines: 255 for ink, 0 for paper.

    1. The paper's own brightness, without the lines (a closing removes thin dark marks), evens
       out shadows and uneven light when the photo is divided by it.
    2. An adaptive threshold marks what is clearly darker than the paper around it.
    3. Light morphology: an opening drops specks, a closing joins the small gaps of a pen line.
    4. The sheet's border and pieces smaller than `min_area` pixels are dropped.
    """
    gray = cv2.cvtColor(sheet, cv2.COLOR_BGR2GRAY) if sheet.ndim == 3 else sheet
    paper = cv2.morphologyEx(
        gray, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31))
    )
    paper = cv2.GaussianBlur(paper, (0, 0), 9)
    flat = cv2.divide(gray, np.maximum(paper, 1), scale=255)
    ink = cv2.adaptiveThreshold(
        flat, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 35, 10
    )
    # Even paper is never ink, however the threshold sees its texture.
    ink[flat > 200] = 0
    ink = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    ink = cv2.morphologyEx(
        ink, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    )
    ink[:margin, :] = 0
    ink[-margin:, :] = 0
    ink[:, :margin] = 0
    ink[:, -margin:] = 0
    return remove_specks(ink, min_area)


def line_width(ink: np.ndarray, skeleton: np.ndarray) -> float:
    """The usual width of the lines in pixels: twice the distance from their middle to the paper."""
    if not skeleton.any():
        return 0.0
    distance = cv2.distanceTransform(ink, cv2.DIST_L2, 3)
    return float(2 * np.median(distance[skeleton > 0]))
