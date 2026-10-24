"""Step 1: find the sheet of paper in the photo and see it straight from above."""

from __future__ import annotations

import cv2
import numpy as np

#: The sketch format of packages/sketch: a desktop page 1280 units wide, room for 1800 down.
SKETCH_WIDTH = 1280
SKETCH_HEIGHT = 1800

#: Height to width of paper people draw on: A4 (and every A size) and US Letter.
PAPER_ASPECTS = (2**0.5, 11 / 8.5)


def order_corners(points: np.ndarray) -> np.ndarray:
    """Four corners in the order top-left, top-right, bottom-right, bottom-left."""
    corners = np.asarray(points, dtype=np.float32).reshape(4, 2)
    centre = corners.mean(axis=0)
    # Around the centre, with y pointing down, the angles grow from top-left clockwise.
    angles = np.arctan2(corners[:, 1] - centre[1], corners[:, 0] - centre[0])
    return corners[np.argsort(angles)]


def _quad_of(bright: np.ndarray) -> tuple[np.ndarray, float, float] | None:
    """The four corners of the largest bright area, how much of that four-sided shape the area
    fills, and its size; None when the largest area is under a fifth of the picture."""
    # Closing fills the dark lines of the drawing, so the sheet is one bright area.
    bright = cv2.morphologyEx(
        bright, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (15, 15))
    )
    contours, _ = cv2.findContours(bright, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None
    sheet = max(contours, key=cv2.contourArea)
    area = cv2.contourArea(sheet)
    if area < 0.2 * bright.shape[0] * bright.shape[1]:
        return None
    hull = cv2.convexHull(sheet)
    perimeter = cv2.arcLength(hull, True)
    quad = None
    for epsilon in (0.02, 0.03, 0.04, 0.06):
        approx = cv2.approxPolyDP(hull, epsilon * perimeter, True)
        if len(approx) == 4:
            quad = approx.reshape(4, 2).astype(np.float32)
            break
    if quad is None:
        quad = cv2.boxPoints(cv2.minAreaRect(hull)).astype(np.float32)
    quad_area = cv2.contourArea(quad)
    return quad, area / max(quad_area, 1.0), quad_area


def edge_contrast(gray: np.ndarray, corners: np.ndarray, reach: float = 6.0) -> float:
    """How clearly the four sides are edges of paper: for the weakest side, how much brighter it
    is just inside than just outside (1.0: not at all), from the median along the side."""
    height, width = gray.shape
    centre = corners.mean(axis=0)
    weakest = np.inf
    for start, end in zip(corners, np.roll(corners, -1, axis=0)):
        side = end - start
        normal = np.array([-side[1], side[0]], dtype=np.float32)
        normal /= max(float(np.linalg.norm(normal)), 1e-6)
        if np.dot(centre - (start + end) / 2, normal) < 0:
            normal = -normal  # pointing into the sheet
        ratios = []
        for share in np.linspace(0.1, 0.9, 17):
            point = start + share * side
            inside = np.round(point + reach * normal).astype(int)
            outside = np.round(point - reach * normal).astype(int)
            if not (0 <= outside[0] < width and 0 <= outside[1] < height):
                continue  # the side is on the photo's edge: nothing outside to compare
            if not (0 <= inside[0] < width and 0 <= inside[1] < height):
                continue
            ratios.append(
                (float(gray[inside[1], inside[0]]) + 1) / (float(gray[outside[1], outside[0]]) + 1)
            )
        if ratios:
            weakest = min(weakest, float(np.median(ratios)))
    return 1.0 if weakest == np.inf else weakest


def find_sheet(image: np.ndarray) -> np.ndarray | None:
    """The corners of the sheet: a bright four-sided area whose sides are all edges of paper.

    Bright areas are found at Otsu's threshold and at thresholds around it – where light falls off
    across the sheet, its far side can be nearly as dark as the table – and the four-sided one
    whose weakest side is the clearest edge (brighter inside than outside) wins: a sheet cut short
    has a side inside the paper, and paper leaking into the table a side on the table. None when
    the photo shows no edge of a sheet (it fills the photo, or lies on something as bright); then
    the whole photo is taken as the sheet.
    """
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image
    height, width = gray.shape
    scale = min(1.0, 640 / max(height, width))
    small = (
        cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        if scale < 1
        else gray
    )
    blurred = cv2.GaussianBlur(small, (5, 5), 0)
    otsu, _ = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

    margin = 0.01 * max(small.shape)
    best: tuple[float, np.ndarray] | None = None
    for threshold in np.arange(otsu - 45, otsu + 25, 5):
        if threshold <= 0 or threshold >= 255:
            continue
        found = _quad_of(np.where(blurred > threshold, 255, 0).astype(np.uint8))
        if found is None:
            continue
        quad, fill, _ = found
        corners = order_corners(quad)
        on_edges = (
            (corners[:, 0] <= margin)
            | (corners[:, 0] >= small.shape[1] - 1 - margin)
            | (corners[:, 1] <= margin)
            | (corners[:, 1] >= small.shape[0] - 1 - margin)
        )
        # All corners on the photo's edges: the sheet fills the photo (or the table got in).
        if fill < 0.9 or on_edges.all():
            continue
        contrast = edge_contrast(blurred, corners)
        if best is None or contrast > best[0]:
            best = (contrast, corners)
    if best is None or best[0] < 1.04:
        return None
    return best[1] / scale


def snap_aspect(aspect: float) -> float:
    """Paper has known proportions; measured on a photo taken at an angle they come out a bit off."""
    papers = PAPER_ASPECTS + tuple(1 / value for value in PAPER_ASPECTS)
    closest = min(papers, key=lambda paper: abs(aspect - paper) / paper)
    return closest if abs(aspect - closest) / closest < 0.08 else aspect


def sheet_size(aspect: float) -> tuple[int, int]:
    """Width and height of the flat sheet in sketch units: as wide as the sketch, not taller."""
    width, height = SKETCH_WIDTH, round(SKETCH_WIDTH * aspect)
    if height > SKETCH_HEIGHT:
        width, height = round(SKETCH_HEIGHT / aspect), SKETCH_HEIGHT
    return width, height


def flatten_sheet(image: np.ndarray, corners: np.ndarray | None) -> np.ndarray:
    """The sheet seen straight from above, one pixel per sketch unit."""
    if corners is None:
        height, width = image.shape[:2]
        source = np.float32([[0, 0], [width - 1, 0], [width - 1, height - 1], [0, height - 1]])
        aspect = height / width
    else:
        top_left, top_right, bottom_right, bottom_left = corners
        width = max(np.linalg.norm(top_right - top_left), np.linalg.norm(bottom_right - bottom_left))
        height = max(np.linalg.norm(bottom_left - top_left), np.linalg.norm(bottom_right - top_right))
        source = corners.astype(np.float32)
        aspect = snap_aspect(height / width)
    out_width, out_height = sheet_size(aspect)
    target = np.float32(
        [[0, 0], [out_width - 1, 0], [out_width - 1, out_height - 1], [0, out_height - 1]]
    )
    matrix = cv2.getPerspectiveTransform(source, target)
    return cv2.warpPerspective(
        image, matrix, (out_width, out_height), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE
    )
