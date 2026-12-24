#!/bin/sh
set -eu
context=$1
image=$2
base=$(awk '/^FROM /{print $2}' site/Dockerfile)
work=$(mktemp -d)
cid=
cleanup() {
  if [ -n "$cid" ]; then docker rm -f "$cid" >/dev/null; fi
  rm -rf "$work"
}
trap cleanup EXIT
docker pull -q "$base"
for ref in "$base" "$image"; do
  cid=$(docker create "$ref")
  docker export "$cid" > "$work/current.tar"
  docker rm "$cid" >/dev/null
  cid=
  if [ "$ref" = "$base" ]; then mv "$work/current.tar" "$work/base.tar"; fi
done
echo "::notice::Checking image layers and filesystem"
python3 scripts/audit.py "$context" "$base" "$image" "$work/base.tar" "$work/current.tar"
echo "::notice::Checking HTTP responses"
cid=$(docker run -d --read-only --tmpfs /tmp -p 127.0.0.1::8080 "$image")
addr=$(docker port "$cid" 8080/tcp)
# A busy host resets the connection while the server is still starting.
curl --retry 8 --retry-all-errors --retry-delay 1 -fsS "http://$addr/" > "$work/page"
cmp "$context/index.html" "$work/page"
script=$(python3 scripts/build.py --script-name)
curl -fsS -D "$work/headers" "http://$addr/$script" > "$work/script"
cmp "$context/$script" "$work/script"
grep -qi "^content-type: application/javascript" "$work/headers"
grep -qi "script-src 'self';" "$work/headers"
for path in catalog.json .git/config preview.html 50x.html scene.js scene.0000000000000000.js; do
  test "$(curl -sS -o /dev/null -w '%{http_code}' "http://$addr/$path")" = 404
done
curl -sS -i "http://$addr/catalog.json" > "$work/missing"
if grep -qi "nginx/" "$work/missing"; then
  echo "::error::The error page names the version of the server"
  exit 1
fi
