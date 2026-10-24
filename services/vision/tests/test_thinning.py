import cv2
import numpy as np

from vision.thinning import thin


def test_a_thick_bar_becomes_a_line_one_pixel_wide_along_its_middle():
    bar = np.zeros((40, 140), dtype=np.uint8)
    bar[15:24, 20:120] = 255
    skeleton = thin(bar)
    rows, columns = np.nonzero(skeleton)
    assert set(np.unique(skeleton)) <= {0, 255}
    # One pixel per column over most of the bar, in its middle rows.
    assert columns.max() - columns.min() >= 85
    assert np.bincount(columns).max() == 1
    assert 17 <= rows.min() and rows.max() <= 21


def test_a_ring_keeps_its_hole_and_nothing_stays_of_empty_paper():
    ring = np.zeros((120, 120), dtype=np.uint8)
    cv2.circle(ring, (60, 60), 40, 255, thickness=7)
    skeleton = thin(ring)
    # Still one closed line: the hole inside is not filled and the line is not broken.
    count, _ = cv2.connectedComponents(255 - skeleton, connectivity=4)
    assert count == 3  # the outside, the hole, and nothing else
    assert np.count_nonzero(skeleton) < np.count_nonzero(ring) / 4
    assert not thin(np.zeros((10, 10), dtype=np.uint8)).any()
