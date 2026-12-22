"""Check public release evidence before promoting a catalog update."""
import json
from urllib.request import urlopen

from build import ROOT
from catalog import unique, validate


def fetch(url):
    with urlopen(url, timeout=20) as response:
        if response.status != 200 or response.url != url:
            raise ValueError("unexpected GitHub response")
        return json.load(response)


def check(row, get=fetch):
    repo = "huru-io/" + row["id"]
    base = "https://api.github.com/repos/" + repo
    tag = get(base + "/commits/refs/tags/" + row["release"])
    if tag["sha"] != row["commit"]:
        raise ValueError("release and commit disagree")
    run_url = base + "/actions/runs/" + row["run"]
    run = get(run_url)
    if run.get("path") != ".github/workflows/ci.yml":
        raise ValueError("expected the component Lean CI workflow")
    if (str(run["id"]) != row["run"] or run["repository"]["full_name"] != repo
            or run["head_sha"] != row["commit"] or run["conclusion"] != "success"
            or run["status"] != "completed"):
        raise ValueError("missing successful build for the release commit")

    attempt = run.get("run_attempt")
    if type(attempt) is not int or attempt < 1:
        raise ValueError("missing workflow run attempt")
    result = get(f"{run_url}/attempts/{attempt}/jobs?per_page=100")
    jobs = result["jobs"]
    if len(jobs) != result["total_count"]:
        raise ValueError("incomplete job list")
    proof = [job for job in jobs if job["name"] == "verify"]
    if len(proof) != 1 or proof[0].get("conclusion") != "success":
        raise ValueError("expected one successful verify job")


def main(doc):
    validate(doc)
    for row in doc["components"]:
        if row["approved"] and row["status"] == "checked":
            check(row)


if __name__ == "__main__":
    main(json.loads((ROOT / "catalog.json").read_text(), object_pairs_hook=unique))
