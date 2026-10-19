"""The scripts that make test set files of photos for the accuracy report (A22)."""

import json
import sys
from pathlib import Path

import cv2

from conftest import page_lines
from vision.synthetic import draw_on_paper, photograph

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import photo_test_set  # noqa: E402
import photos_to_test_set  # noqa: E402


def page(lines, page_id="synthetic-page-blog-n2-1"):
    strokes = [
        {"id": f"s{i}", "pointer": "mouse", "points": [[x, y, 0, 0.5] for x, y in line]}
        for i, line in enumerate(lines)
    ]
    return {
        "id": page_id,
        "source": "synthetic",
        "sketch": {"width": 1280, "height": 1800, "strokes": strokes, "shapes": []},
        "expected": [{"type": "section"}],
    }


def test_every_combination_of_pen_light_and_angle_comes_round():
    taken = {tuple(photo_test_set.conditions(number).values()) for number in range(36)}
    assert len(taken) == 36
    assert photo_test_set.conditions(0) == {"pen": 3, "light": 0.15, "tilt": 0.03}


def test_a_synthetic_page_is_photographed_and_read_as_a_copy_of_the_screen_drawing(tmp_path):
    drawn = page(page_lines())
    item = photo_test_set.photo_item(drawn, 0, 1, tmp_path)
    assert item["id"] == "photo-synthetic-page-blog-n2-1-2"
    assert (item["source"], item["capture"], item["copyOf"]) == ("synthetic", "photo", drawn["id"])
    assert item["expected"] == drawn["expected"]
    assert len({stroke["id"].split("-")[1] for stroke in item["sketch"]["strokes"]}) == 10
    assert (tmp_path / "photo-synthetic-page-blog-n2-1-2.jpg").exists()


def test_the_whole_set_is_written_one_page_per_line(tmp_path):
    pages = tmp_path / "pages.json"
    pages.write_text(
        json.dumps({"pages": [page(page_lines(), "a"), page([], "palette-only")]}),
        encoding="utf-8",
    )
    out = tmp_path / "photos.json"
    photo_test_set.PHOTOS = 2
    try:
        assert photo_test_set.main([str(pages), str(out)]) == 0
    finally:
        photo_test_set.PHOTOS = 20
    data = json.loads(out.read_text(encoding="utf-8"))
    # The page without strokes is not photographed; the other is, twice.
    assert [item["id"] for item in data["pages"]] == ["photo-a", "photo-a-2"]
    assert len(out.read_text(encoding="utf-8").splitlines()) == 4
    # The same bytes on every system, as git keeps them.
    assert b"\r\n" not in out.read_bytes()


def test_photos_by_people_become_pages_to_label(tmp_path):
    photo, _ = photograph(draw_on_paper(page_lines()))
    taken = tmp_path / "IMG 0001.JPG"
    cv2.imwrite(str(taken), photo)
    blank = tmp_path / "blank.jpg"
    cv2.imwrite(str(blank), photograph(draw_on_paper([]))[0])
    out = tmp_path / "photos-p07.json"
    assert photos_to_test_set.main([str(taken), str(blank), "--author", "p07", "--out", str(out)]) == 0
    [item] = json.loads(out.read_text(encoding="utf-8"))["pages"]
    assert item["id"].endswith("-p07-photo-1-img-0001")
    assert (item["source"], item["author"], item["capture"]) == ("person", "p07", "photo")
    assert item["expected"] == photos_to_test_set.UNLABELLED
    assert item["recordedAt"].endswith("Z")
