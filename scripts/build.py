"""Generate one offline HTML preview on stdout."""
import argparse
import hashlib
from base64 import b64encode
import json
from html import escape
from pathlib import Path
from string import Template
from urllib.error import HTTPError
from urllib.request import urlopen

from catalog import unique, validate
from still import draw

ROOT = Path(__file__).resolve().parents[1]


BRAND = ROOT / "site/brand"
SITE_SOURCE = "https://github.com/huru-io/math"
SCENE = ROOT / "site/scene.js"


def script_name(data):
    """The served name changes with the content, so a cached copy is never stale."""
    return f"scene.{hashlib.sha256(data).hexdigest()[:16]}.js"


def fonts():
    styles = []
    for slug, name in [("inter", "Inter"), ("inter-tight", "Inter Tight")]:
        data = b64encode((BRAND / f"{slug}.woff2").read_bytes()).decode()
        license_text = (BRAND / f"{slug}-LICENSE").read_text()
        styles.append(f"""/* {license_text} */
@font-face{{font-family:'{name}';font-weight:100 900;font-display:swap;
src:url(data:font/woff2;base64,{data}) format('woff2')}}""")
    return "\n".join(styles)


def public(url):
    with urlopen(url, timeout=10) as response:
        destination_ok = response.url == url
        if "/releases/download/" in url and url.endswith(".pdf"):
            destination_ok |= response.url.startswith("https://release-assets.githubusercontent.com/")
            if response.read(5) != b"%PDF-":
                raise ValueError("expected a release PDF")
        if response.getcode() != 200 or not destination_ok:
            raise ValueError("destination unavailable anonymously")


def render(doc, private=False, verify=public):
    validate(doc)
    source_link = f'<a href="{SITE_SOURCE}">Source</a>'
    if not private:
        try:
            verify(SITE_SOURCE)
        except HTTPError as error:
            if error.code != 404 or error.url != SITE_SOURCE:
                raise
            source_link = ""
    items = []
    for row in sorted(doc["components"], key=lambda r: r["title"].casefold()):
        if row["status"] == "coming-soon":
            items.append(f'''<li><span class="number">{len(items)+1:02}</span>
<div><h3>{escape(row["title"])}</h3><p>{escape(row["question"])}</p></div><small>COMING SOON</small></li>''')
            continue
        if not private and not row["approved"]:
            continue
        slug = row["id"]
        repo = f"https://github.com/huru-io/{slug}"
        detail = ""
        status = "Draft"
        if not private:
            verify(repo)
        if row["status"] == "checked":
            status = "Checked"
            source = f'{repo}/blob/{row["commit"]}'
            links = [(f'{source}/{row["module"]}', row["statement"]),
                     (f'{repo}/actions/runs/{row["run"]}', 'Build'),
                     (f'{source}/CITATION.cff', 'Citation'),
                     (f'{repo}/tree/{row["release"]}', row['release'])]
            if "asset" in row:
                links.append((f'{repo}/releases/download/{row["release"]}/{row["asset"]}', 'Paper (PDF)'))
            if "readings" in row:
                readme = f"{source}/README.md"
                if not private:
                    verify(readme)
                links.extend((f"{readme}#{anchor}", title)
                             for anchor, title in row["readings"].items())
            if not private:
                for url, _ in links:
                    if "#" in url:
                        continue
                    verify(url)
            detail = '<div class="links">' + ''.join(
                f'<a href="{url}">{escape(text)}</a>' for url, text in links
            ) + f'</div><code>Lean {row["lean"]}</code>'
        items.append(f'''<li id="workshop-{slug}">
<span class="number">{len(items)+1:02}</span>
<div><h3><a href="{repo}">{escape(row["title"])} ↗</a></h3>
<p>{escape(row["summary"])}</p>{detail}</div><small>{status}</small></li>''')
    entries = '<ol>' + ''.join(items) + '</ol>' if items else (
        '<p class="empty">No published workshops yet.</p>')
    discs = ''.join(f'<circle cx="{32*i+16}" cy="{32*r-16}" r="9"/>'
                    for i, r in enumerate([1, 5, 8, 6, 3, 7, 2, 4]))
    icon = (ROOT / "docs/marks/sigma.svg").read_text()
    mark = icon.split("<style>")[0] + icon.split("</style>")[1]
    return Template((ROOT / "site/page.html").read_text(encoding="utf8")).substitute(
        source_link=source_link, mark=mark, favicon=b64encode(icon.encode()).decode(),
        fonts=fonts(), logo=(BRAND / "huru.svg").read_text().replace("#fff", "currentColor"),
        discs=discs, still=draw(), script=script_name(SCENE.read_bytes()), entries=entries, label="Private preview" if private else "Public index")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--private", action="store_true", help="include unapproved entries")
    parser.add_argument("--script-name", action="store_true", help="print the scene's served name and stop")
    args = parser.parse_args()
    if args.script_name:
        print(script_name(SCENE.read_bytes()))
        raise SystemExit
    doc = json.loads((ROOT / "catalog.json").read_text(encoding="utf8"), object_pairs_hook=unique)
    print(render(doc, args.private))
