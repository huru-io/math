import json
import re
import subprocess
import unittest
from itertools import combinations, product
from unittest.mock import Mock

from build import ROOT, SCENE, render

CATALOG = json.loads((ROOT / "catalog.json").read_text())
CARD = (ROOT / "site/cards/queens.html").read_text()
# Runs the page's own functions on every set of up to four squares that holds a first queen, legal or not.
ASK = """
const {FIRST, SIDE, says} = await import(process.argv[1]);
const {attackers, safe} = await import(process.argv[2]);
const all = Array.from({length: SIDE * SIDE}, (_, i) => i);
const boards = [], grow = (queens, from) => {
  boards.push([queens, safe(queens, SIDE), says(queens)]);
  if (queens.length < 4) for (let i = from; i < 16; i++) if (i !== queens[0]) grow([...queens, i], i + 1);
};
FIRST.forEach(first => grow([first], 0));
console.log(JSON.stringify({first: FIRST, boards, attacks: all.map(a => all.map(b => attackers([a], b, SIDE).length))}));
"""
WON = "You got there: all four queens stand."
CORNER = "No safe square is left. Computed by trying every way: from this corner, four never fit."
STUCK = "No safe square is left. Take a queen back and try another way."


def attack(a, b):
    return a != b and (a[0] == b[0] or a[1] == b[1] or sum(a) == sum(b) or a[0] - a[1] == b[0] - b[1])


def legal(queens):
    return not any(attack(a, b) for a, b in combinations(queens, 2))


class SquaresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        modules = [(ROOT / f"site/scene/{name}.js").as_uri() for name in ("squares", "board")]
        cls.page = json.loads(subprocess.run(["node", "--input-type=module", "-e", ASK, *modules],
                                             check=True, capture_output=True, text=True).stdout)
        cls.squares = list(product(range(4), repeat=2))
        cls.full = [set(s) for s in combinations(cls.squares, 4) if legal(s)]

    def test_attacks(self):
        self.assertEqual(self.page["first"], [0, 1])
        self.assertEqual(self.page["attacks"], [[int(attack(a, b)) for b in self.squares] for a in self.squares])

    def test_every_board(self):
        """The boards a visitor can reach: 11 from the corner and 14 from the square beside it. What the page says on each."""
        reached = {0: [], 1: []}
        for queens, free, text in self.page["boards"]:
            places = [self.squares[i] for i in queens]
            if not legal(places):
                continue  # the page never places a queen on a square under attack
            own = [i for i, s in enumerate(self.squares) if i not in queens and not any(attack(s, q) for q in places)]
            self.assertEqual(free, own, queens)
            corner = queens[0] == 0
            self.assertEqual(text, WON if len(queens) == 4 else "" if own else CORNER if corner else STUCK, queens)
            reached[queens[0]].append((len(queens), bool(own)))
        self.assertEqual({first: len(boards) for first, boards in reached.items()}, {0: 11, 1: 14})
        ends = {first: sorted(size for size, more in boards if not more) for first, boards in reached.items()}
        self.assertEqual(ends, {0: [3, 3, 3, 3], 1: [3, 3, 3, 4]})

    def test_the_counts_on_the_page(self):
        """The table and the plain data against a count of our own over all 1,820 sets of four squares."""
        self.assertEqual(len(list(combinations(self.squares, 4))), 1820)
        counts = [[sum((r, c) in board for board in self.full) for c in range(4)] for r in range(4)]
        columns = sorted([c + 1 for _, c in sorted(board)] for board in self.full)
        data = json.loads(re.search(r'<template class="data">(.*?)</template>', CARD, re.S)[1])
        self.assertEqual(data["finished_boards_with_a_queen_on_each_square"], counts)
        self.assertEqual(data["finished_boards_as_columns_by_row"], columns)
        rows = re.findall(r'<tr><th scope="row">Row \d</th>(.*?)</tr>', CARD)
        self.assertEqual([[int(n) for n in re.findall(r"<td>(\d)</td>", row)] for row in rows], counts)
        self.assertIn("2, 4, 1, 3 and 3, 1, 4, 2", CARD)
        self.assertEqual(columns, [[2, 4, 1, 3], [3, 1, 4, 2]])

    def test_computed_is_not_called_proved(self):
        """Lean did not check anything about this board, so the dialog and its messages do not name it."""
        sources = [(ROOT / f"site/scene/{name}.js").read_text() for name in ("squares", "board")]
        for text in (CARD, *sources):
            self.assertNotRegex(text, r"(?i)\blean\b|\bproved\b|\bproof (that|of)\b|impossible|nobody can")
        self.assertIn("These numbers were computed", CARD)
        self.assertIn("The theorem on the card is about very large boards.", CARD)

    def test_page(self):
        page = render(CATALOG, verify=Mock())
        card = page.split('id="workshop-queens"')[1].split("</li>")[0]
        self.assertRegex(card, r'<button class="pill try" type="button" aria-haspopup="dialog" data-opens="try-queens" hidden>Try it</button>')
        box = page.split('id="try-queens"')[1].split("</dialog>")[0]
        self.assertIn('role="status"', box)
        self.assertIn('<template class="data">', box)
        for text in (WON, CORNER, STUCK):
            self.assertIn(text.encode(), SCENE.read_bytes())


if __name__ == "__main__":
    unittest.main()
