# Math Foundry

Math Foundry is an experimental Huru project. This repository is the public source for [math.huru.ca](https://math.huru.ca/). It builds a static catalog of mathematical workshops. See the [site brief](docs/site-brief.md) and [component standard](docs/component-standard.md).

Run with Python 3 from the repository root.

```sh
python3 -m unittest discover -s scripts
python3 scripts/check_release.py
python3 scripts/build.py --private > preview.html
python3 scripts/build.py > index.html
```

Open either HTML file locally. The private preview includes every draft and must stay private. The default build shows only the title and public question for coming-soon workshops, omits other unapproved entries and checks each eligible GitHub destination anonymously, failing on errors or redirects. The Source link appears when GitHub serves this repository anonymously. A 404 for this repository alone omits the link. Other errors stop the build. Only use output from a successful build. The generated page uses inline SVG and CSS with no remote assets. It is complete without its one script, the scene below.

Before promoting a release, run `scripts/check_release.py` with Python 3 to resolve approved releases under `refs/tags/` (a branch alone is insufficient) and compare tags and successful build revisions via the public GitHub API. Use the run ID from the component’s `.github/workflows/ci.yml` Lean checks. The current run attempt must include exactly one job named `verify`, and it must succeed. A workflow can pass with a skipped proof job. The checker rejects runs with more than 100 jobs. Review proof evidence, rights and public visibility separately before setting approval. Publishing requires approval from the project owner. Never serve the source tree.

## Website image

On pull requests and main pushes, Website runs the Python tests. To build the default page and audit the Linux amd64 image locally, run `RUNNER_TEMP=$(mktemp -d) sh site/build-image.sh` on a Docker host and attach the command and full output to the pull request. The build context contains only the generated index, the scene script and static server configuration. The audit pins the reviewed Dockerfile and server configuration by digest. Review both before updating those hashes. It compares exported files with the pinned nginx base, checks runtime settings, scans new and changed files for private markers and probes the read-only container on port 8080.

To publish the site image, run the Website workflow manually on `main` with `publish` enabled. The publish job waits for owner approval. The job pushes the audited local image as `ghcr.io/huru-io/math-web:sha-<commit>` and checks it again by digest. The workflow performs no deployment. Review the generated page manually for sensitive content that pattern checks could miss.

## The scene

Behind the introduction, queens are cast on boards and light runs along the lines they attack. Boards whose placement also works with wrapped edges close into a torus. It is the stereographic image of the Clifford torus, so squares keep their right angles and every diagonal becomes a circle. The placements in `site/scene/placements.json` are checked by `scripts/test_scene.py`. The animation is an illustration. It is no evidence for any result.

`site/scene.js` is the bundle of `site/scene/main.js` and the used parts of three.js (MIT, license kept in the file). It is committed so that building the site needs only Python. CI rebuilds it from the lock file and compares the bytes. After editing the scene run:

```sh
cd site/scene && npm ci --ignore-scripts && npm run build
```

`scripts/build.py --script-name` prints the served name, which contains the hash of the content. The server allows scripts from its own origin only and serves no other script. Opening the page from disk without the script shows the still drawing from `scripts/still.py`. Readers who ask for reduced motion get one still frame, and everyone else has a pause button.

## Brand assets

The supplied Huru SVG inherits the page foreground when embedded. The only accent is green. Freshly cast queens and lines glow orange, then cool. Inter and Inter Tight use the Latin variable weight WOFF2 files from [Fontsource](https://github.com/fontsource/font-files/tree/29493df0bcd8724c4f566895fcd357dfb4b55044/fonts/variable) under the SIL Open Font License. The generator embeds both fonts and licenses in the page. Review the [screens and mark options](docs/screens/README.md) separately from the public build.

## License

The original Math Foundry site code is licensed under the [Apache License 2.0](LICENSE). The Huru name and logo are excluded from this license.

The [NOTICE](NOTICE) lists the third-party terms. Keep the MIT notice with three.js and the SIL Open Font License with each font. The nginx image uses separately licensed software. Preserve its notices and check the source distribution requirements of its packages when redistributing the image.
