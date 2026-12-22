"""Validate the source manifest. Never writes public output."""
import json
import re
import sys
from pathlib import Path


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate JSON key")
    return result


def validate(doc):
    if (type(doc) != dict or set(doc) != {"version", "components"}
            or type(doc["version"]) != int or doc["version"] != 1
            or type(doc["components"]) != list):
        raise ValueError("expected a version 1 catalog")
    seen = set()
    for i, entry in enumerate(doc["components"]):
        fields = {"id", "title", "summary", "status", "approved"}
        if type(entry) != dict:
            raise ValueError(f"invalid component {i}")
        if entry.get("status") == "checked":
            fields.update(["commit", "release", "lean", "statement", "module", "run"])
            if "asset" in entry:
                fields.add("asset")
        elif entry.get("status") == "coming-soon" and entry.get("approved") is False:
            fields.remove("summary")
            fields.add("question")
        elif entry.get("status") != "draft" or entry.get("approved") is not False:
            raise ValueError(f"invalid draft {i}")
        if entry.get("status") == "checked" and "readings" in entry:
            readings = entry["readings"]
            if (type(readings) != dict or not readings
                    or any(type(anchor) != str
                           or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", anchor)
                           or type(label) != str or not label.strip() or not label.isprintable()
                           for anchor, label in readings.items())):
                raise ValueError(f"invalid readings at {i}")
            fields.add("readings")
        if (set(entry) != fields or type(entry["approved"]) != bool
                or any(type(entry[k]) != str or not entry[k].strip()
                       or not entry[k].isprintable() for k in fields - {"approved", "readings"})):
            raise ValueError(f"invalid fields at {i}")
        slug = entry["id"]
        if slug in seen or not re.fullmatch(r"[a-z][a-z0-9]*(?:-[a-z0-9]+)*", slug):
            raise ValueError(f"duplicate or invalid id at {i}")
        seen.add(slug)
        if entry["status"] == "checked":
            patterns = {
                "commit": r"[0-9a-f]{40}",
                "release": r"v[0-9]+\.[0-9]+\.[0-9]+",
                "lean": r"v4\.[0-9]+\.[0-9]+",
                "statement": r"[A-Za-z_][A-Za-z_0-9']*(?:\.[A-Za-z_][A-Za-z_0-9']*)+",
                "module": r"(?:[A-Za-z_][A-Za-z_0-9]*/)*[A-Za-z_][A-Za-z_0-9]*\.lean",
                "run": r"[1-9][0-9]*",
            }
            if "asset" in entry:
                patterns["asset"] = r"[a-zA-Z0-9][a-zA-Z0-9_-]*\.pdf"
            for key, pattern in patterns.items():
                if not re.fullmatch(pattern, entry[key]):
                    raise ValueError(f"invalid {key} at {i}")


if __name__ == "__main__":
    with Path(sys.argv[1]).open(encoding="utf-8") as f:
        validate(json.load(f, object_pairs_hook=unique))
