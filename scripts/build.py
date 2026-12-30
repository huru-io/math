"""Generate one offline HTML preview on stdout."""
import argparse
import hashlib
from base64 import b64encode
import json
import re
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
        if response.getcode() != 200 or response.url != url:
            raise ValueError("destination unavailable anonymously")


def sigma():
    icon = (ROOT / "docs/marks/sigma.svg").read_text()
    return icon.split("<style>")[0] + icon.split("</style>")[1]


def figure(slug):
    """The workshop's drawing from site/cards, or the mark when it has none."""
    path = ROOT / f"site/cards/{slug}.svg"
    return path.read_text(encoding="utf8").strip() if path.exists() else sigma().replace("<svg ", '<svg class="mark" aria-hidden="true" ')


def puzzles(row):
    """The dialogs from site/cards that let a visitor try something on a checked card: <id>.html, then <id>.<name>.html."""
    folder = ROOT / "site/cards"
    paths = [*folder.glob(f"{row['id']}.html"), *sorted(folder.glob(f"{row['id']}.*.html"))]
    return [path.read_text(encoding="utf8").strip() for path in paths] if row["status"] == "checked" else []


def attempt(dialog):
    """The button that opens a dialog. It stays hidden until the script runs."""
    slug, label = re.match(r'<dialog class="puzzle" id="(try-[a-z-]+)" data-button="([^"]+)"', dialog).groups()
    if label == "Try it":
        title = re.search(r'<h2[^>]*>([^<]+)</h2>', dialog)[1]
        label += f'<span class="hush">. {title}</span>'
    return f'<button class="pill try" type="button" aria-haspopup="dialog" data-opens="{slug}" hidden>{label}</button>'


def icon(path):
    return f'<svg class="icon" viewBox="0 0 12 12" aria-hidden="true"><path d="{path}"/></svg>'


TICK, OUT = icon("M1.5 6.5l3 3 6-7"), icon("M3 9l6-6M4 3h5v5")


def card(row):
    """Render the workshop, its optional reading and the repository link."""
    slug, title = row["id"], escape(row["title"])
    reading = ""
    if row["status"] == "coming-soon":
        kind, body, foot = "Coming soon", f'<p class="adds">{escape(row["question"])}</p>', ""
    else:
        kind = escape(row["kind"])
        body = f'<p class="adds">{escape(row["contribution"])}</p><p>{escape(row["summary"])}</p>'
        proof = "Draft"
        if row["status"] == "checked":
            if slug in ("queens", "triangles"):
                reading = (ROOT / f"site/readings/{slug}.html").read_text(encoding="utf8").strip()
            proof = (f'<span class="proof">{TICK}Lean checked the proof<span class="hush">. This does not mean that the result is new '
                     f'or peer reviewed.</span></span><span class="version">{row["release"]} · Lean {row["lean"]}</span>')
        foot = (f'<div class="foot"><div>{proof}</div><a class="explore" href="https://github.com/huru-io/{slug}" target="_blank" '
                f'rel="noopener noreferrer">Explore<span class="hush"> {title} on GitHub, opens in a new tab</span>{OUT}</a></div>')
    dialogs = puzzles(row)
    attempts = "".join(map(attempt, dialogs))
    if slug == "queens" and reading:
        # Share the computed table with visitors who cannot open the dialog.
        counts = re.search(r'<div class="square-counts">.*?</div>', dialogs[0], re.S)[0]
        reading += f'<noscript>{counts}</noscript>'
    caption = f'<figcaption>{escape(row.get("caption", ""))}{attempts}</figcaption>' if "caption" in row or attempts else ""
    return (f'<li class="card" id="workshop-{slug}" data-workshop="{slug}" data-title="{title}">'
            f'<figure>{figure(slug)}{caption}</figure>'
            f'<div class="words"><small>{kind}</small><h2>{title}</h2>{body}</div>{reading}{foot}</li>')


def picker(rows):
    if not rows:
        return '<p class="empty">No published workshops yet.</p>'
    steps = ""
    if len(rows) > 1:
        dots = "".join(f'<button class="dot" type="button" aria-label="Card {i} of {len(rows)}: {escape(row["title"])}"></button>'
                       for i, row in enumerate(rows, 1))
        steps = (f'<div class="steps" hidden><button class="step" type="button" aria-label="Previous card">{icon("M8 1L3 6l5 5")}</button>'
                 f'{dots}<button class="step" type="button" aria-label="Next card">{icon("M4 1l5 5-5 5")}</button></div>'
                 '<span class="hush said" role="status"></span>')
    return ('<div class="picker" role="group" aria-label="Workshops"><ul class="cards" tabindex="0" aria-label="Workshop cards">'
            + "\n".join(map(card, rows)) + f'</ul>{steps}</div>')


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
    rows = [row for row in sorted(doc["components"], key=lambda r: r["title"].casefold())
            if private or row["approved"] or row["status"] == "coming-soon"]
    if not private:
        for row in rows:
            if row["status"] != "coming-soon":
                verify(f"https://github.com/huru-io/{row['id']}")
    drawings = "".join(f'<svg class="still{"" if i else " on"}" data-workshop="{slug}" viewBox="0 0 1000 1000">{draw(slug)}</svg>'
                       for i, slug in enumerate([row["id"] for row in rows] or [""]))
    return Template((ROOT / "site/page.html").read_text(encoding="utf8")).substitute(
        source_link=source_link, mark=sigma(), favicon=b64encode((ROOT / "docs/marks/sigma.svg").read_bytes()).decode(),
        fonts=fonts(), logo=(BRAND / "huru.svg").read_text().replace("#fff", "currentColor"),
        picker=picker(rows), puzzles="\n".join(dialog for row in rows for dialog in puzzles(row)), stills=drawings,
        script=script_name(SCENE.read_bytes()), label="<small>Private preview</small>" if private else "")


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
