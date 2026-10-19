"""Photographs the synthetic page drawings on paper and reads them back, for the accuracy report
of A22 (docs/accuracy):

    pnpm --filter @ssb/sketch export-pages --out pages.json
    python scripts/photo_test_set.py pages.json ../../packages/sketch/test-set/photos-synthetic.json

Every page of the synthetic set (drawn by the synthetic hand, packages/sketch) is drawn with a pen
on a sheet of paper and photographed at an angle on a table, in uneven light, with noise and
JPEG (vision/synthetic.py), then read by the service's pipeline. The strokes go into a test set
file with the blocks a person expects, marked as photos (`capture`) and as copies of the drawings
on the screen (`copyOf`), so the report can say what photographing costs. Twenty photos: every
hand-drawn page once and the first ones again, each in its own conditions (pen, light, angle).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from vision.pipeline import read_photo  # noqa: E402
from vision.synthetic import draw_on_paper, photograph  # noqa: E402

PHOTOS = 20
PENS = (3, 4, 5, 6)
LIGHTS = (0.15, 0.3, 0.45)
TILTS = (0.03, 0.06, 0.09)
#: An A4 sheet with the sketch on it: the drawing's 1280 units across, as on the screen.
SHEET = (1280, 1810)


def conditions(number: int) -> dict[str, float]:
    """The pen, the light and the angle of photo `number` – every combination comes round."""
    return {
        "pen": PENS[number % len(PENS)],
        "light": LIGHTS[number % len(LIGHTS)],
        "tilt": TILTS[(number // len(LIGHTS)) % len(TILTS)],
    }


def photo_item(page: dict, number: int, copy: int, photos: Path | None) -> dict:
    """One page drawing on paper, photographed and read back as a test set item."""
    lines = [[(point[0], point[1]) for point in stroke["points"]] for stroke in page["sketch"]["strokes"]]
    taken = conditions(number)
    sheet = draw_on_paper(lines, size=SHEET, pen=int(taken["pen"]), seed=number)
    photo, _ = photograph(sheet, seed=number, light=taken["light"], tilt=taken["tilt"])
    name = f"photo-{page['id']}" + (f"-{copy + 1}" if copy else "")
    if photos:
        cv2.imwrite(str(photos / f"{name}.jpg"), photo)
    reading = read_photo(photo, step=None)
    return {
        "id": name,
        "source": "synthetic",
        "capture": "photo",
        "copyOf": page["id"],
        "sketch": reading.sketch,
        "expected": page["expected"],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("pages", type=Path, help="the synthetic pages (export-pages)")
    parser.add_argument("out", type=Path, help="the test set file to write")
    parser.add_argument("--photos", type=Path, help="also keep the photos in this folder")
    arguments = parser.parse_args(argv)

    # Pages made only of the palette's ready shapes are not drawn by hand: nothing for paper.
    pages = [
        page
        for page in json.loads(arguments.pages.read_text(encoding="utf-8"))["pages"]
        if page["sketch"]["strokes"]
    ]
    if arguments.photos:
        arguments.photos.mkdir(parents=True, exist_ok=True)
    items = [
        photo_item(pages[number % len(pages)], number, number // len(pages), arguments.photos)
        for number in range(PHOTOS)
    ]
    # One page per line: small, and a change to one page is a change to one line.
    body = ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in items)
    arguments.out.write_text(
        f'{{"version":1,"shapes":[],"pages":[\n{body}\n]}}\n', encoding="utf-8", newline="\n"
    )
    print(f"Wrote {len(items)} photographed pages to {arguments.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
