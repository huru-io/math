import json
import re
import unittest
from html import escape
from unittest.mock import Mock, patch

from urllib.error import HTTPError

from build import ROOT, SITE_SOURCE, public, render

DRAFT = dict(id="secret", title="Unpublished", summary="<img onerror=x>", kind="K", contribution="C", status="draft", approved=False)
CHECKED = dict(id="sample", title="A & B", summary="x < y", kind="Known & kept", contribution="Adds > nothing", status="checked", approved=True,
               commit="a"*40,
               lean="v4.35.0", release="v1.0.0", run="123")


def catalog(*rows):
    return dict(version=1, components=list(rows))


class PreviewTests(unittest.TestCase):
    def test_try_button_names(self):
        page = render(json.loads((ROOT / "catalog.json").read_text()), verify=Mock())
        for puzzle in ("queens", "triangles"):
            dialog = page.split(f'id="try-{puzzle}"')[1].split("</dialog>")[0]
            name = re.search(r"<h2[^>]*>([^<]+)</h2>", dialog)[1]
            button = page.split(f'data-opens="try-{puzzle}" hidden>')[1].split("</button>")[0]
            self.assertEqual(button, f'Try it<span class="hush">. {name}</span>')

    def test_corner_rings_without_has(self):
        reading = (ROOT / "site/readings/triangles.html").read_text()
        reading = reading.split('<details class="guarantee five-dots">', 1)[0]
        self.assertEqual(reading.count('class="corners"'), 1)
        self.assertEqual(reading.count('class="answer"'), 1)
        summary = reading.split('<details>')[1].split('</summary>')[0]
        self.assertIn('<summary>Show the corners and the count', summary)
        self.assertIn('<g class="answer"', summary)
        rings = summary.split('<g class="answer"')[1].split('</g>')[0]
        self.assertEqual(re.findall(r'<circle cx="(\d+)" cy="94"', rings), ['36', '164'])
        css = (ROOT / "site/page.html").read_text()
        self.assertIn('.corners .answer{visibility:hidden}', css)
        self.assertIn('details[open] > summary > .corners .answer{visibility:visible}', css)

    def test_exclusion(self):
        self.assertEqual(render(catalog(), verify=Mock()), render(catalog(DRAFT, dict(CHECKED, approved=False)), verify=Mock()))
        self.assertIn("No published workshops yet", render(catalog(), verify=Mock()))

    def test_site_version_without_components(self):
        page = render(catalog(), verify=Mock())
        footer = page.split("<footer>")[1].split("</footer>")[0]
        self.assertRegex(footer, r"<span>Site version v[0-9]+\.[0-9]+\.[0-9]+</span>")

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

    def test_elsewhere_names_palomar_once_as_independent(self):
        page = render(catalog(), verify=Mock())
        self.assertEqual(page.count("Palomar"), 1)
        line = page.split('<div class="foot elsewhere">')[1].split("</div>")[0]
        self.assertIn('<a href="https://palomar-registry.org/" rel="noopener noreferrer">Palomar</a>, an independent public registry', line)

    def test_private(self):
        page = render(catalog(DRAFT, CHECKED), private=True, verify=self.fail)
        self.assertIn("Private preview", page)
        self.assertIn("&lt;img onerror=x&gt;", page)
        self.assertNotIn("<img", page)
        self.assertLess(page.index("A &amp; B"), page.index("Unpublished"))

    def test_destinations_are_checked(self):
        check = Mock()
        page = render(catalog(DRAFT, CHECKED), verify=check)
        self.assertEqual([call.args[0] for call in check.call_args_list], [SITE_SOURCE, "https://github.com/huru-io/sample"])
        self.assertNotIn("secret", page)
        self.assertIn("x &lt; y", page)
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
        self.assertIn("<small>Coming soon</small><h2>N-Queens</h2><p class=\"adds\">Can x &lt; y?</p>", page)
        self.assertNotIn('class="explore"', page)
        self.assertNotIn("huru-io/queens", page)
        self.assertNotIn("Draft", page)
        self.assertIn("Math Foundry is an experimental Huru project.", page)
        self.assertIn("data:image/svg+xml;base64,", page)
        for patch in [dict(summary="Draft text"), dict(approved=True), dict(url="repo")]:
            with self.assertRaises(ValueError):
                render(catalog(dict(row, **patch)))

    def test_cards(self):
        """Only the checked Queens reading links directly to the paper."""
        doc = json.loads((ROOT / "catalog.json").read_text())
        for rows in (doc["components"], [CHECKED, dict(CHECKED, id="beta", title="Beta")]):
            page = render(catalog(*rows), verify=Mock())
            self.assertEqual(page, render(catalog(*rows[::-1]), verify=Mock()))
            cards = re.findall(r'<li class="card" id="workshop-([\w-]+)".*?</li>', page, re.S)
            self.assertEqual(sorted(cards), sorted(row["id"] for row in rows))
            for row in rows:
                text = page.split(f'id="workshop-{row["id"]}"')[1].split("</li>")[0]
                links = [f'<a class="explore" href="https://github.com/huru-io/{row["id"]}" target="_blank" rel="noopener noreferrer">']
                if row["id"] == "queens" and row["status"] == "checked":
                    links.insert(0, '<a href="https://github.com/huru-io/queens/releases/download/v0.2.3/bounds.pdf">')
                self.assertEqual(re.findall(r'<a [^>]*>', text), links)
                self.assertIn(f'<span class="hush"> {escape(row["title"])} on GitHub, opens in a new tab</span>', text)
                for name in ("kind", "contribution", "title", "summary", "release", "lean"):
                    self.assertIn(escape(row[name]), text)
                self.assertIn("Lean checked the proof<span class=\"hush\">. This does not mean that the result is new", text)
                self.assertIn("<figure><svg", text)

    def test_five_steps(self):
        page = render(json.loads((ROOT / "catalog.json").read_text()), verify=Mock())
        start = '<details class="guarantee"><summary>How the guarantee works in five steps</summary>'
        self.assertEqual(page.replace("\n", "").count(start), 1)
        card = page.split('id="workshop-queens"')[1].split("</li>")[0]
        intro, rest = card.split('<details class="guarantee">')
        reading, after = rest.split("</details>", 1)
        runaway, foot = after.split("</details>")
        self.assertTrue(runaway.strip().startswith('<details class="guarantee runaway">'))
        self.assertIn("<summary>The runaway queen</summary>", runaway)
        self.assertIn("11.23095%", intro)
        self.assertEqual(re.findall(r'<span class="version">([^<]+)</span>', card),
                         ["v0.2.3 · Lean v4.35.0"])
        self.assertIn('href="https://github.com/huru-io/queens/releases/download/v0.2.3/bounds.pdf">paper (PDF, v0.2.3)</a>', reading)
        self.assertIn('class="explore"', foot)
        self.assertEqual(re.findall(r"<h3>(\d)\.", reading), list("12345"))
        self.assertIn("Checked in Lean and by hand", reading)
        self.assertIn("Lemma 2.1, proved by hand", reading)
        self.assertNotIn(start, render(catalog(dict(DRAFT, id="queens")), private=True).replace("\n", ""))

    def test_cards_replace_the_list(self):
        page = render(json.loads((ROOT / "catalog.json").read_text()), verify=Mock())
        outside = re.sub(r'<details class="guarantee">.*?</details>', '', page, flags=re.S)
        self.assertNotRegex(outside, r"Components|Workshops ↓|<section|<ol|COMING SOON|<h3")
        for anchor in re.findall(r'href="#([^"]+)"', page):
            self.assertIn(f'id="{anchor}"', page)
        ids = re.findall(r'\sid="([^"]+)"', page)
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(page.count('class="dot"'), 2)
        self.assertNotIn('class="dot"', render(catalog(CHECKED), verify=Mock()))

    def test_modest_words(self):
        page = render(json.loads((ROOT / "catalog.json").read_text()), verify=Mock())
        self.assertEqual(page.count("known 1959 result"), 2)
        self.assertIn("A classic, known result (A. W. Goodman, 1959).", page)
        self.assertIn("The previously published bound was n/60", page)
        self.assertIn("The paper is a draft, not peer reviewed.", page)
        self.assertNotRegex(page.split("</style>")[-1], r"(?i)breakthrough|discover|first ever|best known|world")

    @patch("build.urlopen")
    def test_redirect(self, request):
        response = request.return_value.__enter__.return_value
        response.getcode.return_value = 200
        response.url = SITE_SOURCE
        public(SITE_SOURCE)
        response.url = "https://github.com/login"
        with self.assertRaises(ValueError):
            public(SITE_SOURCE)
