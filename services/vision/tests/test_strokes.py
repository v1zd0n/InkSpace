import math

from vision.marks import Mark
from vision.strokes import MARK_GAP_MS, densify, reading_order, to_sketch


def test_marks_go_in_reading_order():
    late = Mark([[(500.0, 300.0), (600.0, 300.0)]])
    right = Mark([[(700.0, 52.0), (800.0, 52.0)]])
    left = Mark([[(100.0, 40.0), (200.0, 40.0)]])
    assert reading_order([late, right, left]) == [left, right, late]


def test_lines_get_points_at_most_four_units_apart():
    points = densify([(0.0, 0.0), (10.0, 0.0), (10.0, 9.0)])
    assert points[0] == (0.0, 0.0) and points[-1] == (10.0, 9.0)
    assert max(math.dist(a, b) for a, b in zip(points, points[1:])) <= 4.0


def test_the_sketch_keeps_each_mark_together_in_time_and_the_marks_apart():
    marks = [
        Mark([[(10.0, 10.0), (60.0, 10.0)], [(10.0, 20.0), (60.0, 20.0)]]),
        Mark([[(10.0, 200.0), (10.0, 300.0), (90.0, 300.0)]], closed=True),
    ]
    sketch = to_sketch(marks)
    assert (sketch["width"], sketch["height"], sketch["shapes"]) == (1280, 1800, [])
    strokes = sketch["strokes"]
    assert [stroke["id"] for stroke in strokes] == ["photo-1-1", "photo-1-2", "photo-2-1"]
    assert all(stroke["pointer"] == "pen" for stroke in strokes)
    times = [point[2] for stroke in strokes for point in stroke["points"]]
    assert times == sorted(times)
    start = lambda stroke: stroke["points"][0][2]  # noqa: E731
    end = lambda stroke: stroke["points"][-1][2]  # noqa: E731
    # Strokes of one mark follow each other within 500 ms; the next mark comes much later.
    assert start(strokes[1]) - end(strokes[0]) <= 500
    assert start(strokes[2]) - end(strokes[1]) >= MARK_GAP_MS
    assert all(point[3] == 0.5 for stroke in strokes for point in stroke["points"])
