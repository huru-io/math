import json
import subprocess
import unittest
from itertools import combinations
from unittest.mock import Mock

from build import ROOT, SCENE, render

CATALOG = json.loads((ROOT / "catalog.json").read_text())
# Runs the page's own functions. Bit i of a colouring says whether line i is red.
ASK = """
const {LINES, START, ENDS, single, nearest, degrees, atMinimum} = await import(process.argv[1]);
const wins = n => Array.from({length: 1 << (n*(n-1)/2)}, (_, c) =>
  atMinimum(degrees(LINES.slice(0,n*(n-1)/2).map((_,i) => Boolean(c >> i & 1)),n)));
const found = c => single(LINES.map((_, i) => Boolean(c >> i & 1)));
const start = START.reduce((sum, red, i) => sum + (red << i), 0);
console.log(JSON.stringify({
  lines: LINES, start, ends: ENDS, triangles: found(start),
  wins5: wins(5), wins6: wins(6),
  counts: Array.from({length: 1 << LINES.length}, (_, c) => found(c).length),
  five: Array.from({length: 1 << 10}, (_, c) => single(LINES.slice(0, 10).map((_, i) => Boolean(c >> i & 1))).length),
  picked: [6, 5].map(size => Array.from({length: 266}, (_, y) => Array.from({length: 283}, (_, x) => nearest(x, y, size)))),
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

    def test_predictions(self):
        self.assertEqual(self.page["wins5"], [n == 0 for n in self.page["five"]])
        self.assertEqual(self.page["wins6"], [n == 2 for n in self.page["counts"]])
        page = render(CATALOG, verify=Mock())
        for theorem, lines in [("five_zero_iff", "195-L196"), ("six_eq_iff", "253-L254")]:
            self.assertIn(f'Triangles.lean#L{lines}">Triangles.{theorem}</a>', page)

    def test_every_line_can_be_picked(self):
        for size, places in zip((6, 5), self.page["picked"]):
            picked = [i for row in places for i in row]
            lines = size * (size - 1) // 2
            self.assertLess(max(picked), lines)
            for i in range(lines):
                self.assertGreater(picked.count(i), 800, (size, self.lines[i]))

    def test_five_dots(self):
        """The first ten lines are the five dots. All 2^10 colourings, and what the page says at which count."""
        self.assertEqual(sorted(self.lines[:10]), list(combinations(range(5), 2)))
        bit = {line: 1 << i for i, line in enumerate(self.lines[:10])}
        masks = [sum(bit[pair] for pair in combinations(t, 2)) for t in combinations(range(5), 3)]
        counts = self.page["five"]
        self.assertEqual(counts, [sum(c & m in (0, m) for m in masks) for c in range(1 << 10)])
        self.assertEqual(min(counts), 0)
        start = self.page["start"] % (1 << 10)
        self.assertEqual(counts[start], 3)
        self.assertEqual(min(bin(start ^ c).count("1") for c, count in enumerate(counts) if count == 0), 4)

    def test_one_switch_on_five_dots(self):
        page = render(CATALOG, verify=Mock())
        prompt, result = page.split('Five dots, no single-colour triangles. Change one line.</summary>')[1].split('<summary>Follow the changed line</summary>')
        self.assertIn('1–2–3–4–5–1', prompt)
        self.assertIn('1–3–5–2–4–1', prompt)
        self.assertNotIn('1–2–4', prompt)
        self.assertIn('1–2–4', result.split('<summary>Which single switch')[0])
        indices = {p: 1 << i for i, p in enumerate(self.lines[:10])}
        red = {p for p in indices if p[1] - p[0] in (1, 4)}
        start = sum(indices[p] for p in red)
        self.assertEqual(self.page["five"][start], 0)
        for i in range(5):
            edge = tuple(sorted((i, (i + 1) % 5)))
            changed = start ^ indices[edge]
            blue = (set(indices) - red) | {edge}
            triples = [t for t in combinations(range(5), 3) if set(combinations(t, 2)) <= blue]
            self.assertEqual(triples, [tuple(sorted((*edge, (i + 3) % 5)))])
            self.assertEqual(self.page["five"][changed], 1)
            self.assertEqual([p for p, bit in indices.items() if self.page["five"][changed ^ bit] == 0], [edge])

    def test_lean_is_named_only_where_it_checked(self):
        named = [(size, count) for size, ends in self.page["ends"].items() for count, text in ends.items() if "Lean" in text]
        self.assertEqual(named, [("5", "0"), ("6", "2")])
        self.assertIn("With six dots nobody can do this.", self.page["ends"]["5"]["0"])
        self.assertIn("Two is the least possible, so nobody gets below it.", self.page["ends"]["6"]["2"])

    def test_page(self):
        page = render(CATALOG, verify=Mock())
        self.assertEqual(page.count("<dialog"), 4)
        card = page.split('id="workshop-triangles"')[1].split("</li>")[0]
        self.assertRegex(card, r'<button class="pill try" type="button" aria-haspopup="dialog" data-opens="try-triangles" hidden>Try it<span class="hush">\. Can you get below two\?</span></button>')
        self.assertEqual(page.count('class="pill try"'), 4)
        self.assertRegex(page, r"<noscript><style>[^/]*\.try\[hidden\]\{display:none\}")
        self.assertIn('role="status"', page.split('id="try-triangles"')[1].split("</dialog>")[0])
        for text in (b"Two is the least possible, so nobody gets below it.", b"With six dots nobody can do this."):
            self.assertIn(text, SCENE.read_bytes())

    def test_only_with_a_checked_result(self):
        row = next(row for row in CATALOG["components"] if row["id"] == "triangles")
        draft = {key: row[key] for key in ("id", "title", "summary", "kind", "contribution")}
        page = render(dict(version=1, components=[dict(draft, status="draft", approved=False)]), private=True)
        self.assertNotIn("<dialog", page)
        self.assertNotIn('class="pill try"', page)


if __name__ == "__main__":
    unittest.main()
