#!/bin/sh
set -eu
context="${RUNNER_TEMP:?set RUNNER_TEMP to a clean temporary directory}/math-site"
mkdir "$context"
python3 scripts/build.py > "$context/index.html"
cp site/scene.js "$context/$(python3 scripts/build.py --script-name)"
cp site/default.conf "$context/"
python3 scripts/audit.py "$context"
echo "::notice::Building website image"
docker build -f site/Dockerfile -t math-web:check "$context"
echo "::notice::Exporting filesystems"
sh site/check-image.sh "$context" math-web:check
