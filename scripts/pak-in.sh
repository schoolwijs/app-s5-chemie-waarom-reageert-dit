#!/bin/sh
# Pakt de app in als zip voor Schoolwijs: dist/<id>.zip met index.html, schoolwijs.json en cover.svg bovenaan.
# Gebruik: sh scripts/pak-in.sh
set -eu
cd "$(dirname "$0")/.."
id=$(node -p "require('./app/schoolwijs.json').id")
node --test test/ >/dev/null
# elk bestand heeft een extensie (Schoolwijs weigert bestanden zonder)
bad=$(cd app && find . -type f ! -name '.*' ! -name '*.*')
[ -z "$bad" ] || { echo "Bestanden zonder extensie: $bad" >&2; exit 1; }
mkdir -p dist
rm -f "dist/$id.zip"
(cd app && zip -q -r -X "../dist/$id.zip" . -x '.*' -x '*/.*')
echo "dist/$id.zip ($(du -k "dist/$id.zip" | cut -f1) kB)"
unzip -Z1 "dist/$id.zip"
