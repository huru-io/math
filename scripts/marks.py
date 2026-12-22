"""Render mark studies, separate from the website build."""
from build import ROOT, BRAND, fonts

options = [
    ("sigma", "A", "Sigma anvil", "A summation sign with the flared shoulders of an anvil."),
    ("pour", "B", "Crucible", "Three drops of molten metal form the therefore sign."),
    ("crown", "C", "Cast queen", "A crown cut from a single block, with a square turned on its point."),
]
logo = (BRAND / "huru.svg").read_text().replace("#fff", "currentColor")
print(f"""<!doctype html><meta charset="utf-8"><title>Math Foundry marks</title>
<style>{fonts()}
*{{box-sizing:border-box;margin:0}}
body{{font:16px Inter;background:#ebebeb;color:#0a0a0a;padding:40px}}
h1,h2,b{{font:560 44px 'Inter Tight';letter-spacing:-.045em}}
h1{{margin-bottom:26px}} h2{{font-size:26px;margin-bottom:12px}}
article{{display:grid;grid-template-columns:26% 37% 37%;margin:14px 0;background:white;border-radius:20px;overflow:hidden}}
section,aside{{padding:26px;display:flex;flex-direction:column;justify-content:center}}
aside{{background:#f8f8f8;line-height:1.5;color:#4d4d4d}}h2{{color:#0a0a0a}}
.dark{{background:#121212;color:white}}
div{{display:flex;align-items:center;gap:12px}}
.samples{{gap:26px;margin-bottom:24px;align-items:baseline}}
span{{font-size:13px;opacity:.72}} b{{font-size:26px}}
</style><h1>Math Foundry &nbsp;·&nbsp; Mark studies</h1>""")
for slug, letter, name, caption in options:
    raw = (ROOT / f"docs/marks/{slug}.svg").read_text()
    mark = raw.split("<style>")[0] + raw.split("</style>")[1]
    def icon(size):
        return mark.replace("<svg ", f'<svg width="{size}" height="{size}" fill="currentColor" ')
    print(f"<article><aside><h2>{letter} &nbsp; {name}</h2>{caption}</aside>")
    for theme in ("light", "dark"):
        print(f"""<section class="{theme}">
        <div class="samples">{icon(88)}{icon(32)}{icon(16)}<span>88 / 32 / 16 px</span></div>
        <div>{logo.replace('<svg ', '<svg height="24" ')} · {icon(28)}<b>Math Foundry</b></div>
        </section>""")
    print("</article>")
