"""Reads photos from the command line, for trying the service without HTTP:

    python -m vision photo.jpg                   # the result as JSON
    python -m vision photo.jpg --picture out.png # also a picture of what was found
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np

from vision.pipeline import decode_image, read_photo
from vision.sheet import find_sheet, flatten_sheet


def picture(image: np.ndarray, sketch: dict) -> np.ndarray:
    """The flat sheet, paler, with every stroke drawn over it in a colour of its mark."""
    sheet = flatten_sheet(image, find_sheet(image))
    canvas = cv2.addWeighted(sheet, 0.35, np.full_like(sheet, 255), 0.65, 0)
    colours = [(200, 60, 30), (30, 140, 40), (20, 80, 200), (150, 40, 160), (0, 130, 170)]
    for stroke in sketch["strokes"]:
        mark = int(stroke["id"].split("-")[1])
        points = np.round(np.asarray([point[:2] for point in stroke["points"]])).astype(np.int32)
        cv2.polylines(canvas, [points], False, colours[mark % len(colours)], 3, cv2.LINE_AA)
    return canvas


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m vision", description=__doc__)
    parser.add_argument("photo", type=Path)
    parser.add_argument("--picture", type=Path, help="write a picture of what was found here")
    arguments = parser.parse_args(argv)

    image = decode_image(arguments.photo.read_bytes())
    if image is None:
        print(f"{arguments.photo} is not a photo that can be read", file=sys.stderr)
        return 1
    reading = read_photo(image)
    if arguments.picture:
        cv2.imwrite(str(arguments.picture), picture(image, reading.sketch))
    json.dump(
        {
            "sketch": reading.sketch,
            "sheet": {"found": reading.sheet_found, "corners": reading.corners},
            "marks": reading.marks,
        },
        sys.stdout,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
