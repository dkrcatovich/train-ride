"""Turns board.py into map-data.js, the file the game loads.

Usage:  python3 content/build.py

- Projects latitude/longitude to x/y with the Albers projection, the usual
  "curved" look for US maps.
- Works out each route's length and each ticket's value from the distances.
- Draws the state outlines from us-states.json (US Census shapes, via the
  us-atlas package, ISC license).
- Stops with an error if the board has a typo, crossing tracks or duplicates.
"""
import heapq
import itertools
import json
import math
from collections import Counter
from pathlib import Path

from board import CITIES, ROUTES, TICKETS

HERE = Path(__file__).parent
COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "black", "white"]
SCALE = 1290          # bigger = bigger map
UNITS_PER_CAR = 37    # map units covered by one train car
MARGIN = 28
LEFT_MARGIN = 90      # room for the San Francisco label
SKIP_STATES = {"02", "15", "60", "66", "69", "72", "78"}  # Alaska, Hawaii, territories


def project(lat, lon):
    """Albers equal-area conic projection centered on the lower 48."""
    a, b, mid = map(math.radians, (29.5, 45.5, 37.5))
    n = (math.sin(a) + math.sin(b)) / 2
    c = math.cos(a) ** 2 + 2 * n * math.sin(a)

    def rho(phi):
        return math.sqrt(c - 2 * n * math.sin(phi)) / n

    r, theta = rho(math.radians(lat)), n * math.radians(lon + 96)
    return SCALE * r * math.sin(theta), SCALE * (r * math.cos(theta) - rho(mid))


def load_outlines():
    """Decode the TopoJSON: states share border lines ("arcs"), stored as small steps."""
    topo = json.loads((HERE / "us-states.json").read_text())
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        points = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            points.append(project(y * sy + ty, x * sx + tx))
        arcs.append(points)

    rings, uses = [], Counter()
    for state in topo["objects"]["states"]["geometries"]:
        if state["id"] in SKIP_STATES:
            continue
        polygons = state["arcs"] if state["type"] == "MultiPolygon" else [state["arcs"]]
        for ring in itertools.chain.from_iterable(polygons):
            points = []
            for i in ring:
                uses[i if i >= 0 else ~i] += 1
                points += arcs[i] if i >= 0 else arcs[~i][::-1]
            rings.append(points)
    # A border used by two states is inland; used once, it is coast or a foreign border.
    borders = [arcs[i] for i, count in uses.items() if count == 2]
    return rings, borders


def thin(points, gap=1.6):
    """Drop points that are too close together to see."""
    kept = [points[0]]
    for p in points[1:]:
        if math.dist(p, kept[-1]) >= gap:
            kept.append(p)
    if kept[-1] != points[-1]:
        kept.append(points[-1])
    return kept


def svg_path(lines, shift, closed):
    out = []
    for line in lines:
        line = thin(line)
        if closed and (len(line) < 4 or max(math.dist(line[0], p) for p in line) < 5):
            continue  # specks of islands
        pts = " ".join(f"{x + shift[0]:.1f},{y + shift[1]:.1f}" for x, y in line)
        out.append(f"M{pts}{'Z' if closed else ''}")
    return "".join(out)


def crosses(p, q, r, s):
    def side(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    return side(p, q, r) * side(p, q, s) < 0 and side(r, s, p) * side(r, s, q) < 0


def shortest(graph, start, goal):
    """Dijkstra: fewest train cars from start to goal."""
    queue, done = [(0, start)], set()
    while queue:
        dist, city = heapq.heappop(queue)
        if city == goal:
            return dist
        if city not in done:
            done.add(city)
            for other, length in graph[city]:
                heapq.heappush(queue, (dist + length, other))
    raise ValueError(f"no path {start}-{goal}")


def main():
    rings, borders = load_outlines()
    xs, ys = zip(*itertools.chain.from_iterable(rings))
    shift = (LEFT_MARGIN - min(xs), MARGIN - min(ys))
    width, height = max(xs) - min(xs) + LEFT_MARGIN + MARGIN, max(ys) - min(ys) + 2 * MARGIN

    spots = {}
    for code, (name, lat, lon, label) in CITIES.items():
        x, y = project(lat, lon)
        spots[code] = (x + shift[0], y + shift[1])

    routes, graph, cars = [], {c: [] for c in CITIES}, Counter()
    for a, b, colors in ROUTES:
        length = max(1, min(6, round(math.dist(spots[a], spots[b]) / UNITS_PER_CAR)))
        colors = colors.split()
        graph[a].append((b, length))
        graph[b].append((a, length))
        for lane, color in enumerate(colors):
            assert color in COLORS + ["any"], f"unknown color {color} on {a}-{b}"
            cars[color] += length
            routes.append({"id": len(routes), "a": a, "b": b, "len": length, "color": color,
                           "lane": lane, "lanes": len(colors)})
    pairs = [frozenset(r[:2]) for r in ROUTES]
    assert len(set(pairs)) == len(pairs), "the same route is listed twice"
    for (a, b, _), (c, d, _) in itertools.combinations(ROUTES, 2):
        if len({a, b, c, d}) == 4:
            assert not crosses(*(spots[k] for k in (a, b, c, d))), f"{a}-{b} crosses {c}-{d}"

    tickets = []
    for i, pair in enumerate(TICKETS):
        a, b = pair.split("-")
        assert frozenset((a, b)) not in pairs, f"ticket {pair} is a single route"
        tickets.append({"id": i, "a": a, "b": b, "value": shortest(graph, a, b)})
    assert len({frozenset((t["a"], t["b"])) for t in tickets}) == len(tickets), "duplicate ticket"

    data = {
        "width": round(width), "height": round(height),
        "cities": {c: {"name": CITIES[c][0], "x": round(x, 1), "y": round(y, 1), "label": CITIES[c][3]}
                   for c, (x, y) in spots.items()},
        "routes": routes,
        "tickets": tickets,
        "land": svg_path(rings, shift, closed=True),
        "borders": svg_path(borders, shift, closed=False),
    }
    (HERE.parent / "map-data.js").write_text(
        "// Made by content/build.py from content/board.py. Edit that file, not this one.\n"
        f"const BOARD = {json.dumps(data, separators=(',', ':'))};\n"
        "if (typeof module !== 'undefined') module.exports = BOARD;\n")

    print(f"{len(CITIES)} cities, {len(ROUTES)} routes ({len(routes)} tracks), {len(tickets)} tickets")
    print("cars of track per color:", dict(cars))
    print("ticket values:", sorted(t["value"] for t in tickets))
    print(f"map {data['width']} x {data['height']}")


if __name__ == "__main__":
    main()
