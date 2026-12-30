# Math Foundry

Math Foundry is an experimental Huru project. This repository is the public source for [math.huru.ca](https://math.huru.ca/). It builds a static catalog of mathematical workshops. See the [site brief](docs/site-brief.md) and [component standard](docs/component-standard.md).

Run with Python 3 from the repository root. The tests also need Node.js.

```sh
python3 -m unittest discover -s scripts
python3 scripts/check_release.py
python3 scripts/build.py --private > preview.html
python3 scripts/build.py > index.html
```

Open either HTML file locally. The private preview includes every draft and must stay private. The default build shows only the title and public question for coming-soon workshops, omits other unapproved entries and checks each eligible GitHub destination anonymously, failing on errors or redirects. The Source link appears when GitHub serves this repository anonymously. A 404 for this repository alone omits the link. Other errors stop the build. Only use output from a successful build. The generated page uses inline SVG and CSS with no remote assets. It is complete without its one script, described below.

Before promoting a release, run `scripts/check_release.py` with Python 3 to resolve approved releases under `refs/tags/` (a branch alone is insufficient) and compare tags and successful build revisions via the public GitHub API. Use the run ID from the component’s `.github/workflows/ci.yml` Lean checks. The current run attempt must include exactly one job named `verify`, and it must succeed. A workflow can pass with a skipped proof job. The checker rejects runs with more than 100 jobs. Review proof evidence, rights and public visibility separately before setting approval. Publishing requires approval. Never serve the source tree.

## Website image

On pull requests and main pushes, Website runs the Python tests. To build the default page and audit the Linux amd64 image locally, run `RUNNER_TEMP=$(mktemp -d) sh site/build-image.sh` on a Docker host and attach the command and full output to the pull request. The build context contains only the generated index, the scene script and static server configuration. The audit pins the reviewed Dockerfile and server configuration by digest. Review both before updating those hashes. It compares exported files with the pinned nginx base, checks runtime settings, scans new and changed files for private markers and probes the read-only container on port 8080.

To publish the site image, run the Website workflow manually on `main` with `publish` enabled. The publish job waits for approval. The job pushes the audited local image as `ghcr.io/huru-io/math-web:sha-<commit>` and checks it again by digest. The workflow performs no deployment. Review the generated page manually for sensitive content that pattern checks could miss.

## The cards and their scenes

The page shows one card per workshop. A card says what kind of result it is, what the project adds and what Lean checked, and links once, to the repository. Readers move between cards by swiping, dragging, the arrow keys or the buttons. The scene behind the introduction follows. A molten seam crosses the stage and recasts one scene as the next.

* **N-Queens.** Queens are cast on boards and light runs along the lines they attack. Boards whose placement also works with wrapped edges close into a torus. It is the stereographic image of the Clifford torus, so squares keep their right angles and every diagonal becomes a circle.
* **Single-colour triangles.** Six dots are joined by fifteen rods, red within two groups of three and blue between them. Then the drawing lifts off the table and the two red triangles link like a chain and light up in turn. When fully lifted, the rods follow projections of great-circle arcs. On the table, the drawing raises blue rods to different heights so they can pass over one another.

The placements in `queens.json` and colourings in `triangles.json`, both in `site/scene/scenes`, are checked by `scripts/test_scene.py`. It counts the single-colour triangles in every colouring that is drawn and in the figure on the card. The animations are illustrations. They are no evidence for any result.

### Adding a workshop

Add an entry to `catalog.json`. That is enough for a card with the mark as its figure and a plain scene of steel beads. To give it more, add any of these files, named after the `id`.

* `site/scene/scenes/<id>.js` is its scene. The build finds it by name. It exports a function that receives `{coarse, shared}` and returns `parts` (three.js objects), `first` (the opening second, also shown as a still), `update({time, lean, tall, middle})` and optionally `dispose()`. Spread `shared` into the uniforms to get the light or dark setting and colours. The stage handles size, pausing, reduced motion and the change between cards.
* `site/cards/<id>.svg` is the figure on its card.
* `site/cards/<id>.html` is a dialog for a checked card, and `site/cards/<id>.<name>.html` is a further one. Give the dialog the id `try-<id>` or `try-<id>-<name>`, and put the words of its button in `data-button`. The build adds the button, hidden, and a script must show it and open the dialog. `site/scene/puzzle.js` does this for the triangles puzzle, `site/scene/squares.js` for the 4 × 4 queens puzzle and `site/scene/copies.js` for the board that builds a bigger one. The last two share `site/scene/board.js`.
* A function in `scripts/still.py` draws its first frame for readers without WebGL.

`site/scene.js` is the bundle of `site/scene/main.js`, the scenes and the used parts of three.js (MIT, license kept in the file). It is committed so that building the site needs only Python. CI rebuilds it from the lock file and compares the bytes. After editing a scene run:

```sh
cd site/scene && npm ci --ignore-scripts && npm run build
```

`scripts/build.py --script-name` prints the served name, which contains the hash of the content. The server allows scripts from its own origin only and serves no other script. Without the script all cards stand one below the other beside a still drawing from `scripts/still.py`. Readers who ask for reduced motion get one still frame per card, and everyone else has a pause button.

## Brand assets

The supplied Huru SVG inherits the page foreground when embedded. The accent is green. Fresh castings glow orange, then cool. Red and blue belong to the triangles workshop. Inter and Inter Tight use the Latin variable weight WOFF2 files from [Fontsource](https://github.com/fontsource/font-files/tree/29493df0bcd8724c4f566895fcd357dfb4b55044/fonts/variable) under the SIL Open Font License. The generator embeds both fonts and licenses in the page. Review the [mark options](docs/screens/README.md) separately from the public build.

## License

The original Math Foundry site code is licensed under the [Apache License 2.0](LICENSE). The Huru name and logo are excluded from this license.

The [NOTICE](NOTICE) lists the third-party terms. Keep the MIT notice with three.js and the SIL Open Font License with each font. The nginx image uses separately licensed software. Preserve its notices and check the source distribution requirements of its packages when redistributing the image.
