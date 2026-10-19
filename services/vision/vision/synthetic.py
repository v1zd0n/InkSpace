"""Photos of drawings made by the program, for the tests and the accuracy report: lines drawn on
paper with a pen, photographed at an angle on a table, in uneven light, with noise and JPEG."""

from __future__ import annotations

import math

import cv2
import numpy as np

from vision.trace import Point

Line = list[Point]


def rectangle(x: float, y: float, width: float, height: float) -> Line:
    """A box drawn in one stroke, from the top-left corner round and back."""
    return [(x, y), (x + width, y), (x + width, y + height), (x, y + height), (x, y)]


def ellipse(cx: float, cy: float, rx: float, ry: float, steps: int = 72) -> Line:
    return [
        (cx + rx * math.cos(2 * math.pi * i / steps), cy + ry * math.sin(2 * math.pi * i / steps))
        for i in range(steps + 1)
    ]


def zigzag(x: float, y: float, width: float, height: float, teeth: int = 6) -> Line:
    """The legend's sign for text: up and down along a line."""
    return [(x + width * i / (2 * teeth), y + (height if i % 2 else 0)) for i in range(2 * teeth + 1)]


def cross(x: float, y: float, width: float, height: float) -> list[Line]:
    """Two lines from corner to corner: the sign for an image when drawn in a box."""
    return [[(x, y), (x + width, y + height)], [(x + width, y), (x, y + height)]]


def menu(x: float, y: float, width: float, gap: float = 18) -> list[Line]:
    """Three short level lines: the sign for a menu."""
    return [[(x, y + gap * i), (x + width, y + gap * i)] for i in range(3)]


def wobble(line: Line, amount: float, rng: np.random.Generator, step: float = 6.0) -> Line:
    """A hand-drawn line: points every `step` units, each moved a little, smoothly."""
    points = []
    for start, end in zip(line, line[1:]):
        pieces = max(1, math.ceil(math.dist(start, end) / step))
        points.extend(
            (
                start[0] + (end[0] - start[0]) * piece / pieces,
                start[1] + (end[1] - start[1]) * piece / pieces,
            )
            for piece in range(pieces)
        )
    points.append(line[-1])
    if amount <= 0 or len(points) < 3:
        return points
    shake = rng.normal(0, amount, (len(points), 2))
    kernel = np.ones(5) / 5
    smooth = np.column_stack(
        [np.convolve(shake[:, axis], kernel, mode="same") for axis in range(2)]
    )
    return [(x + dx, y + dy) for (x, y), (dx, dy) in zip(points, smooth)]


def draw_on_paper(
    lines: list[Line],
    *,
    size: tuple[int, int] = (1273, 1800),
    pen: int = 4,
    ink: tuple[int, int, int] = (60, 40, 30),
    seed: int = 0,
) -> np.ndarray:
    """A white sheet (BGR) with the lines drawn on it, `pen` pixels wide."""
    rng = np.random.default_rng(seed)
    width, height = size
    sheet = np.full((height, width, 3), 240.0, dtype=np.float32)
    sheet += rng.normal(0, 2.0, (height, width, 1))
    sheet = np.clip(sheet, 0, 255).astype(np.uint8)
    for line in lines:
        points = np.round(np.asarray(line, dtype=np.float32) * 4).astype(np.int32)
        cv2.polylines(sheet, [points], False, ink, thickness=pen, lineType=cv2.LINE_AA, shift=2)
    return sheet


def photograph(
    sheet: np.ndarray,
    *,
    seed: int = 0,
    tilt: float = 0.06,
    light: float = 0.3,
    noise: float = 3.0,
    frame: tuple[int, int] = (1500, 2000),
    background: tuple[int, int, int] = (60, 85, 110),
) -> tuple[np.ndarray, np.ndarray]:
    """The sheet photographed on a table: returns the photo and where its corners are in it."""
    rng = np.random.default_rng(seed)
    frame_width, frame_height = frame
    height, width = sheet.shape[:2]
    scale = 0.8 * min(frame_width / width, frame_height / height)
    half_w, half_h = width * scale / 2, height * scale / 2
    cx, cy = frame_width / 2, frame_height / 2
    quad = np.float32(
        [[cx - half_w, cy - half_h], [cx + half_w, cy - half_h], [cx + half_w, cy + half_h], [cx - half_w, cy + half_h]]
    )
    quad += (rng.uniform(-tilt, tilt, (4, 2)) * np.float32([2 * half_w, 2 * half_h])).astype(np.float32)
    source = np.float32([[0, 0], [width - 1, 0], [width - 1, height - 1], [0, height - 1]])
    matrix = cv2.getPerspectiveTransform(source, quad)

    photo = np.empty((frame_height, frame_width, 3), dtype=np.float32)
    photo[:] = background
    photo += rng.normal(0, 8.0, (frame_height, frame_width, 1))
    warped = cv2.warpPerspective(sheet, matrix, frame, flags=cv2.INTER_LINEAR).astype(np.float32)
    mask = cv2.warpPerspective(np.full((height, width), 255, np.uint8), matrix, frame) > 127
    photo[mask] = warped[mask]

    # Light from one side, and the soft shadow of the phone.
    ys, xs = np.mgrid[0:frame_height, 0:frame_width].astype(np.float32)
    angle = rng.uniform(0, 2 * math.pi)
    ramp = math.cos(angle) * xs / frame_width + math.sin(angle) * ys / frame_height
    ramp = (ramp - ramp.min()) / max(float(ramp.max() - ramp.min()), 1e-6)
    shadow_x, shadow_y = rng.uniform(0.3, 0.7) * frame_width, rng.uniform(0.3, 0.7) * frame_height
    shadow = np.exp(-(((xs - shadow_x) / (0.25 * frame_width)) ** 2 + ((ys - shadow_y) / (0.2 * frame_height)) ** 2))
    photo *= ((1 - light * ramp) * (1 - 0.2 * shadow))[..., None]
    photo += rng.normal(0, noise, photo.shape)
    photo = cv2.GaussianBlur(np.clip(photo, 0, 255).astype(np.uint8), (3, 3), 0)
    _, jpeg = cv2.imencode(".jpg", photo, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return cv2.imdecode(jpeg, cv2.IMREAD_COLOR), quad
