import json
import unittest

from build import ROOT
from catalog import validate, unique


class CatalogTests(unittest.TestCase):
    def test_entries(self):
        draft = dict(id="sample", title="Sample", summary="Example", kind="Known result", contribution="Adds a proof", status="draft", approved=False)
        checked = dict(draft, id="example", status="checked", commit="a"*40,
                       release="v1.0.0", lean="v4.20.0", run="123", approved=True)
        validate(dict(version=1, components=[draft, checked]))
        for entries in ([draft, draft], [dict(draft, approved=True)], [dict(draft, url="x")],
                        [dict(checked, module="Bad.lean")], [dict(checked, run="1?")],
                        [dict(checked, commit="main")], [dict(checked, approved=1)],
                        [dict(draft, status="checked")], [dict(draft, id="x/y")]):
            with self.subTest(entries=entries), self.assertRaises(ValueError):
                validate(dict(version=1, components=entries))
        validate(dict(version=1, components=[dict(draft, caption="One dot")]))

    def test_every_workshop_says_what_it_adds(self):
        for name in ("kind", "contribution"):
            for row in json.loads((ROOT / "catalog.json").read_text())["components"]:
                with self.subTest(row=row["id"], name=name):
                    validate(dict(version=1, components=[row]))
                    for bad in ({k: v for k, v in row.items() if k != name}, dict(row, **{name: " "})):
                        with self.assertRaises(ValueError):
                            validate(dict(version=1, components=[bad]))

    def test_duplicate_keys(self):
        with self.assertRaises(ValueError):
            unique([("version", 1), ("version", 1)])
