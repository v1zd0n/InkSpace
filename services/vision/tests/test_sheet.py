import numpy as np
import pytest

from vision.sheet import (
    find_sheet,
    flatten_sheet,
    order_corners,
    sheet_size,
    snap_aspect,
)
from vision.synthetic import draw_on_paper, photograph, rectangle


def test_finds_the_corners_of_a_sheet_photographed_at_an_angle(page_photo):
    photo, truth = page_photo
    corners = find_sheet(photo)
    assert corners is not None
    # Within 1.5 % of the photo's size of where the sheet really is, in the same order.
    assert np.abs(corners - truth).max() < 0.015 * max(photo.shape[:2])


def test_orders_corners_from_the_top_left_clockwise():
    shuffled = np.float32([[90, 95], [10, 12], [12, 88], [95, 8]])
    assert order_corners(shuffled).tolist() == [[10, 12], [95, 8], [90, 95], [12, 88]]


def test_takes_the_whole_photo_when_no_edge_of_a_sheet_shows():
    sheet = draw_on_paper([rectangle(100, 100, 400, 300)], size=(800, 1000))
    assert find_sheet(sheet) is None
    table = np.full((600, 800, 3), 70, dtype=np.uint8)
    assert find_sheet(table) is None


def test_flattens_the_sheet_to_sketch_units(page_photo):
    photo, _ = page_photo
    flat = flatten_sheet(photo, find_sheet(photo))
    # A4 is √2 high for 1 wide: as tall as the sketch (1800) and a little narrower than 1280.
    assert flat.shape[:2] == (1800, 1273)
    # The paper is light everywhere, also in the corners: no table is left in the picture.
    assert np.percentile(flat.mean(axis=2), 5) > 120


@pytest.mark.parametrize(
    ("measured", "expected"),
    [(1.38, 2**0.5), (1.31, 11 / 8.5), (0.72, 1 / 2**0.5), (1.0, 1.0)],
)
def test_snaps_to_the_proportions_of_paper(measured, expected):
    assert snap_aspect(measured) == pytest.approx(expected)


def test_fits_the_sheet_into_the_sketch():
    assert sheet_size(1 / 2**0.5) == (1280, 905)
    assert sheet_size(2**0.5) == (1273, 1800)
    assert sheet_size(2.0) == (900, 1800)
