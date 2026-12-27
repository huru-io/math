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
