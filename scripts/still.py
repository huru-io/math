"""Draw the still torus: the scene's first frame as SVG, for readers without scripts or WebGL."""
import json
from functools import cache
from math import atan2, cos, pi, sin, sqrt
from pathlib import Path

PLACEMENTS = Path(__file__).resolve().parents[1] / "site/scene/placements.json"
FOCAL, DISTANCE = 11 / 3.5, 11  # shared with site/scene/main.js
OUTER = sqrt(2) + 1


def torus(a, b):
    """Board coordinates in [0, 1) to the stereographic Clifford torus, turned as in main.js."""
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


@cache
def draw():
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
    shapes.sort(key=lambda shape: shape[0])
    return "".join(markup for _, markup in shapes)


if __name__ == "__main__":
    print(draw())
