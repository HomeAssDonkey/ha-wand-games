"""Turns pictures of a wand's spell canvas back into the path the wand drew.

The wand integration draws each cast on an 800 x 600 picture: a cyan line that
starts at the center, with a yellow dot at the tip. One pixel is one millimeter
of wand movement. Every picture holds the whole line so far, so only the part
between the last tip and the new one has to be worked out.
"""

import heapq
import io

import numpy as np
from PIL import Image

CENTER = (400, 300)
LINE = 50  # How much more cyan than red a pixel must be to count as line.
TIP_WINDOW = 9  # Size in pixels of the box that finds the yellow dot.
STEP = 2  # The path is followed on a grid this many pixels wide.
MARGIN = 24  # Grid cells to look at around the two tips.
OFF_LINE = 15.0  # Cost of leaving the line, against 1 for staying on it.
OLD_LINE = 2.5  # Cost of following line that was already there.


def _box_sum(mask, size):
    total = np.pad(mask.astype(np.int32), ((size, 0), (size, 0))).cumsum(0).cumsum(1)
    return total[size:, size:] - total[:-size, size:] - total[size:, :-size] + total[:-size, :-size]


def find_tip(pixels, near, reach):
    """Center of the yellow dot, looking only within reach of the last tip."""
    x0, y0 = max(0, near[0] - reach), max(0, near[1] - reach)
    part = pixels[y0 : near[1] + reach, x0 : near[0] + reach]
    red, green, blue = part[..., 0], part[..., 1], part[..., 2]
    # The spell name is written in gold, which has less green than the dot.
    yellow = (red > 225) & (green > 232) & (blue < 120)
    if min(yellow.shape) < TIP_WINDOW:
        return None
    score = _box_sum(yellow, TIP_WINDOW)
    row, column = np.unravel_index(int(score.argmax()), score.shape)
    if score[row, column] < 30:
        return None
    box = yellow[max(0, row - TIP_WINDOW + 1) : row + 1, max(0, column - TIP_WINDOW + 1) : column + 1]
    ys, xs = np.nonzero(box)
    left, top = max(0, column - TIP_WINDOW + 1), max(0, row - TIP_WINDOW + 1)
    return round(float(xs.mean()) + left + x0), round(float(ys.mean()) + top + y0)


def find_line(pixels):
    """Grid of where the cyan line is."""
    line = (pixels[..., 1] + pixels[..., 2]) // 2 - pixels[..., 0] > LINE
    line &= pixels[..., 2] > 90  # Leaves out green and red writing.
    height, width = line.shape[0] // STEP, line.shape[1] // STEP
    return line[: height * STEP, : width * STEP].reshape(height, STEP, width, STEP).any(axis=(1, 3))


def follow(line, old, start, end):
    """Cheapest way along the line from one grid cell to another."""
    height, width = line.shape
    x0, x1 = max(0, min(start[0], end[0]) - MARGIN), min(width, max(start[0], end[0]) + MARGIN)
    y0, y1 = max(0, min(start[1], end[1]) - MARGIN), min(height, max(start[1], end[1]) + MARGIN)
    cost = np.where(line[y0:y1, x0:x1], np.where(old[y0:y1, x0:x1], OLD_LINE, 1.0), OFF_LINE).tolist()
    first, last = (start[0] - x0, start[1] - y0), (end[0] - x0, end[1] - y0)
    width, height = x1 - x0, y1 - y0
    best, came = {first: 0.0}, {}
    heap = [(0.0, first)]
    while heap:
        spent, cell = heapq.heappop(heap)
        if cell == last:
            break
        if spent > best[cell]:
            continue
        x, y = cell
        for dx, dy, length in ((1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.4), (1, -1, 1.4), (-1, 1, 1.4), (-1, -1, 1.4)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < width and 0 <= ny < height:
                total = spent + cost[ny][nx] * length
                if total < best.get((nx, ny), 1e9):
                    best[nx, ny] = total
                    came[nx, ny] = cell
                    heapq.heappush(heap, (total, (nx, ny)))
    path = [last]
    while path[-1] != first:
        path.append(came[path[-1]])
    return [(x + x0, y + y0) for x, y in reversed(path)]


def smooth(points):
    """Takes the stair steps out of a grid path, keeping both ends."""
    if len(points) < 5:
        return points
    line = np.array(points, dtype=float)
    for _ in range(2):
        padded = np.pad(line, ((3, 3), (0, 0)), mode="reflect", reflect_type="odd")
        line = np.stack([padded[i : len(line) + i] for i in range(7)]).mean(0)
    kept = [tuple(line[i]) for i in range(0, len(line) - 1, 4)]
    return [*kept, points[-1]]


class Pen:
    """Follows one cast, from grip to release."""

    def __init__(self):
        self.tip = CENTER
        self.old = None
        self.points = [(0.0, 0.0)]

    def read(self, picture):
        """New points in this picture, in millimeters from where the cast began."""
        image = Image.open(io.BytesIO(picture)).convert("RGB")
        pixels = np.asarray(image).astype(np.int16)
        line = find_line(pixels)
        old = np.zeros_like(line) if self.old is None else self.old
        tip = find_tip(pixels, self.tip, 250) or find_tip(pixels, self.tip, 900)
        self.old = line
        if tip is None or abs(tip[0] - self.tip[0]) + abs(tip[1] - self.tip[1]) < 3:
            return []
        limit = (line.shape[1] - 1, line.shape[0] - 1)
        cells = [tuple(min(v // STEP, most) for v, most in zip(p, limit, strict=True)) for p in (self.tip, tip)]
        path = smooth([(x * STEP, y * STEP) for x, y in follow(line, old, *cells)])
        self.tip = tip
        new = [(round(x - CENTER[0], 1), round(y - CENTER[1], 1)) for x, y in [*path[1:-1], tip]]
        self.points += new
        return new

    def size(self):
        """Longest side of the drawing in millimeters."""
        line = np.array(self.points)
        return float((line.max(0) - line.min(0)).max())
