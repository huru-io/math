import json
import math
import random
import re
import unittest
from itertools import combinations
from html.parser import HTMLParser
from unittest.mock import Mock, patch

import still
from audit import SCRIPT, check_page, check_script
from build import ROOT, SCENE, render, script_name
from still import COLOURINGS, PLACEMENTS, SCENES, draw

ACTS = json.loads(PLACEMENTS.read_text())
CATALOG = json.loads((ROOT / "catalog.json").read_text())
EMPTY = dict(version=1, components=[])


def policy():
    text = (ROOT / "site/default.conf").read_text()
    found = re.findall(r'Content-Security-Policy "([^"]+)" always;', text)
    assert len(found) == 1
    return dict(part.strip().split(" ", 1) for part in found[0].split(";"))


class PlacementTests(unittest.TestCase):
    def test_no_queen_attacks_another(self):
        for act in ACTS:
            rows, n = act["rows"], len(act["rows"])
            self.assertEqual(sorted(rows), list(range(n)))
            for i in range(n):
                for j in range(i):
                    self.assertNotEqual(abs(rows[i] - rows[j]), i - j, (n, i, j))

    def test_only_toroidal_placements_close(self):
        for act in ACTS:
            rows, n = act["rows"], len(act["rows"])
            toroidal = all(len({(r + s * c) % n for c, r in enumerate(rows)}) == n for s in (1, -1))
            self.assertEqual(act["torus"], toroidal, n)
            self.assertLess(act["given"], n)
            self.assertLessEqual(2 * n if not toroidal else n, 32, "line texture is too narrow")

    def test_small_board_matches_the_diagram(self):
        small = next(act["rows"] for act in ACTS if len(act["rows"]) == 8)
        self.assertEqual([8 - r for r in small], [1, 5, 8, 6, 3, 7, 2, 4])
        self.assertIn("rows 1, 5, 8, 6, 3, 7, 2 and 4", (ROOT / "site/cards/queens.svg").read_text())


def single(colour):
    """Triangles with three sides in one colour, counted straight from the definition."""
    return [t for t in combinations(range(6), 3) if len({colour[pair] for pair in combinations(t, 2)}) == 1]


class ColouringTests(unittest.TestCase):
    def test_drawn_colourings_have_exactly_two(self):
        acts = json.loads(COLOURINGS.read_text())
        self.assertEqual(len({str(sorted(map(tuple, act["edges"]))) for act in acts}), len(acts))
        for act in acts:
            colour = {tuple(sorted(edge[:2])): edge[2] for edge in act["edges"]}
            self.assertEqual(len(act["edges"]), 15)
            self.assertEqual(sorted(colour), list(combinations(range(6), 2)))
            self.assertEqual(set(colour.values()), {"red", "blue"})
            found = single(colour)
            self.assertEqual(len(found), 2, found)
            self.assertEqual({colour[t[:2]] for t in found}, {"red"})
            self.assertEqual(sorted(found[0] + found[1]), list(range(6)))

    def test_two_is_the_fewest(self):
        pairs = list(combinations(range(6), 2))
        bit = {pair: 1 << i for i, pair in enumerate(pairs)}
        masks = [sum(bit[pair] for pair in combinations(t, 2)) for t in combinations(range(6), 3)]
        self.assertEqual(min(sum(c & m in (0, m) for m in masks) for c in range(1 << 15)), 2)

    def test_card_figure_shows_the_same(self):
        """Read the lines back from the drawing on the card."""
        text = (ROOT / "site/cards/triangles.svg").read_text()
        dots = [tuple(m) for m in re.findall(r'<circle cx="(\d+)" cy="(\d+)" r="11"/>', text)]
        self.assertEqual(len(set(dots)), 6)
        colour = {}
        for name in ("red", "blue"):
            group = re.search(rf'<g stroke="var\(--{name}\)".*?</g>', text, re.S).group(0)
            for x1, y1, x2, y2 in re.findall(r'<line x1="(\d+)" y1="(\d+)" x2="(\d+)" y2="(\d+)"/>', group):
                pair = tuple(sorted((dots.index((x1, y1)), dots.index((x2, y2)))))
                self.assertNotIn(pair, colour)
                colour[pair] = name
        self.assertEqual(len(colour), 15)
        self.assertEqual(len(single(colour)), 2)

    def test_scene_draws_this_data(self):
        source = (SCENES / "triangles.js").read_text()
        self.assertIn("import colourings from './triangles.json'", source)
        self.assertEqual(draw("triangles").count('class="red"'), 6 * 4)
        self.assertEqual(draw("triangles").count('class="blue"'), 9 * 4)


class SceneTests(unittest.TestCase):
    def setUp(self):
        self.page = render(CATALOG, verify=Mock())

    def test_header(self):
        self.assertEqual(policy(), {
            "default-src": "'none'", "script-src": "'self'", "font-src": "data:", "img-src": "data:",
            "style-src": "'unsafe-inline'", "base-uri": "'none'", "frame-ancestors": "'none'"})

    def test_the_page_is_never_stale(self):
        text = (ROOT / "site/default.conf").read_text()
        # "expires -1" sends Cache-Control: no-cache; add_header here would drop the headers set above.
        self.assertRegex(text, r"location = /index\.html \{\s*expires -1;\s*\}")
        self.assertEqual(text.count("add_header"), 2)

    def test_the_server_does_not_name_its_version(self):
        """Reads the setting only. site/check-image.sh asks the running container."""
        places = [path for path in (ROOT / "site").iterdir() if path.suffix in (".conf", ".sh") or path.name == "Dockerfile"]
        self.assertEqual(len(places), 4)
        found = [value for path in places for value in re.findall(r"server_tokens\s+(\S+?);", path.read_text())]
        self.assertEqual(found, ["off"])
        self.assertIn('grep -qi "nginx/" "$work/missing"', (ROOT / "site/check-image.sh").read_text())

    def test_fingerprint(self):
        name = script_name(SCENE.read_bytes())
        self.assertEqual(SCRIPT.findall(self.page.encode()), [name.encode()])
        self.assertEqual(self.page.count("<script"), 1)
        self.assertNotEqual(name, script_name(SCENE.read_bytes() + b" "))
        served = re.search(r'location ~ "([^"]+)"', (ROOT / "site/default.conf").read_text()).group(1)
        self.assertRegex("/" + name, served)
        self.assertNotRegex("/scene.js", served)
        check_page(self.page.encode(), {"queens", "triangles"}, name)
        for bad in (self.page, self.page.replace(name, "scene.js"), self.page + "<script>x</script>",
                    self.page + f'<script src="{name}" defer fetchpriority="low"></script>'):
            with self.assertRaises(ValueError):
                check_page(bad.encode(), {"queens", "triangles"}, None if bad is self.page else name)

    def test_script(self):
        data = SCENE.read_bytes()
        check_script(data)
        self.assertIn(b"Permission is hereby granted, free of charge", data)
        self.assertNotIn(b"__scene", data)
        for bad in (b"fetch('/x')", b"eval('1')", b'"https://cdn.example.com/a.js"', b'"//cdn.example.com"',
                    b"new Function('')", b"huru-io/secret"):
            with self.assertRaises(ValueError):
                check_script(data + bad)

    def test_fallback(self):
        """Everything a reader needs is in the page before the script runs."""
        without = SCRIPT.sub(b"", self.page.encode()).decode()
        self.assertIn("Eight queens. No shared row, column or diagonal.", without)
        self.assertIn("Six dots, every pair joined. In this picture, exactly two single-colour triangles.", without)
        self.assertEqual(without.count('class="explore"'), 2)
        self.assertIn("<noscript><style>.cards{display:block", without)  # one card below the other
        self.assertIn('<div class="steps" hidden>', without)
        stage = re.search(r'<div class="stage" aria-hidden="true">(.*?)</div>', without, re.S).group(1)
        self.assertGreater(stage.count("<path"), 150)
        self.assertEqual(re.findall(r'<svg class="([^"]+)" data-workshop="(\w+)"', stage), [("still on", "queens"), ("still", "triangles")])
        self.assertRegex(stage, r'<canvas class="scene"></canvas>$')
        self.assertRegex(without, r'<button class="motion" type="button" hidden>')
        self.assertIn(".live .still.on{opacity:0}", without)
        HTMLParser().feed(without)
        for name in ("queens", "triangles", "another"):
            self.assertNotIn("nan", draw(name))

    def test_drawings_are_the_same_on_every_machine(self):
        """Another maths library may round the last digit the other way."""
        def other(function):
            return lambda *x: math.nextafter(function(*x), dice.choice((-4, 4)))

        dice = random.Random(0)
        library = {name: other(getattr(math, name)) for name in ("sin", "cos", "acos", "atan2")}
        for scene in (still.queens, still.triangles, still.plain):
            expected = scene()
            with self.subTest(scene=scene.__name__), patch.multiple(still, **library):
                self.assertTrue(scene() == expected, "the drawing depends on the machine")

    def test_a_workshop_needs_no_scene(self):
        """An entry without a scene, figure or drawing of its own still gets all three."""
        row = dict(CATALOG["components"][0], id="another", title="Another")
        page = render(dict(version=1, components=[row]), verify=Mock())
        self.assertIn('<svg class="still on" data-workshop="another"', page)
        self.assertIn('<svg class="mark" aria-hidden="true"', page)
        main = (ROOT / "site/scene/main.js").read_text()
        self.assertIn("Object.hasOwn(scenes, ids[i]) ? scenes[ids[i]] : plain", main)
        render(EMPTY, verify=Mock())

    def test_motion_is_optional(self):
        css = (ROOT / "site/page.html").read_text()
        self.assertIn("@media(prefers-reduced-motion:reduce){.scene,.still,.dot:before{transition:none}}", css)
        source = (ROOT / "site/scene/main.js").read_text()
        cards = (ROOT / "site/scene/cards.js").read_text()
        self.assertIn("behavior: calm.matches ? 'instant' : 'smooth'", cards)
        self.assertNotIn("setInterval", cards + source)  # cards move only when the reader moves them
        for needed in ("prefers-reduced-motion: reduce", "visibilitychange", "IntersectionObserver",
                       "webglcontextlost", "Math.min(devicePixelRatio || 1, 2)"):
            self.assertIn(needed, source)
