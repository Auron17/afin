#!/bin/sh
# Brauzerdagi sinov sahifasini yig'adi: sh preview/build.sh <chiqish papkasi>
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
out=${1:?chiqish papkasini yozing}
work=$(mktemp -d)
cd "$root"
CI=1 npx expo export -p web --output-dir "$work"
mkdir -p "$out"
cp "$root/preview/index.html" "$root/preview/app.html" "$out/"
cp "$work"/_expo/static/js/web/index-*.js "$out/app.js"
