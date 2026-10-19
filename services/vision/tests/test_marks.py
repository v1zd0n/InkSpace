from conftest import ink_of
from vision.marks import Mark, find_marks, group_stacked_lines
from vision.synthetic import cross, ellipse, menu, rectangle, zigzag


def test_a_box_is_one_closed_stroke_along_the_middle_of_its_line():
    marks = find_marks(ink_of([rectangle(100, 80, 300, 200)], (500, 400)))
    assert len(marks) == 1
    box = marks[0]
    assert box.closed and len(box.strokes) == 1
    x, y, width, height = box.box
    assert abs(x - 100) <= 3 and abs(y - 80) <= 3
    assert abs(width - 300) <= 5 and abs(height - 200) <= 5


def test_a_cross_in_a_box_is_a_mark_of_its_own_with_two_strokes():
    drawn = [rectangle(100, 80, 300, 200), *cross(100, 80, 300, 200)]
    marks = find_marks(ink_of(drawn, (500, 400)))
    assert [mark.closed for mark in marks] == [True, False]
    assert len(marks[1].strokes) == 2


def test_a_circle_is_closed_and_text_lines_are_open():
    marks = find_marks(ink_of([ellipse(150, 150, 80, 80), zigzag(300, 120, 160, 40)], (520, 300)))
    assert sorted(mark.closed for mark in marks) == [False, True]


def test_three_short_level_lines_are_one_menu_mark_but_an_underline_stays_apart():
    marks = find_marks(ink_of(menu(100, 100, 80, gap=16), (300, 200)))
    assert len(marks) == 1 and len(marks[0].strokes) == 3
    heading = find_marks(ink_of([zigzag(40, 40, 300, 40), [(40, 110), (340, 110)]], (400, 200)))
    assert len(heading) == 2


def test_only_lines_of_similar_length_close_together_are_grouped():
    def line(x, y, width):
        return Mark([[(x, y), (x + width, y)]])

    assert len(group_stacked_lines([line(0, 0, 80), line(0, 16, 80), line(0, 32, 78)])) == 1
    # Too far apart, or one much longer: separate marks.
    assert len(group_stacked_lines([line(0, 0, 80), line(0, 100, 80)])) == 2
    assert len(group_stacked_lines([line(0, 0, 80), line(0, 16, 300)])) == 2


def test_shaky_short_lines_still_make_a_menu_but_a_zigzag_is_no_line():
    def shaky(y):
        return Mark([[(100.0 + 8 * i, y + (1.5 if i % 2 else -1.5)) for i in range(8)]])

    assert len(group_stacked_lines([shaky(0), shaky(18), shaky(36)])) == 1
    zigzag = Mark([[(100.0 + 20 * i, 0.0 if i % 2 else 30.0) for i in range(8)]])
    line = Mark([[(100.0, 50.0), (240.0, 50.0)]])
    assert len(group_stacked_lines([zigzag, line])) == 2
