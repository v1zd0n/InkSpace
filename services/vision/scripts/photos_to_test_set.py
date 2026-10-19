"""Photos of paper sketches by people → a test set file to label (A22):

    python scripts/photos_to_test_set.py --author p07 --out photos-p07.json IMG_0001.jpg IMG_0002.jpg

Each photo is read by the service's pipeline; the strokes become a page drawing marked as a photo
(`capture`) by the person with that anonymous code (never a name). The blocks a person expects
are not known yet: open the file at /lab/label in the studio, write (or fill in and correct) the
outline of every page, and download the labelled file into packages/sketch/test-set/. Photos the
pipeline finds nothing in are left out and named.
"""

from __future__ import annotations

import argparse
import datetime
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from vision.pipeline import decode_image, read_photo  # noqa: E402

#: Until a person labels the page: one section, the smallest outline the format allows.
UNLABELLED = [{"type": "section"}]


def page_item(photo: Path, author: str, number: int) -> dict | None:
    """One photo as a page drawing to label, or None when nothing can be read from it."""
    image = decode_image(photo.read_bytes())
    if image is None:
        return None
    reading = read_photo(image, step=None)
    if reading.marks == 0:
        return None
    taken = datetime.datetime.fromtimestamp(photo.stat().st_mtime, datetime.UTC)
    stem = re.sub(r"[^a-z0-9]+", "-", photo.stem.lower()).strip("-") or "photo"
    return {
        "id": f"{taken.date().isoformat()}-{author}-photo-{number}-{stem}"[:120],
        "source": "person",
        "author": author,
        "capture": "photo",
        "recordedAt": taken.isoformat(timespec="seconds").replace("+00:00", "Z"),
        "sketch": reading.sketch,
        "expected": UNLABELLED,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("photos", type=Path, nargs="+")
    parser.add_argument("--author", required=True, help="anonymous code, e.g. p07")
    parser.add_argument("--out", type=Path, required=True)
    arguments = parser.parse_args(argv)
    if not re.fullmatch(r"[a-z0-9-]{1,20}", arguments.author):
        parser.error("--author is an anonymous code of letters and digits, e.g. p07")

    items, unread = [], []
    for number, photo in enumerate(arguments.photos, start=1):
        item = page_item(photo, arguments.author, number)
        if item is None:
            unread.append(photo.name)
        else:
            items.append(item)
    body = ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in items)
    arguments.out.write_text(
        f'{{"version":1,"shapes":[],"pages":[\n{body}\n]}}\n', encoding="utf-8", newline="\n"
    )
    print(f"Wrote {len(items)} photographed pages to {arguments.out}; label them at /lab/label.")
    if unread:
        print(f"Nothing could be read from: {', '.join(unread)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
