import cv2
import numpy as np

from vision.ink import extract_ink, line_width, remove_specks
from vision.synthetic import draw_on_paper, photograph, rectangle, zigzag
from vision.thinning import thin


def _shaded(sheet: np.ndarray) -> np.ndarray:
    """The sheet with a strong shadow from one side, as under a desk lamp."""
    ramp = np.linspace(1.0, 0.45, sheet.shape[1], dtype=np.float32)[None, :, None]
    return np.clip(sheet * ramp, 0, 255).astype(np.uint8)


def test_finds_the_lines_and_nothing_else_also_in_a_shadow():
    lines = [rectangle(80, 80, 440, 300), zigzag(120, 480, 360, 40)]
    sheet = _shaded(draw_on_paper(lines, size=(600, 600), pen=4))
    ink = extract_ink(sheet)
    drawn = np.zeros(ink.shape, dtype=np.uint8)
    for line in lines:
        cv2.polylines(drawn, [np.int32(line)], False, 255, thickness=4)
    near_drawn = cv2.dilate(drawn, np.ones((9, 9), np.uint8)) > 0
    near_ink = cv2.dilate(ink, np.ones((9, 9), np.uint8)) > 0
    # Precision and recall of the ink against the lines that were drawn.
    assert (near_drawn[ink > 0]).mean() > 0.98
    assert (near_ink[drawn > 0]).mean() > 0.97


def test_blank_paper_in_uneven_light_has_no_ink():
    blank = _shaded(draw_on_paper([], size=(500, 700)))
    assert np.count_nonzero(extract_ink(blank)) == 0
    photo, _ = photograph(draw_on_paper([], size=(500, 700)), frame=(600, 800), seed=3)
    flat = photo[150:650, 120:480]
    assert np.count_nonzero(extract_ink(flat)) < 0.001 * flat.shape[0] * flat.shape[1]


def test_drops_specks_and_measures_the_line_width():
    ink = np.zeros((100, 100), dtype=np.uint8)
    ink[10:13, 10:13] = 255
    ink[50:56, 20:90] = 255
    clean = remove_specks(ink, 40)
    assert not clean[10:13, 10:13].any()
    assert clean[50:56, 20:90].all()
    assert 5 <= line_width(clean, thin(clean)) <= 7
