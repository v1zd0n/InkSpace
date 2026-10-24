"""Step 3: a skeleton one pixel wide becomes polylines, one for each line that was drawn."""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass
from itertools import combinations

import numpy as np

Pixel = tuple[int, int]
"""(row, column) of a skeleton pixel."""
Point = tuple[float, float]
"""(x, y) in pixels."""

#: The eight neighbours of a pixel, clockwise from the top-left, as (row, column) steps.
OFFSETS = ((-1, -1), (-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1))


@dataclass
class Path:
    """A piece of skeleton from a node to a node; a node is a junction or a free end."""

    points: list[Point]
    #: The junction at the first point, or None for a free end.
    start: int | None = None
    #: The junction at the last point, or None for a free end.
    end: int | None = None
    closed: bool = False

    @property
    def length(self) -> float:
        return polyline_length(self.points)


def polyline_length(points: list[Point]) -> float:
    return sum(math.dist(a, b) for a, b in zip(points, points[1:]))


class _Graph:
    """The skeleton's pixels and who touches whom."""

    def __init__(self, skeleton: np.ndarray) -> None:
        rows, columns = np.nonzero(skeleton)
        self.pixels: set[Pixel] = set(zip(rows.tolist(), columns.tolist()))
        self.neighbours: dict[Pixel, list[Pixel]] = {
            pixel: [
                (pixel[0] + dr, pixel[1] + dc)
                for dr, dc in OFFSETS
                if (pixel[0] + dr, pixel[1] + dc) in self.pixels
            ]
            for pixel in self.pixels
        }


def _ring(radius: int) -> list[tuple[int, int]]:
    """The (row, column) steps to the square ring `radius` pixels around a pixel, in order round."""
    top = [(-radius, dc) for dc in range(-radius, radius)]
    right = [(dr, radius) for dr in range(-radius, radius)]
    bottom = [(radius, dc) for dc in range(radius, -radius, -1)]
    left = [(dr, -radius) for dr in range(radius, -radius, -1)]
    return top + right + bottom + left


def branches(skeleton: np.ndarray, radius: int) -> np.ndarray:
    """For every skeleton pixel, how many lines cross the ring `radius` pixels around it.

    2 along a line, 1 at its end, 3 or more near a junction. Counting at a distance works where
    thinning leaves a crossing two pixels thick, where the eight neighbours cannot tell.
    """
    on = skeleton > 0
    height, width = on.shape
    padded = np.pad(on, radius)
    ring = [
        padded[radius + dr : radius + dr + height, radius + dc : radius + dc + width]
        for dr, dc in _ring(radius)
    ]
    count = np.zeros(on.shape, dtype=np.int32)
    for index, cell in enumerate(ring):
        count += ~cell & ring[(index + 1) % len(ring)]
    return np.where(on, count, 0)


def trace(skeleton: np.ndarray, radius: int = 2) -> tuple[list[Path], list[Point]]:
    """The skeleton's pieces between junctions and free ends, and the junctions' centres.

    A junction is the skeleton near where three or more lines meet: where three or more lines
    cross the ring `radius` pixels around a pixel (see `branches`). Each piece
    starts at a junction or a free end and follows its pixels onwards until it reaches a junction or
    ends. A closed line without
    junctions becomes one closed piece.
    """
    graph = _Graph(skeleton)
    rows, columns = np.nonzero(branches(skeleton, radius) >= 3)
    core = set(zip(rows.tolist(), columns.tolist()))
    junction_of: dict[Pixel, int] = {}
    centres: list[Point] = []
    for pixel in sorted(core):
        if pixel in junction_of:
            continue
        number = len(centres)
        members, queue = [], [pixel]
        junction_of[pixel] = number
        while queue:
            current = queue.pop()
            members.append(current)
            for neighbour in graph.neighbours[current]:
                if neighbour not in junction_of and neighbour in core:
                    junction_of[neighbour] = number
                    queue.append(neighbour)
        centres.append(
            (
                sum(column for _, column in members) / len(members),
                sum(row for row, _ in members) / len(members),
            )
        )

    visited: set[Pixel] = set()

    def follow(first: Pixel, start: int | None) -> Path:
        pixels = [first]
        visited.add(first)
        current = first
        # Where the piece comes from: its junction, else its first pixel.
        origin = (centres[start][1], centres[start][0]) if start is not None else first
        while True:
            options = [
                pixel
                for pixel in graph.neighbours[current]
                if pixel not in visited and pixel not in junction_of
            ]
            if not options:
                break
            # Onwards: the step that leads farthest from where the piece was three steps ago, so
            # it follows the line where thinning left it two pixels thick instead of turning.
            anchor = pixels[-4] if len(pixels) >= 4 else origin
            current = max(
                options,
                key=lambda pixel: (pixel[0] - anchor[0]) ** 2 + (pixel[1] - anchor[1]) ** 2,
            )
            visited.add(current)
            pixels.append(current)
        joints = {junction_of[pixel] for pixel in graph.neighbours[current] if pixel in junction_of}
        # A piece that has only just left its junction does not end in it again.
        if start is not None and len(pixels) <= 2:
            joints.discard(start)
        end = min(joints) if joints else None
        points: list[Point] = [(float(column), float(row)) for row, column in pixels]
        if start is not None:
            points.insert(0, centres[start])
        if end is not None:
            points.append(centres[end])
        return Path(points, start, end)

    paths: list[Path] = []
    # From every junction, along every way out of it.
    for pixel in sorted(junction_of):
        for neighbour in graph.neighbours[pixel]:
            if neighbour not in junction_of and neighbour not in visited:
                paths.append(follow(neighbour, junction_of[pixel]))
    # Lines without junctions, from one free end to the other.
    for pixel in sorted(graph.pixels):
        if pixel not in visited and pixel not in junction_of and len(graph.neighbours[pixel]) <= 1:
            paths.append(follow(pixel, None))
    # What is left are closed lines without junctions.
    for pixel in sorted(graph.pixels):
        if pixel in visited or pixel in junction_of:
            continue
        path = follow(pixel, None)
        if len(path.points) > 2 and math.dist(path.points[0], path.points[-1]) <= 1.5:
            path.points.append(path.points[0])
            path.closed = True
        paths.append(path)
    return paths, centres


def prune_spurs(paths: list[Path], min_length: float, spur_length: float = 0.0) -> list[Path]:
    """Without the short branches that thinning leaves at corners, tips and line ends.

    A piece with a free end is dropped when it is shorter than `min_length`, or shorter than
    `spur_length` where it leaves a junction of three or more pieces (a thick pen leaves such a
    branch at the tip of a sharp turn). A piece with two free ends shorter than `min_length` is
    a speck. Closed pieces stay.
    """
    meeting: dict[int, int] = defaultdict(int)
    for path in paths:
        for junction in (path.start, path.end):
            if junction is not None:
                meeting[junction] += 1
    kept = []
    for path in paths:
        free_ends = (path.start is None) + (path.end is None)
        junction = path.end if path.start is None else path.start
        if not path.closed and free_ends == 2 and path.length < min_length:
            continue
        if not path.closed and free_ends == 1:
            longest = spur_length if meeting[junction] >= 3 else 0.0
            if path.length < max(min_length, longest):
                continue
        kept.append(path)
    return kept


def merge_close_junctions(
    paths: list[Path], centres: list[Point], max_length: float
) -> tuple[list[Path], list[Point]]:
    """Junctions joined by a piece no longer than `max_length` become one junction.

    Thinning turns the crossing of two lines into two forks a few pixels apart; as one junction
    with four ways out, the two lines can go straight through it.
    """
    parent = list(range(len(centres)))

    def root(number: int) -> int:
        while parent[number] != number:
            parent[number] = parent[parent[number]]
            number = parent[number]
        return number

    kept = []
    for path in paths:
        bridge = path.start is not None and path.end is not None and path.start != path.end
        if bridge and path.length <= max_length:
            parent[root(path.start)] = root(path.end)  # type: ignore[arg-type]
        else:
            kept.append(path)

    groups: dict[int, list[int]] = defaultdict(list)
    for number in range(len(centres)):
        groups[root(number)].append(number)
    renumber: dict[int, int] = {}
    merged: list[Point] = []
    for group_root, members in sorted(groups.items()):
        renumber[group_root] = len(merged)
        merged.append(
            (
                sum(centres[m][0] for m in members) / len(members),
                sum(centres[m][1] for m in members) / len(members),
            )
        )
    for path in kept:
        if path.start is not None:
            path.start = renumber[root(path.start)]
            path.points[0] = merged[path.start]
        if path.end is not None:
            path.end = renumber[root(path.end)]
            path.points[-1] = merged[path.end]
    return kept, merged


def _direction(path: Path, at_start: bool, centre: Point, reach: float = 10.0) -> Point:
    """Which way a piece leaves a junction: towards its point `reach` pixels along it."""
    points = path.points if at_start else path.points[::-1]
    target, travelled = points[-1], 0.0
    for before, point in zip(points, points[1:]):
        travelled += math.dist(before, point)
        if travelled >= reach:
            target = point
            break
    dx, dy = target[0] - centre[0], target[1] - centre[1]
    norm = math.hypot(dx, dy)
    return (dx / norm, dy / norm) if norm else (0.0, 0.0)


End = tuple[int, bool]
"""A piece's end: (index of the piece, True for its start)."""


def join_paths(
    paths: list[Path],
    centres: list[Point],
    max_turn: float = 35.0,
    snap: float = 0.0,
    reach: float = 10.0,
) -> list[tuple[list[Point], bool]]:
    """The lines that were drawn: pieces joined where a line goes on through a junction.

    At a junction with two pieces left (after pruning) they are one bent line. With more, the
    pieces that go on most straight – turning by at most `max_turn` degrees, measured `reach`
    pixels along each piece (farther for a shaky line) – are joined in pairs, so the two lines of
    an X cross each other instead of turning at the crossing. Ends at most `snap` apart are joined
    too, where nothing else meets them: thinning a thick pen sometimes breaks a line at a sharp
    turn. Returns each line's points and whether it is closed.
    """
    ends_at: dict[int, list[End]] = defaultdict(list)
    for index, path in enumerate(paths):
        if path.start is not None:
            ends_at[path.start].append((index, True))
        if path.end is not None:
            ends_at[path.end].append((index, False))

    links: dict[End, End] = {}
    limit = -math.cos(math.radians(max_turn))
    for junction, ends in sorted(ends_at.items()):
        if len(ends) == 2:
            first, second = ends
            links[first], links[second] = second, first
            continue
        directions = {
            end: _direction(paths[end[0]], end[1], centres[junction], reach) for end in ends
        }
        pairs = sorted(
            (
                directions[a][0] * directions[b][0] + directions[a][1] * directions[b][1],
                a,
                b,
            )
            for a, b in combinations(ends, 2)
            if a[0] != b[0]
        )
        taken: set[End] = set()
        for straightness, a, b in pairs:
            if straightness > limit:
                break
            if a in taken or b in taken:
                continue
            links[a], links[b] = b, a
            taken.update((a, b))

    # Ends that nothing else meets – free ends, and ends alone at a junction whose other
    # pieces were pruned – close together, nearest first.
    alone = {junction for junction, ends in ends_at.items() if len(ends) == 1}
    free = [
        (index, at_start, path.points[0] if at_start else path.points[-1])
        for index, path in enumerate(paths)
        if not path.closed
        for at_start in (True, False)
        if (path.start if at_start else path.end) in (None, *alone)
    ]
    gaps = sorted(
        (math.dist(a[2], b[2]), (a[0], a[1]), (b[0], b[1]))
        for a, b in combinations(free, 2)
        if a[0] != b[0]
    )
    for distance, a, b in gaps:
        if distance > snap:
            break
        if a not in links and b not in links:
            links[a], links[b] = b, a

    used: set[int] = set()
    lines: list[tuple[list[Point], bool]] = []

    def walk(index: int, forward: bool) -> tuple[list[Point], bool]:
        first, points = index, []
        while True:
            used.add(index)
            sequence = paths[index].points if forward else paths[index].points[::-1]
            # Pieces joined at a junction share its centre; pieces joined across a gap do not.
            points.extend(sequence[1:] if points and sequence[0] == points[-1] else sequence)
            following = links.get((index, not forward))
            if following is None:
                return points, paths[index].closed
            if following[0] in used:
                return points, following[0] == first
            index, forward = following[0], following[1]

    for index in range(len(paths)):
        if index in used:
            continue
        if (index, True) not in links:
            lines.append(walk(index, True))
        elif (index, False) not in links:
            lines.append(walk(index, False))
    # Pieces joined all the way round: closed lines.
    for index in range(len(paths)):
        if index not in used:
            lines.append(walk(index, True))
    return lines
