"""Turns usa.py and michigan.py into map-data.js, the file the game loads.

Usage:  python3 content/build.py

- Projects latitude/longitude to x/y with the Albers projection, the usual
  "curved" look for US maps.
- Works out each route's length and each ticket's value from the distances.
- Draws the outlines from us-states.json and michigan-counties.json (US Census
  shapes, via the us-atlas package, ISC license).
- Stops with an error if a map has a typo, crossing tracks or duplicates.
"""
import hashlib
import heapq
import itertools
import json
import math
from collections import Counter
from pathlib import Path

import michigan
import usa

HERE = Path(__file__).parent
MAPS = {"usa": usa, "michigan": michigan}
COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "black", "white"]


def projector(m):
    """Returns a function that turns (lat, lon) into map (x, y) for map module `m`."""
    a, b = map(math.radians, m.PARALLELS)
    mid, lon0 = m.CENTER
    n = (math.sin(a) + math.sin(b)) / 2
    c = math.cos(a) ** 2 + 2 * n * math.sin(a)

    def rho(phi):
        return math.sqrt(c - 2 * n * math.sin(phi)) / n

    def albers(lat, lon):
        r, theta = rho(math.radians(lat)), n * math.radians(lon - lon0)
        return m.SCALE * r * math.sin(theta), m.SCALE * (r * math.cos(theta) - rho(math.radians(mid)))

    if not m.MAGNIFY:
        return albers

    lat, lon, radius, power = m.MAGNIFY
    cx, cy = albers(lat, lon)

    def magnified(lat, lon):
        """Like holding a magnifying glass over one spot: crowded cities get room, far ones don't move."""
        x, y = albers(lat, lon)
        d = math.hypot(x - cx, y - cy) / radius
        if d == 0 or d >= 1:
            return x, y
        grow = (power + 1) / (power * d + 1)
        return cx + (x - cx) * grow, cy + (y - cy) * grow

    return magnified


def load_outlines(m, project):
    """Decode the TopoJSON: neighbors share border lines ("arcs"), stored as small steps."""
    topo = json.loads((HERE / m.OUTLINE[0]).read_text())
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        points = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            points.append(project(y * sy + ty, x * sx + tx))
        arcs.append(points)

    top = project(m.NORTH_EDGE, m.CENTER[1])[1] if m.NORTH_EDGE < 90 else -math.inf
    rings, uses = [], Counter()
    for state in topo["objects"][m.OUTLINE[1]]["geometries"]:
        if state["id"] in m.SKIP:
            continue
        polygons = state["arcs"] if state["type"] == "MultiPolygon" else [state["arcs"]]
        for ring in itertools.chain.from_iterable(polygons):
            points = []
            for i in ring:
                uses[i if i >= 0 else ~i] += 1
                points += arcs[i] if i >= 0 else arcs[~i][::-1]
            if min(y for _, y in points) > top:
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


def build(m):
    project = projector(m)
    rings, borders = load_outlines(m, project)
    xs, ys = zip(*itertools.chain.from_iterable(rings))
    left, right, edge = m.MARGINS
    shift = (left - min(xs), edge - min(ys))
    width, height = max(xs) - min(xs) + left + right, max(ys) - min(ys) + 2 * edge

    spots = {}
    for code, (name, lat, lon, label, *nudge) in m.CITIES.items():
        x, y = project(lat, lon)
        dx, dy = nudge or (0, 0)
        spots[code] = (x + shift[0] + dx, y + shift[1] + dy)

    routes, graph, cars = [], {c: [] for c in m.CITIES}, Counter()
    for a, b, colors in m.ROUTES:
        length = max(1, min(6, round(math.dist(spots[a], spots[b]) / m.UNITS_PER_CAR)))
        colors = colors.split()
        graph[a].append((b, length))
        graph[b].append((a, length))
        for lane, color in enumerate(colors):
            assert color in COLORS + ["any"], f"unknown color {color} on {a}-{b}"
            cars[color] += length
            routes.append({"id": len(routes), "a": a, "b": b, "len": length, "color": color,
                           "lane": lane, "lanes": len(colors)})
    pairs = [frozenset(r[:2]) for r in m.ROUTES]
    assert len(set(pairs)) == len(pairs), "the same route is listed twice"
    for (a, b, _), (c, d, _) in itertools.combinations(m.ROUTES, 2):
        if len({a, b, c, d}) == 4:
            assert not crosses(*(spots[k] for k in (a, b, c, d))), f"{a}-{b} crosses {c}-{d}"

    tickets = []
    for i, pair in enumerate(m.TICKETS):
        a, b = pair.split("-")
        assert frozenset((a, b)) not in pairs, f"ticket {pair} is a single route"
        tickets.append({"id": i, "a": a, "b": b, "value": shortest(graph, a, b)})
    assert len({frozenset((t["a"], t["b"])) for t in tickets}) == len(tickets), "duplicate ticket"

    # Changes whenever routes or tickets do, so the game won't resume a save from an older map.
    rev = hashlib.sha1(json.dumps([routes, tickets]).encode()).hexdigest()[:8]
    data = {
        "rev": rev,
        "name": m.NAME, "width": round(width), "height": round(height),
        "cities": {c: {"name": m.CITIES[c][0], "x": round(x, 1), "y": round(y, 1), "label": m.CITIES[c][3]}
                   for c, (x, y) in spots.items()},
        "routes": routes,
        "tickets": tickets,
        "land": svg_path(rings, shift, closed=True),
        "borders": svg_path(borders, shift, closed=False),
    }
    print(f"{m.NAME}: {len(m.CITIES)} cities, {len(m.ROUTES)} routes ({len(routes)} tracks), {len(tickets)} tickets,"
          f" map {data['width']} x {data['height']}")
    print("  cars of track per color:", dict(cars))
    print("  route lengths:", dict(sorted(Counter(r["len"] for r in routes).items())))
    print("  ticket values:", sorted(t["value"] for t in tickets))
    return data


def main():
    maps = {key: build(m) for key, m in MAPS.items()}
    (HERE.parent / "map-data.js").write_text(
        "// Made by content/build.py from usa.py and michigan.py. Edit those files, not this one.\n"
        f"const BOARDS = {json.dumps(maps, separators=(',', ':'))};\n"
        "// BOARD is the map in play. useBoard('michigan') swaps in another one.\n"
        "const BOARD = {};\n"
        "const useBoard = (key) => Object.assign(BOARD, BOARDS[key]);\n"
        "useBoard('usa');\n"
        "if (typeof module !== 'undefined') module.exports = { BOARD, BOARDS, useBoard };\n")


if __name__ == "__main__":
    main()
