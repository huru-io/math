import json
import re
import unittest
from html.parser import HTMLParser
from unittest.mock import Mock

from audit import SCRIPT, check_page, check_script
from build import ROOT, SCENE, render, script_name
from still import PLACEMENTS, draw

ACTS = json.loads(PLACEMENTS.read_text())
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
        self.assertIn("rows 1, 5, 8, 6, 3, 7, 2 and 4", (ROOT / "site/page.html").read_text())


class SceneTests(unittest.TestCase):
    def setUp(self):
        self.page = render(EMPTY, verify=Mock())

    def test_header(self):
        self.assertEqual(policy(), {
            "default-src": "'none'", "script-src": "'self'", "font-src": "data:", "img-src": "data:",
            "style-src": "'unsafe-inline'", "base-uri": "'none'", "frame-ancestors": "'none'"})

    def test_fingerprint(self):
        name = script_name(SCENE.read_bytes())
        self.assertEqual(SCRIPT.findall(self.page.encode()), [name.encode()])
        self.assertEqual(self.page.count("<script"), 1)
        self.assertNotEqual(name, script_name(SCENE.read_bytes() + b" "))
        served = re.search(r'location ~ "([^"]+)"', (ROOT / "site/default.conf").read_text()).group(1)
        self.assertRegex("/" + name, served)
        self.assertNotRegex("/scene.js", served)
        check_page(self.page.encode(), set(), name)
        for bad in (self.page, self.page.replace(name, "scene.js"), self.page + "<script>x</script>",
                    self.page + f'<script src="{name}" defer fetchpriority="low"></script>'):
            with self.assertRaises(ValueError):
                check_page(bad.encode(), set(), None if bad is self.page else name)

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
        stage = re.search(r'<div class="stage" aria-hidden="true">(.*?)</div>', without, re.S).group(1)
        self.assertGreater(stage.count("<path"), 150)
        self.assertRegex(stage, r'<canvas class="scene"></canvas>$')
        self.assertRegex(without, r'<button class="motion" type="button" hidden>')
        self.assertIn(".live .still{opacity:0}", without)
        HTMLParser().feed(without)
        self.assertNotIn("nan", draw())

    def test_motion_is_optional(self):
        source = (ROOT / "site/scene/main.js").read_text()
        for needed in ("prefers-reduced-motion: reduce", "visibilitychange", "IntersectionObserver",
                       "webglcontextlost", "Math.min(devicePixelRatio || 1, 2)"):
            self.assertIn(needed, source)
