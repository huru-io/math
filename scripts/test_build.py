import json
import unittest
from unittest.mock import Mock, patch

from urllib.error import HTTPError

from build import ROOT, SITE_SOURCE, public, render

DRAFT = dict(id="secret", title="Unpublished", summary="<img onerror=x>", status="draft", approved=False)
CHECKED = dict(id="sample", title="A & B", summary="x < y", status="checked", approved=True,
               commit="a"*40, module="Sample/Basic.lean", statement="Sample.result",
               lean="v4.35.0", release="v1.0.0", run="123")


def catalog(*rows):
    return dict(version=1, components=list(rows))


class PreviewTests(unittest.TestCase):
    def test_exclusion(self):
        self.assertEqual(render(catalog(), verify=Mock()), render(catalog(DRAFT, dict(CHECKED, approved=False)), verify=Mock()))
        self.assertIn("No published workshops yet", render(catalog(), verify=Mock()))

    def test_source(self):
        link = '<a href="https://github.com/huru-io/math">Source</a>'
        self.assertIn(link, render(catalog(), verify=Mock()).split("<footer>")[1])
        missing = HTTPError(SITE_SOURCE, 404, "Not found", {}, None)
        page = render(catalog(), verify=Mock(side_effect=missing))
        self.assertNotIn(SITE_SOURCE, page)
        with self.assertRaises(HTTPError):
            render(catalog(CHECKED), verify=Mock(side_effect=[None, missing]))
        with self.assertRaises(HTTPError):
            render(catalog(), verify=Mock(side_effect=HTTPError(SITE_SOURCE, 500, "", {}, None)))

    def test_private(self):
        page = render(catalog(DRAFT, CHECKED), private=True, verify=self.fail)
        self.assertIn("Private preview", page)
        self.assertIn("&lt;img onerror=x&gt;", page)
        self.assertNotIn("<img", page)
        self.assertLess(page.index("A &amp; B"), page.index("Unpublished"))

    def test_links(self):
        check = Mock()
        page = render(catalog(DRAFT, CHECKED), verify=check)
        self.assertEqual(check.call_count, 6)
        self.assertNotIn("secret", page)
        tag = "https://github.com/huru-io/sample/tree/v1.0.0"
        check.assert_any_call(tag)
        self.assertIn(f'href="{tag}">v1.0.0</a>', page)
        self.assertIn("x &lt; y", page)
        for call in check.call_args_list:
            self.assertIn(f'href="{call.args[0]}"', page)
        check.side_effect = ValueError
        with self.assertRaises(ValueError):
            render(catalog(CHECKED), verify=check)

    def test_embedded_brand(self):
        page = render(catalog(), verify=Mock())
        self.assertEqual(page.count("data:font/woff2;base64,d09GM"), 2)
        self.assertIn("Inter Tight", page)
        self.assertEqual(page.count('aria-label="Huru home"'), 2)
        self.assertNotIn('url(http', page)
        self.assertIn("SIL OPEN FONT LICENSE", page)

    def test_announcement(self):
        row = dict(id="queens", title="N-Queens", question="Can x < y?", status="coming-soon", approved=False)
        page = render(catalog(row), verify=Mock())
        self.assertIn("<h3>N-Queens</h3><p>Can x &lt; y?</p></div><small>COMING SOON</small>", page)
        self.assertNotIn("huru-io/queens", page)
        self.assertNotIn("Draft", page)
        self.assertIn('href="#workshops"', page)
        self.assertIn('id="workshops"', page)
        self.assertNotIn("Components", page)
        self.assertIn("Math Foundry is an experimental Huru project.", page)
        self.assertIn("data:image/svg+xml;base64,", page)
        for patch in [dict(summary="Draft text"), dict(approved=True), dict(url="repo")]:
            with self.assertRaises(ValueError):
                render(catalog(dict(row, **patch)))

    def test_queens_readings(self):
        check = Mock()
        doc = json.loads((ROOT / "catalog.json").read_text())
        queens = next(row for row in doc["components"] if row["id"] == "queens")
        page = render(catalog(dict(queens, commit="a"*40)), verify=check)
        readme = "https://github.com/huru-io/queens/blob/" + "a"*40 + "/README.md"
        check.assert_any_call(readme)
        for anchor in ("docs", "papers", "english-briefings"):
            self.assertIn(f'href="{readme}#{anchor}"', page)

    def test_two_workshops(self):
        alpha = dict(CHECKED, readings={"guide": "A & B"})
        beta = dict(CHECKED, id="beta", title="Beta", module="Beta/Proof.lean",
                    statement="Beta.result", commit="b"*40, run="456",
                    readings={"examples": "Examples", "notes": "Notes"})
        check = Mock()
        page = render(catalog(beta, DRAFT, alpha), verify=check)
        self.assertEqual(page, render(catalog(alpha, beta), verify=Mock()))
        self.assertEqual(page.count('id="workshop-'), 2)
        self.assertIn('README.md#guide">A &amp; B</a>', page)
        self.assertEqual(check.call_count, 13)
        for row in (alpha, beta):
            card = page.split(f'id="workshop-{row["id"]}"')[1].split('</li>')[0]
            repo = f'https://github.com/huru-io/{row["id"]}'
            base = f'{repo}/blob/{row["commit"]}'
            check.assert_any_call(base + "/README.md")
            urls = [repo, f'{base}/{row["module"]}', f'{repo}/actions/runs/{row["run"]}',
                    base + '/CITATION.cff', f'{repo}/tree/{row["release"]}']
            urls.extend(f'{base}/README.md#{key}' for key in row["readings"])
            self.assertEqual(card.count('href='), len(urls))
            for url in urls:
                self.assertIn(f'href="{url}"', card)

    def test_release_pdf(self):
        check = Mock()
        page = render(catalog(dict(CHECKED, asset="bounds.pdf")), verify=check)
        url = "https://github.com/huru-io/sample/releases/download/v1.0.0/bounds.pdf"
        self.assertIn(f'href="{url}">Paper (PDF)</a>', page)
        check.assert_any_call(url)
        for asset in ("", "../a.pdf", "a.pdf?b", 42, "other.html"):
            with self.subTest(asset=asset), self.assertRaises(ValueError):
                render(catalog(dict(CHECKED, asset=asset)), verify=self.fail)

    @patch("build.urlopen")
    def test_release_redirect(self, request):
        url = "https://github.com/huru-io/sample/releases/download/v1.0.0/bounds.pdf"
        response = request.return_value.__enter__.return_value
        response.getcode.return_value = 200
        response.url = "https://release-assets.githubusercontent.com/example"
        response.read.return_value = b"%PDF-"
        public(url)
        with self.assertRaises(ValueError):
            public(SITE_SOURCE)
        response.read.return_value = b"<html"
        with self.assertRaises(ValueError):
            public(url)
        response.read.return_value = b"%PDF-"
        response.url = "https://release-assets.githubusercontent.com.invalid/example"
        with self.assertRaises(ValueError):
            public(url)

    def test_invalid_readings(self):
        for value in (None, [], {}, {"a": 3}, {"a": " "}, {"a": "x\ny"},
                      {"../path": "X"}, {'x"': "X"}, {"#bad": "X"}, {"a?b": "X"}):
            with self.subTest(value=value), self.assertRaises(ValueError):
                render(catalog(dict(CHECKED, readings=value)), verify=self.fail)
        with self.assertRaises(ValueError):
            render(catalog(dict(DRAFT, readings={"a": "X"})), verify=self.fail)
