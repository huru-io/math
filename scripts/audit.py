"""Compare exported files without extracting an untrusted archive."""
import hashlib
import json
import re
import subprocess
import sys
import tarfile
from pathlib import Path

from build import script_name
from catalog import validate, unique

HTML = "usr/share/nginx/html/index.html"
CONF = "etc/nginx/conf.d/default.conf"
# The page may load one script of ours, by the name its content gives it.
SCRIPT = re.compile(rb'<script src="(scene\.[0-9a-f]{16}\.js)" defer fetchpriority="low"></script>')
FOLDER = "usr/share/nginx/html/"
LEAK = re.compile(rb"private preview|\.svc\.cluster\.local|/(?:home|users)/|"
                  rb"gh[pousr]_[a-z0-9]{20,}|github_pat_|AKIA[A-Z0-9]{16}|"
                  rb"-----BEGIN [A-Z ]*PRIVATE KEY-----", re.I)


# Fingerprint blocked identifiers so the source does not disclose them.
BLOCKED = {
    "1f5b2f17cc08c27f0cb8a3e7c38f070dc93ae96172f0364d049cc6c53ce26d83",
    "efe693ce13c4949efccb147a048ff2789a553e73cb3cc27f63a81c77bbbf17e9",
}


def unsafe(data):
    if LEAK.search(data):
        return True
    lower = data.lower()
    return any(hashlib.sha256(lower[i:i+size]).hexdigest() in BLOCKED
               for size in (8, 9) for i in range(len(lower) - size + 1))


def check_script(data):
    text = data.decode("utf8")
    urls = set(re.findall(r"(?:https?:|wss?:)?//[\w-]+\.[\w.-]+[^\s\"'`)]*", text)) - {"http://www.w3.org/1999/xhtml"}
    if urls:
        raise ValueError(f"external address in script: {sorted(urls)[:3]}")
    if unsafe(data) or re.search(r"\beval\s*\(|\bnew Function\b|\bimport\s*\(|importScripts|XMLHttpRequest|"
                                 r"\bfetch\s*\(|sendBeacon|WebSocket|EventSource|huru-io/", text):
        raise ValueError("unsafe or private content in script")


def check_page(page, allowed, script=None):
    if script is not None:
        if SCRIPT.findall(page) != [script.encode()]:
            raise ValueError("expected exactly one fingerprinted script")
        page = SCRIPT.sub(b"", page)
    if unsafe(page) or re.search(rb"<(?:script|iframe|object|embed|form)\b|"
                                      rb"\son\w+\s*=|javascript:|<!--", page, re.I):
        raise ValueError("unsafe or private content")
    page = page.replace(b'<a href="https://github.com/huru-io/math">Source</a>', b"", 1)
    for slug in re.findall(rb"huru-io/([\w.-]+)", page, re.I):
        if slug.decode() not in allowed:
            raise ValueError("unapproved repository")


def snapshot(path, allowed, baseline=None, script=None):
    result = {}
    with tarfile.open(path) as archive:
        for item in archive:
            name = item.name
            if item.isdir():
                continue
            if name in result:
                raise ValueError("duplicate image path")
            data = archive.extractfile(item).read() if item.isfile() else b""
            result[name] = (item.type, item.linkname, hashlib.sha256(data).digest())
            if baseline is None or (name not in (HTML, CONF, FOLDER + str(script)) and baseline.get(name) == result[name]):
                continue
            if unsafe(data) or unsafe(name.encode()):
                raise ValueError(f"leak marker in image at {name}")
            if name == HTML:
                check_page(data, allowed, script)
            elif script and name == FOLDER + script:
                check_script(data)
            elif re.search(rb"huru-io/[\w-]+", data, re.I):
                raise ValueError("repository reference outside HTML")
    return result


def compare(base, image, context, script=None):
    expected = base.copy()
    files = [(HTML, "index.html"), (CONF, "default.conf")]
    if script:
        files.append((FOLDER + script, script))
    for name, src in files:
        expected[name] = (tarfile.REGTYPE, "", hashlib.sha256((context / src).read_bytes()).digest())
    if image != expected:
        changed = sorted(k for k in image.keys() | expected.keys() if image.get(k) != expected.get(k))
        raise ValueError(f"unexpected file changes ({len(changed)}): {changed[:5]}")


def inspect(ref):
    return json.loads(subprocess.check_output(["docker", "image", "inspect", ref]))[0]


if __name__ == "__main__":
    def annotate(kind, error, trace):
        if isinstance(error, ValueError):
            print("::error::" + str(error).replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D"))
        sys.__excepthook__(kind, error, trace)
    sys.excepthook = annotate
    if hashlib.sha256(Path("site/Dockerfile").read_bytes()).hexdigest() != (
            "7cc1cb2e990ffa91e163add026e192aa265ff114e602f25205f82b7dea471559"):
        raise ValueError("review changes to site/Dockerfile before updating its digest")
    if hashlib.sha256(Path("site/default.conf").read_bytes()).hexdigest() != (
            "d220e14a063cbbb2b22b75eb784dc151302c6dbfc82ff57ffd381cb35a805c9e"):
        raise ValueError("review changes to site/default.conf before updating its digest")
    context = Path(sys.argv[1])
    doc = json.loads(Path("catalog.json").read_text(), object_pairs_hook=unique)
    validate(doc)
    allowed = {c["id"] for c in doc["components"] if c["approved"]}
    scripts = sorted(p.name for p in context.glob("*.js"))
    if len(scripts) != 1 or scripts[0] != script_name((context / scripts[0]).read_bytes()):
        raise ValueError("expected one script named after its content")
    script = scripts[0]
    check_script((context / script).read_bytes())
    check_page((context / "index.html").read_bytes(), allowed, script)
    if len(sys.argv) > 2:
        base, image = map(inspect, sys.argv[2:4])
        layers = base["RootFS"]["Layers"]
        built = image["RootFS"]["Layers"]
        if built[:len(layers)] != layers or len(built) != len(layers) + 2:
            raise ValueError("unexpected image layers")
        if image["Config"]["User"] != "101":
            raise ValueError("expected unprivileged server")
        for key in ("Entrypoint", "Cmd", "Env"):
            if image["Config"][key] != base["Config"][key]:
                raise ValueError("runtime override")
        baseline = snapshot(sys.argv[4], allowed)
        compare(baseline, snapshot(sys.argv[5], allowed, baseline, script), context, script)
