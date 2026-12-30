import json
import subprocess
import unittest
from itertools import combinations
from unittest.mock import Mock

from build import ROOT, SCENE, render


class PairTests(unittest.TestCase):
    def test_every_colouring(self):
        module = (ROOT / 'site/scene/pairs.js').as_uri()
        code = """
const {tally} = await import(process.argv[1]);
console.log(JSON.stringify(Array.from({length:32}, (_, mask) =>
  tally(Array.from({length:5}, (_, i) => Boolean(mask & (1 << i)))))));
"""
        rows = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', code, module]))
        self.assertEqual(len(rows), 32)
        for mask, row in enumerate(rows):
            red = {c for i, c in enumerate('ABCDE') if mask & (1 << i)}
            expected = [a + '–' + b if a in red else b + '–' + a
                        for a, b in combinations('ABCDE', 2) if (a in red) != (b in red)]
            self.assertCountEqual(row['pairs'], expected)
            self.assertEqual((row['red'], row['blue']), (len(red), 5 - len(red)))
            self.assertEqual(len(expected), row['red'] * row['blue'])
            self.assertEqual(len(expected) == 6, len(red) in (2, 3))

    def test_controls_and_scope(self):
        page = render(json.loads((ROOT / 'catalog.json').read_text()), verify=Mock())
        self.assertEqual(page.count('aria-haspopup="dialog" data-opens="try-triangles-pairs"'), 1)
        dialog = page.split('id="try-triangles-pairs"')[1].split('</dialog>')[0]
        self.assertEqual(dialog.count('<path '), 5)
        for letter in 'ABCDE':
            self.assertIn('>' + letter + '</button>', dialog)
        self.assertIn('role="status"', dialog)
        self.assertIn('at one dot, not triangles across all six dots', dialog)
        self.assertIn(b'try-triangles-pairs', SCENE.read_bytes())

    def test_corner_challenge(self):
        page = render(json.loads((ROOT / 'catalog.json').read_text()), verify=Mock())
        title = '<summary>Why do six dots guarantee two single-colour triangles?</summary>'
        self.assertEqual(page.count(title), 1)
        card = page.split('id="workshop-triangles"')[1].split('</li>')[0]
        reading = card.split(title)[1].split('<div class="foot">')[0]
        prompt, answer = reading.split('<summary>Show the corners and the count</summary>')
        self.assertIn('AB and AC are red. BC is blue.', prompt)
        self.assertIn('B and C', answer)
        self.assertIn('6 × 6 = 36', answer)
        self.assertIn('36 ÷ 2 = 18', answer)
        self.assertIn('20 − 18 = 2', answer)

    def test_mixed_corners(self):
        # At each vertex compare the colours of its two incident sides.
        for mask in range(8):
            red = {pair for i, pair in enumerate(('AB', 'AC', 'BC')) if mask & (1 << i)}
            mixed = {v for v in 'ABC' if sum(v in edge for edge in red) == 1}
            self.assertEqual(len(mixed), 0 if len(red) in (0, 3) else 2)
            if red == {'AB', 'AC'}:
                self.assertEqual(mixed, {'B', 'C'})
        pairs = max(r * (5 - r) for r in range(6))
        total = len(list(combinations(range(6), 3)))
        self.assertEqual((pairs, total, total - 6 * pairs // 2), (6, 20, 2))
