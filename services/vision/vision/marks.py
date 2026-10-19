"""Step 4: the marks of the drawing, each a group of strokes the sketch pipeline reads as one.

A closed shape (a box, a circle, a triangle) is one closed stroke along the middle of its line;
what is drawn inside it, even where it touches the outline (the X of an image), is a mark of its
own. Any other piece of ink is one mark of open strokes from its skeleton, and short level lines
stacked close together (the menu sign) are one mark.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from itertools import combinations

import cv2
import numpy as np

from vision.ink import line_width, remove_specks
from vision.thinning import thin
from vision.trace import (
    Point,
    join_paths,
    merge_close_junctions,
    polyline_length,
    prune_spurs,
    trace,
)


@dataclass
class Mark:
    strokes: list[list[Point]] = field(default_factory=list)
    #: The outline of a closed shape.
    closed: bool = False

    @property
    def box(self) -> tuple[float, float, float, float]:
        """x, y, width, height around all its strokes."""
        xs = [x for stroke in self.strokes for x, _ in stroke]
        ys = [y for stroke in self.strokes for _, y in stroke]
        return min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)


#: Free ends of a line at most this many line widths apart are one broken line, joined again.
SNAP_WIDTHS = 2.5


def _shift(points: list[Point], offset: tuple[int, int]) -> list[Point]:
    return [(x + offset[0], y + offset[1]) for x, y in points]


def _simplify(points: list[Point], closed: bool, epsilon: float = 1.0) -> list[Point]:
    """Fewer points, at most `epsilon` pixels off the line (Douglas–Peucker)."""
    if len(points) < 3:
        return points
    curve = np.asarray(points, dtype=np.float32).reshape(-1, 1, 2)
    simple = [tuple(map(float, point)) for point in cv2.approxPolyDP(curve, epsilon, False)[:, 0]]
    if closed and simple[0] != simple[-1]:
        simple.append(simple[0])
    return simple


def _distance_to(points: np.ndarray, line: list[Point]) -> np.ndarray:
    """How far each of `points` is from the polyline `line`."""
    segments = np.asarray(line, dtype=np.float64)
    if len(segments) == 1:
        return np.linalg.norm(points - segments[0], axis=1)
    starts, ends = segments[:-1], segments[1:]
    along = ends - starts
    lengths = np.maximum((along**2).sum(axis=1), 1e-9)
    relative = points[:, None, :] - starts[None, :, :]
    share = np.clip((relative * along[None]).sum(axis=2) / lengths[None], 0.0, 1.0)
    nearest = starts[None] + share[..., None] * along[None]
    return np.linalg.norm(points[:, None, :] - nearest, axis=2).min(axis=1)


def drop_fragments(strokes: list[list[Point]], width: float) -> list[list[Point]]:
    """Without short pieces that only run alongside another stroke of the mark: what thinning
    leaves of a thick pen at a sharp turn, which the stroke itself already goes round."""
    kept = list(strokes)
    for stroke in sorted(strokes, key=polyline_length):
        if polyline_length(stroke) >= max(5 * width, 40.0) or len(kept) == 1:
            continue
        others = [other for other in kept if other is not stroke]
        points = np.asarray(stroke, dtype=np.float64)
        if any(_distance_to(points, other).max() <= max(2 * width, 6.0) for other in others):
            kept.remove(stroke)
    return kept


def open_marks(component: np.ndarray, offset: tuple[int, int], width: float) -> list[Mark]:
    """One mark from a piece of ink that encloses nothing: the lines of its skeleton."""
    skeleton = thin(component)
    paths, centres = trace(skeleton, radius=max(2, round(width / 2)))
    paths = prune_spurs(paths, max(6.0, 2.0 * width), spur_length=4.0 * width)
    paths, centres = merge_close_junctions(paths, centres, max(4.0, 1.5 * width))
    shortest = max(8.0, 2.0 * width)
    strokes = [
        _simplify(points, closed)
        for points, closed in join_paths(
            paths, centres, snap=SNAP_WIDTHS * width, reach=max(10.0, 5.0 * width)
        )
        if polyline_length(points) >= shortest
    ]
    strokes = drop_fragments(strokes, width)
    return [Mark([_shift(stroke, offset) for stroke in strokes])] if strokes else []


def _outline(filled: np.ndarray, width: float) -> list[Point] | None:
    """The middle of a closed shape's line: its outer edge, half a line width inside."""
    radius = max(1, round(width / 2))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * radius + 1, 2 * radius + 1))
    inner = cv2.erode(filled, kernel)
    contours, _ = cv2.findContours(inner, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return None
    contour = max(contours, key=cv2.contourArea)
    points = [(float(x), float(y)) for x, y in contour[:, 0]]
    return _simplify(points + [points[0]], closed=True)


def component_marks(
    component: np.ndarray, offset: tuple[int, int], width: float, depth: int = 0
) -> list[Mark]:
    """The marks of one connected piece of ink (cropped, with its place on the sheet)."""
    contours, hierarchy = cv2.findContours(component, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return []
    links = hierarchy[0]
    outer_index = max(
        (index for index in range(len(contours)) if links[index][3] == -1),
        key=lambda index: cv2.contourArea(contours[index]),
    )
    filled = np.zeros_like(component)
    cv2.drawContours(filled, contours, outer_index, 255, cv2.FILLED)
    ink_area = cv2.countNonZero(component)
    smallest_hole = max(80.0, (3 * width) ** 2)
    has_hole = any(
        links[index][3] == outer_index and cv2.contourArea(contours[index]) >= smallest_hole
        for index in range(len(contours))
    )
    if not has_hole or cv2.countNonZero(filled) < 2 * ink_area or depth > 2:
        return open_marks(component, offset, width)

    outline = _outline(filled, width)
    if outline is None:
        return open_marks(component, offset, width)
    marks = [Mark([_shift(outline, offset)], closed=True)]

    # What is drawn inside: the ink without a band along the outline.
    inside = cv2.distanceTransform(filled, cv2.DIST_L2, 3)
    interior = component.copy()
    interior[inside <= 1.5 * width + 2] = 0
    interior = remove_specks(interior, max(20, round(4 * width * width)))
    count, labels = cv2.connectedComponents(interior, connectivity=8)
    for label in range(1, count):
        piece = np.where(labels == label, 255, 0).astype(np.uint8)
        marks.extend(component_marks(piece, offset, width, depth + 1))
    return marks


def _is_level_line(mark: Mark) -> bool:
    """One short, nearly level line: much wider than high, and hardly longer than the distance
    between its ends – a shaky hand still draws a line, but a zigzag goes up and down."""
    if mark.closed or len(mark.strokes) != 1:
        return False
    _, _, width, height = mark.box
    if width < 3 * max(height, 1.0) or width > 400:
        return False
    points = mark.strokes[0]
    chord = max(math.dist(points[0], points[-1]), 1.0)
    return polyline_length(points) <= 1.15 * chord


def group_stacked_lines(marks: list[Mark]) -> list[Mark]:
    """Short level lines of similar length right above each other become one mark (≡, a menu)."""
    lines = [index for index, mark in enumerate(marks) if _is_level_line(mark)]
    parent = {index: index for index in lines}

    def root(index: int) -> int:
        while parent[index] != index:
            parent[index] = parent[parent[index]]
            index = parent[index]
        return index

    for a, b in combinations(lines, 2):
        ax, ay, aw, ah = marks[a].box
        bx, by, bw, bh = marks[b].box
        shorter, longer = sorted((aw, bw))
        overlap = min(ax + aw, bx + bw) - max(ax, bx)
        gap = max(by - (ay + ah), ay - (by + bh))
        if shorter >= 0.6 * longer and overlap >= 0.6 * shorter and gap <= min(30.0, 0.6 * shorter):
            parent[root(a)] = root(b)

    groups: dict[int, list[int]] = {}
    for index in lines:
        groups.setdefault(root(index), []).append(index)
    merged_into: dict[int, Mark] = {}
    for members in groups.values():
        if len(members) < 2:
            continue
        members.sort(key=lambda index: marks[index].box[1])
        merged = Mark([marks[index].strokes[0] for index in members])
        for index in members:
            merged_into[index] = merged

    result: list[Mark] = []
    seen: set[int] = set()
    for index, mark in enumerate(marks):
        merged = merged_into.get(index)
        if merged is None:
            result.append(mark)
        elif id(merged) not in seen:
            seen.add(id(merged))
            result.append(merged)
    return result


def find_marks(ink: np.ndarray) -> list[Mark]:
    """Every mark on the sheet, from the ink found in step 2."""
    count, labels, stats, _ = cv2.connectedComponentsWithStats(ink, connectivity=8)
    marks: list[Mark] = []
    for label in range(1, count):
        x, y, width, height = (int(value) for value in stats[label][:4])
        top, left = max(0, y - 2), max(0, x - 2)
        bottom, right = min(ink.shape[0], y + height + 2), min(ink.shape[1], x + width + 2)
        component = np.where(labels[top:bottom, left:right] == label, 255, 0).astype(np.uint8)
        stroke_width = max(2.0, line_width(component, thin(component)))
        marks.extend(component_marks(component, (left, top), stroke_width))
    return group_stacked_lines(marks)
