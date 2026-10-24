import cv2
import numpy as np

from conftest import page_lines
from vision.pipeline import decode_image, read_photo
from vision.synthetic import draw_on_paper


def test_reads_every_mark_of_a_photographed_page(page_photo):
    photo, truth = page_photo
    reading = read_photo(photo)
    assert reading.sheet_found
    assert np.abs(np.asarray(reading.corners) - truth).max() < 30
    assert reading.marks == 10
    strokes = reading.sketch["strokes"]
    marks = {}
    for stroke in strokes:
        marks.setdefault(stroke["id"].split("-")[1], []).append(stroke)
    # The menu is three lines, the image's cross two; every other mark is one stroke.
    assert sorted(len(group) for group in marks.values()) == [1, 1, 1, 1, 1, 1, 1, 1, 2, 3]
    xs = [point[0] for stroke in strokes for point in stroke["points"]]
    ys = [point[1] for stroke in strokes for point in stroke["points"]]
    assert 0 <= min(xs) and max(xs) <= 1280 and 0 <= min(ys) and max(ys) <= 1800


def test_a_photo_cropped_to_the_sheet_is_read_as_it_is():
    sheet = draw_on_paper(page_lines(seed=2), seed=2)
    reading = read_photo(sheet)
    assert not reading.sheet_found and reading.corners is None
    assert reading.marks == 10


def test_large_photos_are_made_smaller_and_corners_stay_in_the_photo(page_photo):
    photo, truth = page_photo
    large = cv2.resize(photo, None, fx=2, fy=2, interpolation=cv2.INTER_LINEAR)
    reading = read_photo(large)
    assert reading.marks == 10
    assert np.abs(np.asarray(reading.corners) - 2 * truth).max() < 60


def test_decodes_photos_and_refuses_other_files(page_photo):
    photo, _ = page_photo
    _, png = cv2.imencode(".png", photo[:200, :200])
    assert decode_image(png.tobytes()).shape == (200, 200, 3)
    assert decode_image(b"not a photo") is None
    assert decode_image(b"") is None
