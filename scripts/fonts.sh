#!/usr/bin/env bash
# Rebuilds fonts/ from google/fonts: pins the axes the designs were drawn with
# (Google Fonts serves Bricolage at opsz=14 unless asked otherwise), keeps Latin only, writes WOFF2.
# Run from the repo root: nix-shell -p 'python3.withPackages(p: [p.fonttools p.brotli])' --run scripts/fonts.sh
set -euo pipefail
rev=d50d12f162efc7bde4ce60f64b03949c56c9f317
src=https://raw.githubusercontent.com/google/fonts/$rev/ofl
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
unicodes='U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A,U+20AC,U+2122'

curl -fsSLo "$tmp/bricolage.ttf" "$src/bricolagegrotesque/BricolageGrotesque%5Bopsz,wdth,wght%5D.ttf"
curl -fsSLo "$tmp/spline.ttf" "$src/splinesansmono/SplineSansMono%5Bwght%5D.ttf"
mkdir -p fonts
curl -fsSLo fonts/OFL-BricolageGrotesque.txt "$src/bricolagegrotesque/OFL.txt"
curl -fsSLo fonts/OFL-SplineSansMono.txt "$src/splinesansmono/OFL.txt"

fonttools varLib.instancer -q "$tmp/bricolage.ttf" opsz=14 wght=800 wdth=100 -o "$tmp/bricolage-800.ttf"
fonttools varLib.instancer -q "$tmp/spline.ttf" wght=500:700 -o "$tmp/spline-500-700.ttf"
pyftsubset "$tmp/bricolage-800.ttf" --unicodes="$unicodes" --flavor=woff2 --output-file=fonts/BricolageGrotesque-ExtraBold.woff2
pyftsubset "$tmp/spline-500-700.ttf" --unicodes="$unicodes" --flavor=woff2 --output-file=fonts/SplineSansMono-500-700.woff2
