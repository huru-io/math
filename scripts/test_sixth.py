import json
import re
import subprocess
import unittest
from itertools import combinations
from unittest.mock import Mock

from build import ROOT, render


class SixthTests(unittest.TestCase):
    def test_picture_and_every_colouring(self):
        page = render(json.loads((ROOT / 'catalog.json').read_text()), verify=Mock())
        self.assertEqual(page.count('<summary>The sixth dot</summary>'), 1)
        section = page.split('<summary>The sixth dot</summary>')[1].split('</details>')[0]
        dots = re.findall(r'<line class="red" x1="160" y1="160" x2="(\d+)" y2="(\d+)"', section)
        self.assertEqual(len(set(dots)), 5)
        self.assertEqual(dots, re.findall(r'<circle cx="(\d+)" cy="(\d+)" r="16"', section))
        edges = {}
        for colour, path in re.findall(r'<path class="(red|blue)" d="([^"]+)Z"', section):
            loop = [dots.index(p) for p in re.findall(r'(\d+) (\d+)', path)]
            self.assertEqual(sorted(loop), list(range(5)))
            for a, b in zip(loop, loop[1:] + loop[:1]):
                edges[tuple(sorted((a, b)))] = colour == 'red'
        self.assertEqual(len(edges), 10)

        module = (ROOT / 'site/scene/sixth.js').as_uri()
        code = """
const {matches} = await import(process.argv[1]);
console.log(JSON.stringify(Array.from({length:32}, (_, mask) =>
  matches(Array.from({length:5}, (_, i) => Boolean(mask & (1 << i)))))));
"""
        rows = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', code, module]))
        self.assertEqual(len(rows), 32)
        for mask, pairs in enumerate(rows):
            for i in range(5):
                edges[i, 5] = bool(mask & (1 << i))
            triples = [t for t in combinations(range(6), 3)
                       if len({edges[e] for e in combinations(t, 2)}) == 1]
            self.assertEqual(triples, [(i, j, 5) for i, j in pairs])
            if mask == 3:
                self.assertIn('3, 4 and 5', section)
                self.assertEqual([edges[i, j] for i, j in pairs], [True, False])
                self.assertEqual(['–'.join(str(v + 1) for v in t) for t in triples],
                                 re.findall(r'\d–\d–6', section))
        self.assertEqual(min(map(len, rows)), 2)
        self.assertEqual(len(rows[31]), 5)
