"""Draw each scene's first frame as SVG, for readers without scripts or WebGL."""
import json
from functools import cache
from math import acos, atan2, cos, pi, sin, sqrt
from pathlib import Path

SCENES = Path(__file__).resolve().parents[1] / "site/scene/scenes"
PLACEMENTS, COLOURINGS = SCENES / "queens.json", SCENES / "triangles.json"
FOCAL, DISTANCE = 11 / 3.5, 11  # shared with site/scene/main.js
OUTER = sqrt(2) + 1


def torus(a, b):
    """Board coordinates in [0, 1) to the stereographic Clifford torus, turned as in queens.js."""
    u, v = 2 * pi * (a - .5), 2 * pi * (b - .5)
    tube = 2 * atan2(OUTER * sin(v / 2), cos(v / 2))
    ring = sqrt(2) + cos(tube)
    x, y, z = ring * sin(u), sin(tube), ring * cos(u)
    y, z = y * cos(.88) - z * sin(.88), y * sin(.88) + z * cos(.88)
    return x * cos(-.3) - y * sin(-.3), x * sin(-.3) + y * cos(-.3), z


def flat(point):
    scale = FOCAL / (DISTANCE - point[2])
    return 500 + 500 * scale * point[0], 500 - 500 * scale * point[1]


def path(points):
    return "M" + "L".join(f"{x:.0f} {y:.0f}" for x, y in points)


def stack(shapes):
    """Markup from back to front. Machines differ in the last digits of a depth, so equal ones keep their drawing order."""
    return "".join(markup for _, markup in sorted(shapes, key=lambda shape: round(shape[0], 9)))


def faces(a, b):
    p, q, s = (flat(torus(a + i, b + j)) for i, j in ((0, 0), (1e-3, 0), (0, 1e-3)))
    return (q[0] - p[0]) * (s[1] - p[1]) < (s[0] - p[0]) * (q[1] - p[1])


def queen(a, b, n):
    """A queen standing on the surface: outline, foot and crown, so it reads from any side."""
    e = 1e-3
    p, q, s = torus(a, b), torus(a + e, b), torus(a, b + e)
    da, db = [(j - i) / e for i, j in zip(p, q)], [(j - i) / e for i, j in zip(p, s)]
    normal = [da[1]*db[2] - da[2]*db[1], da[2]*db[0] - da[0]*db[2], da[0]*db[1] - da[1]*db[0]]
    length = sqrt(sum(i * i for i in normal))
    size = length ** .36 * 1.55 / n  # as in the queen shader
    x, y = flat(p)
    tip = flat([i + j / length * size for i, j in zip(p, normal)])
    ux, uy = tip[0] - x, tip[1] - y
    scale = size * 500 * FOCAL / (DISTANCE - p[2])
    long = sqrt(ux * ux + uy * uy)
    wide = scale / long
    left = [(0, .33), (.1, .29), (.22, .18), (.55, .12), (.64, .19), (.7, .13), (.93, .24), (1, .08)]
    sides = left + [(h, -w) for h, w in reversed(left)]
    outline = path([(x + ux*h - uy*w*wide, y + uy*h + ux*w*wide) for h, w in sides]) + "Z"
    if long > .6 * scale:
        return f'<path class="q" d="{outline}"/>'
    return (f'<circle class="q" cx="{x:.0f}" cy="{y:.0f}" r="{.33 * scale:.0f}"/><path class="q" d="{outline}"/>'
            f'<circle class="q r" cx="{tip[0]:.0f}" cy="{tip[1]:.0f}" r="{.26 * scale:.0f}"/>')


def queens():
    rows = json.loads(PLACEMENTS.read_text())[0]["rows"]
    n = len(rows)
    shapes = []
    for c in range(n):
        for r in range(n):
            facing = [faces((c + i / 2) / n, (r + j / 2) / n) for i in range(3) for j in range(3)]
            shade = "ab"[(c + r) % 2]
            parts = 1 if all(facing) else 6  # cut squares finely where the surface turns away
            for i in range(parts if any(facing) else 0):
                for j in range(parts):
                    x, y, w = c + i / parts, r + j / parts, 1 / parts
                    if parts > 1 and not faces((x + w / 2) / n, (y + w / 2) / n):
                        continue
                    k = 3 if parts == 1 else 1
                    ring = [(x + w * m / k, y) for m in range(k)] + [(x + w, y + w * m / k) for m in range(k)]
                    ring += [(x + w - w * m / k, y + w) for m in range(k)] + [(x, y + w - w * m / k) for m in range(k)]
                    depth = torus((x + w / 2) / n, (y + w / 2) / n)[2]
                    edge = "" if parts == 1 else " e"
                    shapes.append((depth, f'<path class="{shade}{edge}" d="{path([flat(torus(a / n, b / n)) for a, b in ring])}Z"/>'))
            if rows[c] != r:
                continue
            for slope in (1, -1):  # its two circles, as far as they are in view
                for k in range(-n, n):
                    ends = [((c + .5 + (k + j / 2) / 2) / n, (r + .5 + slope * (k + j / 2) / 2) / n) for j in range(3)]
                    if all(faces(*end) for end in ends):
                        line = path([flat(torus(a, b)) for a, b in ends])
                        shapes.append((torus(*ends[1])[2] + .3, f'<path class="l" d="{line}"/>'))
            if faces((c + .5) / n, (r + .5) / n):
                shapes.append((torus((c + .5) / n, (r + .5) / n)[2] + 1, queen((c + .5) / n, (r + .5) / n, n)))
    return stack(shapes)


def turn(point, x, y, z):
    """Euler angles in the order XYZ, as three.js applies them."""
    a, b, c = point
    a, b = a * cos(z) - b * sin(z), a * sin(z) + b * cos(z)
    a, c = a * cos(y) + c * sin(y), c * cos(y) - a * sin(y)
    return a, b * cos(x) - c * sin(x), b * sin(x) + c * cos(x)


def single(edges):
    """Every triple of dots whose three edges share a colour."""
    colour = {frozenset(edge[:2]): edge[2] for edge in edges}
    return [(a, b, c) for a in range(6) for b in range(a) for c in range(b)
            if len({colour[frozenset(pair)] for pair in ((a, b), (b, c), (a, c))}) == 1]


def triangles():
    """The two red triangles linked in space, with constants and angles from triangles.js."""
    edges = json.loads(COLOURINGS.read_text())[0]["edges"]
    ring, apart, bend, spin = 2.45, .95, .25, 2 * pi * .1036
    nodes = {}
    for k, group in enumerate(sorted(sorted(g) for g in single(edges))):
        for i, dot in enumerate(group):
            x, y = ring * cos(spin + 2 * pi * i / 3), ring * sin(spin + 2 * pi * i / 3)
            nodes[dot] = (apart + x, 0, y) if k else (x - apart, y, 0)

    def place(p):
        x, y, z = turn(turn(p, .137, -.188, 0), .80, -.28, .62)
        return x, y, z - 2

    def rod(p, q, t):
        lifted = []
        for point in (p, q):
            x = [i * bend for i in point]
            s = sum(i * i for i in x)
            lifted.append([2 * i / (s + 1) for i in x] + [(s - 1) / (s + 1)])
        w = acos(sum(i * j for i, j in zip(*lifted)))
        x = [(sin((1 - t) * w) * i + sin(t * w) * j) / sin(w) for i, j in zip(*lifted)]
        return place([i / (1 - x[3]) / bend for i in x[:3]])

    shapes, parts = [], 12
    for k, group in enumerate(sorted(sorted(g) for g in single(edges))):
        outline = [rod(nodes[group[i]], nodes[group[(i + 1) % 3]], j / 8) for i in range(3) for j in range(8)]
        shapes.append((-9, f'<path class="pane{" lit" if k else ""}" d="{path(map(flat, outline))}Z"/>'))
    for a, b, colour in edges:
        curve = [rod(nodes[a], nodes[b], j / parts) for j in range(parts + 1)]
        for i in range(0, parts, 3):
            shapes.append((curve[i + 1][2], f'<path class="{colour}" d="{path(map(flat, curve[i:i + 4]))}"/>'))
    for point in map(place, nodes.values()):
        x, y = flat(point)
        shapes.append((point[2] + .9, f'<circle class="q" cx="{x:.0f}" cy="{y:.0f}" r="{.25 * 500 * FOCAL / (DISTANCE - point[2]):.0f}"/>'))
    return stack(shapes)


def plain():
    """Beads on a torus, for a workshop without a scene of its own."""
    shapes = []
    for i in range(20):
        for j in range(20):
            a, b = pi * i / 10, pi * j / 10
            r = sqrt(2) - cos(b)
            point = turn([1.05 * cos(a) / r, 1.05 * sin(a) / r, 1.05 * sin(b) / r], -.85, .3, 0)
            x, y = flat(point)
            shapes.append((point[2], f'<circle class="q" cx="{x:.0f}" cy="{y:.0f}" r="{(.045 + .025 / r) * 500 * FOCAL / (DISTANCE - point[2]):.0f}"/>'))
    return stack(shapes)


@cache
def draw(workshop):
    return {"queens": queens, "triangles": triangles}.get(workshop, plain)()


if __name__ == "__main__":
    print(draw("queens"))
