# Math Foundry component standard · draft 1

One repository per reusable Lean library. A reader should be able to import its public results, identify their assumptions and reproduce a cited release from a clean checkout.

## Package boundary

For a package called Queens, use this layout.

```text
Queens.lean                 public imports
Queens/Basic.lean           definitions and conventions
Queens/Results.lean         named statements and proofs
Tests/Smoke.lean            consumer importing only Queens
Tests/Axioms.lean           #print axioms for each advertised result
lean-toolchain
lakefile.toml
lake-manifest.json
README.md
CITATION.cff
LICENSE
.github/workflows/ci.yml
```

Declare a default Lake library target matching the root module. Namespace declarations under the package name. Keep executables, benchmarks and generated data outside public imports. Explain indexing, boundary cases, quantifiers and any finite search limits in the README. Link each plain-language claim to its fully qualified statement. Separate conjectures and computations from proved results.

Pin lean-toolchain to an exact leanprover/lean4 release matching Mathlib's toolchain. Require leanprover-community/mathlib at a full Git commit in the Lake file. Commit the resolved manifest including transitive dependencies. Update all three files together in a reviewed change and rerun the checks below.

## Reproduction and CI

Run on pull requests and pushes using read-only repository access, no deployment credentials and actions pinned by commit. From a clean checkout with elan installed, record the commit, toolchain and dependency revisions. Run these commands with failure propagation.

```sh
lean --version
lake build
lake env lean -DwarningAsError=true Tests/Smoke.lean
lake env lean -DwarningAsError=true Tests/Axioms.lean
git diff --exit-code HEAD -- lean-toolchain lakefile.toml lake-manifest.json
```

Treat warnings in package sources as errors in the Lake configuration. The smoke test must use the advertised API and check at least one boundary case. Retain the build log and axiom output with the revision. For each advertised declaration compare its type with the documented claim and review the complete transitive axiom list. Permit only propext, Classical.choice and Quot.sound, or no axioms. Missing reports, sorryAx, extra assumptions or a failed check block a Checked label. Record reviewer and result in the catalog change. Recheck whenever the commit changes.

## Citation and releases

Before publication, an independent reviewer must test the exact version and scan it for leaks, reusing results only for files proven byte-identical. Check the public result afterwards.

Keep author-approved names and ordering in CFF 1.2.0 with title, message, type software, repository-code, version and date-released. Validate against the CFF schema before tagging. Include a copyable citation in the README with authors, title, version, year and immutable source link. Preserve contributors and third-party notices. Confirm redistribution rights and license before publication. Tag reviewed releases as vMAJOR.MINOR.PATCH. Breaking statement or import changes increment MAJOR.

## Catalog exchange

The site reads catalog.json at build time. Version 1 has a components array. The following draft illustrates its minimum fields.

```json
{"version":1,"components":[{"id":"queens","title":"N-Queens","kind":"Known result","contribution":"Collects known solutions.","summary":"Can n queens share an n × n board without attacking?","status":"draft","approved":false}]}
```

Use a stable lowercase repository slug as id and plain text for the rest. `kind` names the kind of result in a few words, such as “Known result, formalized”. `contribution` says in one or two plain sentences what is presented or achieved, with the source of an earlier result. Both are required, and the build fails without them. `caption` is optional and describes the figure on the card. A coming-soon entry has only `id`, `title`, `question`, `status`, `approved` and an optional `caption`. A checked entry changes status to checked and adds these required strings.

| Field | Meaning |
| --- | --- |
| commit | Full lowercase 40-digit source SHA |
| release | Tag under `refs/tags/` resolving to that SHA |
| lean | Exact v4.x.y release from lean-toolchain |
| run | Decimal run ID for the component’s Lean CI workflow at that commit |

Version 1 features one representative result per component. Use the summary to state its exact scope. The card links to `https://github.com/huru-io/{id}` and nowhere else, so the README must lead to the statement, any paper, the checks and the citation. The commit, release and run are not shown as links. `scripts/check_release.py` compares them with GitHub before a release. Escape all rendered text.

### Selecting and checking a run

Open the component’s `.github/workflows/ci.yml` run for the tagged commit. Copy the number after `/actions/runs/` into `run` as a string. A job URL also contains a number after `/job/`. That number identifies an individual job and cannot identify the workflow run.

Confirm the latest attempt completed successfully and includes exactly one successful job named `verify`. Check its logs for the build, smoke tests and axiom report. GitHub can report a successful workflow even when a proof job was skipped. After a rerun, check the latest attempt again because the run ID stays the same.

Run these offline checks from the site root to validate the catalog structure and exercise the test suite.

```sh
python3 scripts/catalog.py catalog.json
python3 -m unittest discover -s scripts
```

Before setting approved to true, record publication approval from the project owner and confirm the release, source, citation, successful CI run and axiom review match. Then run `python3 scripts/check_release.py` with network access. It queries GitHub only for approved checked entries. A branch with the release name cannot substitute for a tag.

Keep private drafts out of public source history. Before publishing the site, audit its history and generate from approved checked entries only. Verify repository visibility and anonymous access to every destination at build time. Abort public output if verification fails. Never ship the raw source manifest.
