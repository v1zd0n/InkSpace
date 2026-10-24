import math

from conftest import ink_of
from vision.thinning import thin
from vision.trace import Path, join_paths, merge_close_junctions, prune_spurs, trace


def lines_of(drawn, size=(300, 300), pen=5):
    skeleton = thin(ink_of(drawn, size, pen))
    paths, centres = trace(skeleton, radius=3)
    paths = prune_spurs(paths, 10)
    paths, centres = merge_close_junctions(paths, centres, 8)
    return join_paths(paths, centres)


def length(points):
    return sum(math.dist(a, b) for a, b in zip(points, points[1:]))


def test_a_straight_line_and_a_bent_one_are_one_line_each():
    straight = lines_of([[(30, 150), (270, 150)]])
    assert len(straight) == 1 and not straight[0][1]
    assert length(straight[0][0]) > 220
    bent = lines_of([[(40, 40), (40, 250), (250, 250)]])
    assert len(bent) == 1
    assert length(bent[0][0]) > 380


def test_the_two_lines_of_an_x_cross_instead_of_turning():
    drawn = [[(40, 40), (260, 260)], [(260, 40), (40, 260)]]
    lines = lines_of(drawn)
    assert len(lines) == 2
    for points, closed in lines:
        assert not closed
        start, end = points[0], points[-1]
        # Each goes from one corner to the opposite one.
        assert math.dist(start, end) > 280


def test_a_t_is_a_straight_bar_and_a_stem():
    lines = lines_of([[(40, 60), (260, 60)], [(150, 60), (150, 260)]])
    assert sorted(round(length(points) / 10) for points, _ in lines) == [20, 22]


def test_a_closed_line_is_one_closed_line():
    lines = lines_of([[(60, 60), (240, 60), (240, 240), (60, 240), (60, 60)]])
    assert len(lines) == 1
    points, closed = lines[0]
    assert closed
    assert 680 < length(points) < 760


def test_short_branches_left_by_thinning_are_dropped():
    paths = [
        Path([(0.0, 0.0), (50.0, 0.0)], start=None, end=0),
        Path([(50.0, 0.0), (100.0, 0.0)], start=0, end=None),
        Path([(50.0, 0.0), (50.0, 4.0)], start=0, end=None),
    ]
    kept = prune_spurs(paths, 10)
    assert len(kept) == 2
    assert len(join_paths(kept, [(50.0, 0.0)])) == 1


def test_a_line_broken_at_a_sharp_turn_is_joined_again():
    paths = [
        Path([(0.0, 0.0), (50.0, 50.0)]),
        Path([(52.0, 49.0), (100.0, 0.0)]),
        Path([(300.0, 0.0), (300.0, 80.0)]),
    ]
    lines = join_paths(paths, [], snap=8)
    assert sorted(len(points) for points, _ in lines) == [2, 4]
