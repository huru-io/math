import json
import re
import subprocess
import unittest
from itertools import combinations, permutations
from unittest.mock import Mock

from build import ROOT, SCENE, render

CATALOG = json.loads((ROOT / "catalog.json").read_text())
CARD = (ROOT / "site/cards/queens.copies.html").read_text()
# Runs the page's own functions: every set of queens a visitor can reach on 5 x 5, and big boards from given small ones.
ASK = """
const {SIDE, PLACES, SMALL, TEXTS, says, columns, build, pairs, judge} = await import(process.argv[1]);
const {safe} = await import(process.argv[2]);
const sets = [], grow = (queens, from) => {
  sets.push([queens, safe(queens, SIDE), says(queens)]);
  for (const i of safe(queens, SIDE)) if (i >= from) grow([...queens, i], i + 1);
};
grow([], 0);
const big = tile => { const cells = build(tile), bad = pairs(cells); return {tile, cells, bad, text: judge(tile, bad.length)}; };
console.log(JSON.stringify({places: PLACES, small: SMALL, texts: TEXTS, sets, big: JSON.parse(process.argv[3]).map(big),
  sorted: columns([22, 0, 13, 9, 16]), doubt: [judge([0, 0, 0, 0, 0], 1), judge([0, 0, 0, 0], 0), judge([0, 0, 0, 0], 5)]}));
"""


def attack(a, b):
    return a[0] == b[0] or a[1] == b[1] or sum(a) == sum(b) or a[0] - a[1] == b[0] - b[1]


def full(n):
    return [list(p) for p in permutations(range(n)) if not any(attack(a, b) for a, b in combinations(enumerate(p), 2))]


class CopiesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        modules = [(ROOT / f"site/scene/{name}.js").as_uri() for name in ("copies", "board")]
        cls.tiles = full(5) + full(4)
        cls.page = json.loads(subprocess.run(["node", "--input-type=module", "-e", ASK, *modules, json.dumps(cls.tiles)],
                                             check=True, capture_output=True, text=True).stdout)

    def test_every_set_on_the_small_board(self):
        """All 462 sets of queens without attack, against a search of our own that adds queens in every order."""
        squares = [(r, c) for r in range(5) for c in range(5)]
        level, own = {frozenset()}, {}
        while level:
            for queens in level:
                own[queens] = [i for i, s in enumerate(squares) if not any(s == q or attack(s, q) for q in queens)]
            level = {queens | {squares[i]} for queens in level for i in own[queens]}
        sets = {frozenset(squares[i] for i in queens): (free, text) for queens, free, text in self.page["sets"]}
        self.assertEqual((len(self.page["sets"]), len(sets), len(own)), (462, 462, 462))
        texts, ends = self.page["texts"], {3: 0, 4: 0, 5: 0}
        for queens, free in own.items():
            text = texts["full"] if len(queens) == 5 else "" if free else texts["stuck"]
            self.assertEqual(sets[queens], (free, text), queens)
            if not free:
                ends[len(queens)] += 1
        self.assertEqual(ends, {3: 16, 4: 32, 5: 10})

    def test_every_big_board(self):
        """Attacking pairs counted from the squares, for the 10 full boards of side 5 and the 2 of side 4."""
        self.assertEqual((len(full(5)), len(full(4))), (10, 2))
        self.assertIn(self.page["places"], full(4))
        self.assertIn(self.page["small"], full(4))
        for tile, got in zip(self.tiles, self.page["big"]):
            n = len(tile)
            own = [(n * i + r, n * block + c) for i, block in enumerate(self.page["places"]) for r, c in enumerate(tile)]
            self.assertEqual([tuple(cell) for cell in got["cells"]], own)
            bad = [[list(a), list(b)] for a, b in combinations(own, 2) if attack(a, b)]
            self.assertEqual(got["bad"], bad)
            self.assertEqual(len(bad), 0 if n == 5 else 4)
            self.assertEqual(got["text"], self.page["texts"]["big" if n == 5 else "fails"])
        self.assertEqual(self.page["sorted"], [0, 4, 3, 1, 2])

    def test_no_success_without_the_count(self):
        self.assertEqual(self.page["doubt"], ["", "", ""])

    def test_the_data_on_the_page(self):
        data = json.loads(re.search(r'<template class="data">(.*?)</template>', CARD, re.S)[1])
        self.assertEqual([c - 1 for c in data["places"]["columns_by_row"]], self.page["places"])
        for n, result in zip((5, 4), data["results"]):
            self.assertEqual(result["small_board"], f"{n} x {n}")
            self.assertEqual(result["big_board"], f"{4 * n} x {4 * n}")
            self.assertEqual([[c - 1 for c in board] for board in result["full_small_boards_as_columns_by_row"]], full(n))
            self.assertEqual(result["attacking_pairs"], [len(got["bad"]) for got in self.page["big"] if len(got["tile"]) == n])

    def test_the_reason_given(self):
        """Under the words that every full 5 by 5 board works: what is said about diagonals of the repeated small board, and about the four places."""
        def shared(tile):
            n = len(tile)
            return any((r - c - s + d) % n == 0 or (r + c - s - d) % n == 0 for (r, c), (s, d) in combinations(enumerate(tile), 2))
        self.assertFalse(any(map(shared, full(5))))
        self.assertTrue(all(map(shared, full(4))))
        self.assertFalse(any(attack(a, b) for a, b in combinations(enumerate(self.page["places"]), 2)))

    def test_computed_is_not_called_proved(self):
        for text in (CARD, (ROOT / "site/scene/copies.js").read_text()):
            self.assertNotRegex(text, r"(?i)\blean\b|\bproved\b|\btheorem\b")
        self.assertIn("Also computed, by trying every full small board in these four places: all 10 of the 5 by 5 boards work, and both 4 by 4 boards fail.", CARD)
        for name in ("big", "fails"):
            self.assertRegex(self.page["texts"][name], "^Computed: ")
        self.assertIn("a known method, attributed to Pólya. See W. D. Weakley", CARD)

    def test_page(self):
        page = render(CATALOG, verify=Mock())
        card = page.split('id="workshop-queens"')[1].split("</li>")[0]
        self.assertEqual(re.findall(r'data-opens="([^"]+)" hidden>([^<]+)<', card),
                         [("try-queens", "Try it"), ("try-queens-copies", "Build a big board")])
        self.assertEqual(page.count('id="try-queens-copies"'), 1)
        for text in self.page["texts"].values():
            self.assertIn(text.encode(), SCENE.read_bytes())


if __name__ == "__main__":
    unittest.main()
