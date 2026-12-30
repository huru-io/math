import json
import re
import subprocess
import unittest
from itertools import combinations, product
from unittest.mock import Mock

from build import ROOT, SCENE, render

CATALOG = json.loads((ROOT / "catalog.json").read_text())
CARD = (ROOT / "site/cards/queens.html").read_text()
DATA = json.loads(re.search(r'<template class="data">(.*?)</template>', CARD, re.S)[1])
# Runs the page's own functions on every set of up to four squares that holds a first queen, legal or not.
ASK = """
const {FIRST, SIDE, says, solutionsFor, mirror, startDiagram} = await import(process.argv[1]);
const {attackers, safe} = await import(process.argv[2]);
const solutions = JSON.parse(process.argv[3]);
const all = Array.from({length: SIDE * SIDE}, (_, i) => i);
const boards = [], grow = (queens, from) => {
  boards.push([queens, safe(queens, SIDE), says(queens)]);
  if (queens.length < 4) for (let i = from; i < 16; i++) if (i !== queens[0]) grow([...queens, i], i + 1);
};
FIRST.forEach(first => grow([first], 0));
const explanations = all.map(first => solutionsFor(first, solutions));
const flips = solutions.map(cols => {
  const original = cols.map((c, r) => r * SIDE + c - 1);
  const flipped = mirror(original);
  return [original, flipped, mirror(flipped)];
});
console.log(JSON.stringify({first: FIRST, maps: all.map(i => startDiagram(solutions, i)), boards, explanations, flips, attacks: all.map(a => all.map(b => attackers([a], b, SIDE).length))}));
"""
WON = "You got there: all four queens stand."
STUCK = "No safe square is left. Take a queen back or select Show why."


def attack(a, b):
    return a != b and (a[0] == b[0] or a[1] == b[1] or sum(a) == sum(b) or a[0] - a[1] == b[0] - b[1])


def legal(queens):
    return not any(attack(a, b) for a, b in combinations(queens, 2))


class SquaresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        modules = [(ROOT / f"site/scene/{name}.js").as_uri() for name in ("squares", "board")]
        solutions = json.dumps(DATA["finished_boards_as_columns_by_row"])
        cls.page = json.loads(subprocess.run(["node", "--input-type=module", "-e", ASK, *modules, solutions],
                                             check=True, capture_output=True, text=True).stdout)
        cls.squares = list(product(range(4), repeat=2))
        cls.full = [set(s) for s in combinations(cls.squares, 4) if legal(s)]

    def test_attacks(self):
        self.assertEqual(self.page["first"], list(range(16)))
        self.assertEqual(self.page["attacks"], [[int(attack(a, b)) for b in self.squares] for a in self.squares])

    def test_every_board(self):
        """Check each reachable board and its message from every starting square."""
        reached = set()
        for queens, free, text in self.page["boards"]:
            places = [self.squares[i] for i in queens]
            if not legal(places):
                continue  # the page never places a queen on a square under attack
            own = [i for i, s in enumerate(self.squares) if i not in queens and not any(attack(s, q) for q in places)]
            self.assertEqual(free, own, queens)
            self.assertEqual(text, WON if len(queens) == 4 else "" if own else STUCK, queens)
            reached.add((places[0], frozenset(places)))
        expected = {(first, frozenset(board)) for size in range(1, 5)
                    for board in combinations(self.squares, size) if legal(board) for first in board}
        self.assertEqual(reached, expected)

    def test_dead_end_does_not_give_away_the_first_square(self):
        boards = {tuple(q): (free, text) for q, free, text in self.page["boards"]}
        for queens, can_finish in [((1, 7, 12), True), ((0, 6, 13), False)]:
            with self.subTest(queens=queens):
                self.assertTrue(legal([self.squares[i] for i in queens]))
                first = self.squares[queens[0]]
                self.assertEqual(any(first in board for board in self.full), can_finish)
                self.assertEqual(boards[queens], ([], STUCK))

    def test_explanation_for_every_first_square(self):
        """Match the highlighted boards to an independent search for completions."""
        expected = [[[c + 1 for _, c in sorted(board)] for board in self.full if first in board]
                    for first in self.squares]
        self.assertEqual(self.page["explanations"], expected)
        self.assertEqual([len(matches) for matches in expected].count(1), 8)
        self.assertEqual(expected.count([]), 8)

    def test_all_eight_starts(self):
        """Each number names the right board. Even an empty first square stays outlined."""
        self.assertIn('<details class="starts"><summary>Show all eight starts</summary>', CARD)
        self.assertEqual(len(self.page["maps"]), 16)
        for first, diagram in enumerate(self.page["maps"]):
            with self.subTest(first=first):
                cells = re.findall(r'<span class="([ab])( chosen)?">([12]?)</span>', diagram)
                expected = [next((str(i) for i, board in enumerate(self.full, 1) if place in board), "")
                            for place in self.squares]
                self.assertEqual([n for _, _, n in cells], expected)
                self.assertEqual([i for i, (_, chosen, _) in enumerate(cells) if chosen], [first])
                self.assertEqual([shade for shade, _, _ in cells], ["ab"[(r+c) % 2] for r, c in self.squares])
                for row in range(4):
                    labels = [f"column {c+1} on Board {n}" for c, n in enumerate(expected[4*row:4*row+4]) if n]
                    self.assertIn(f"Row {row+1}: " + ", ".join(labels) + ".", diagram)

    def test_flip_exchanges_the_two_solutions(self):
        solutions = sorted(sorted(4*r+c for r, c in board) for board in self.full)
        self.assertEqual(len(solutions), 2)
        self.assertEqual(self.page["flips"], [[a, b, a] for a, b in (solutions, solutions[::-1])])
        self.assertIn('class="pill flip" type="button" hidden', CARD)
        self.assertIn(b"Flip back", SCENE.read_bytes())

    def test_the_counts_on_the_page(self):
        """The table and the plain data against a count of our own over all sets of four squares."""
        self.assertEqual(len(list(combinations(self.squares, 4))), 1820)
        counts = [[sum((r, c) in board for board in self.full) for c in range(4)] for r in range(4)]
        columns = sorted([c + 1 for _, c in sorted(board)] for board in self.full)
        self.assertEqual(DATA["finished_boards_with_a_queen_on_each_square"], counts)
        self.assertEqual(DATA["finished_boards_as_columns_by_row"], columns)
        rows = re.findall(r'<tr><th scope="row">Row \d</th>(.*?)</tr>', CARD)
        self.assertEqual([[int(n) for n in re.findall(r"<td>(\d)</td>", row)] for row in rows], counts)
        self.assertIn("2, 4, 1, 3 and 3, 1, 4, 2", CARD)
        self.assertEqual(columns, [[2, 4, 1, 3], [3, 1, 4, 2]])

    def test_computed_is_not_called_proved(self):
        """The board counts were computed without Lean."""
        sources = [(ROOT / f"site/scene/{name}.js").read_text() for name in ("squares", "board")]
        for text in (CARD, *sources):
            self.assertNotRegex(text, r"(?i)\blean\b|\bproved\b|\bproof (that|of)\b|impossible|nobody can")
        self.assertIn("These numbers were computed", CARD)
        self.assertIn("The theorem on the card is about very large boards.", CARD)

    def test_page(self):
        page = render(CATALOG, verify=Mock())
        card = page.split('id="workshop-queens"')[1].split("</li>")[0]
        self.assertRegex(card, r'<button class="pill try" type="button" aria-haspopup="dialog" data-opens="try-queens" hidden>Try it<span class="hush">\. Can you place all four queens\?</span></button>')
        fallback = re.search(r"<noscript>(<div class=\"square-counts\">.*?</div>)</noscript>", card, re.S)
        self.assertIsNotNone(fallback)
        self.assertIn(fallback[1], CARD)
        self.assertIn("Eight of the sixteen", fallback[1])
        box = page.split('id="try-queens"')[1].split("</dialog>")[0]
        self.assertIn('role="status"', box)
        self.assertIn('<template class="data">', box)
        for action in ("yes", "no", "again", "why"):
            self.assertRegex(box, rf'<button\b[^>]*class="[^"]*\b{action}\b[^"]*"')
        self.assertRegex(box, r'class="[^"]*\bexplanation\b[^"]*"')
        for text in (WON, STUCK):
            self.assertIn(text.encode(), SCENE.read_bytes())


if __name__ == "__main__":
    unittest.main()
