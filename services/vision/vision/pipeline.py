"""A photo of a paper sketch in, strokes in the sketch format out: steps 1–5 together."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np

from vision.ink import extract_ink
from vision.marks import find_marks
from vision.sheet import find_sheet, flatten_sheet
from vision.strokes import to_sketch

#: Photos are made smaller first: phone cameras give far more pixels than lines need.
MAX_SIDE = 2400


@dataclass
class PhotoReading:
    sketch: dict[str, Any]
    #: Whether the edges of a sheet were found (else the whole photo was taken as the sheet).
    sheet_found: bool
    #: The sheet's corners in the photo (top-left, top-right, bottom-right, bottom-left).
    corners: list[list[float]] | None
    #: How many marks were found.
    marks: int


def decode_image(data: bytes) -> np.ndarray | None:
    """A JPEG, PNG or WebP file as an image, or None when it is not one."""
    if not data:
        return None
    return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)


def read_photo(image: np.ndarray, step: float | None = 4.0) -> PhotoReading:
    """Reads a photo; `step`: how far apart the points of the strokes are (see `to_sketch`)."""
    height, width = image.shape[:2]
    scale = min(1.0, MAX_SIDE / max(height, width))
    if scale < 1:
        image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    corners = find_sheet(image)
    marks = find_marks(extract_ink(flatten_sheet(image, corners)))
    return PhotoReading(
        sketch=to_sketch(marks, step=step),
        sheet_found=corners is not None,
        corners=None if corners is None else np.round(corners / scale, 1).tolist(),
        marks=len(marks),
    )
