import json
import subprocess
import unittest
from itertools import combinations
from unittest.mock import Mock

from build import ROOT, SCENE, render

CATALOG = json.loads((ROOT / "catalog.json").read_text())
# Runs the page's own functions. Bit i of a colouring says whether line i is red.
ASK = """
const {LINES, START, single, nearest} = await import(process.argv[1]);
const found = c => single(LINES.map((_, i) => Boolean(c >> i & 1)));
const start = START.reduce((sum, red, i) => sum + (red << i), 0);
console.log(JSON.stringify({
  lines: LINES, start, triangles: found(start),
  counts: Array.from({length: 1 << LINES.length}, (_, c) => found(c).length),
  picked: Array.from({length: 266}, (_, y) => Array.from({length: 283}, (_, x) => nearest(x, y))),
}));
"""


class PuzzleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        module = (ROOT / "site/scene/puzzle.js").as_uri()
        cls.page = json.loads(subprocess.run(["node", "--input-type=module", "-e", ASK, module],
                                             check=True, capture_output=True, text=True).stdout)
        cls.lines = [tuple(line) for line in cls.page["lines"]]

    def test_every_colouring(self):
        """All 2^15 colourings, against a count of our own from the definition."""
        self.assertEqual(sorted(self.lines), list(combinations(range(6), 2)))
        bit = {line: 1 << i for i, line in enumerate(self.lines)}
        masks = [sum(bit[pair] for pair in combinations(t, 2)) for t in combinations(range(6), 3)]
        counts = self.page["counts"]
        self.assertEqual(len(counts), 1 << 15)
        self.assertEqual(counts, [sum(c & m in (0, m) for m in masks) for c in range(1 << 15)])
        self.assertEqual(min(counts), 2)

    def test_start(self):
        start, counts = self.page["start"], self.page["counts"]
        self.assertEqual(counts[start], 6)
        self.assertEqual(len(self.page["triangles"]), 6)
        steps = min(bin(start ^ c).count("1") for c, count in enumerate(counts) if count == 2)
        self.assertEqual(steps, 4)

    def test_every_line_can_be_picked(self):
        picked = [i for row in self.page["picked"] for i in row]
        for i in range(15):
            self.assertGreater(picked.count(i), 800, self.lines[i])

    def test_page(self):
        page = render(CATALOG, verify=Mock())
        self.assertEqual(page.count("<dialog"), 1)
        card = page.split('id="workshop-triangles"')[1].split("</li>")[0]
        self.assertRegex(card, r'<button class="pill try" type="button" aria-haspopup="dialog" hidden>Try it</button>')
        self.assertEqual(page.count('class="pill try"'), 1)
        self.assertRegex(page, r"<noscript><style>[^/]*\.try\[hidden\]\{display:none\}")
        self.assertIn('role="status"', page.split("<dialog")[1].split("</dialog>")[0])
        self.assertIn(b"Two is the least possible, so nobody gets below it. Lean checked the proof.", SCENE.read_bytes())

    def test_only_with_a_checked_result(self):
        row = next(row for row in CATALOG["components"] if row["id"] == "triangles")
        draft = {key: row[key] for key in ("id", "title", "summary", "kind", "contribution")}
        page = render(dict(version=1, components=[dict(draft, status="draft", approved=False)]), private=True)
        self.assertNotIn("<dialog", page)
        self.assertNotIn('class="pill try"', page)


if __name__ == "__main__":
    unittest.main()
