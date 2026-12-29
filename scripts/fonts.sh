#!/usr/bin/env bash
# Rebuilds fonts/ from google/fonts: pins the axes the designs were drawn with
# (Google Fonts serves an axis at its registry default unless asked: opsz=14, wdth=100),
# keeps only the weights the cards use, Latin only, WOFF2.
# Run from the repo root: nix-shell -p 'python3.withPackages(p: [p.fonttools p.brotli])' --run scripts/fonts.sh
set -euo pipefail
rev=d50d12f162efc7bde4ce60f64b03949c56c9f317
src=https://raw.githubusercontent.com/google/fonts/$rev/ofl
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
unicodes='U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A,U+20AC,U+2122'
mkdir -p fonts

# font <google/fonts folder> <file in it> <output name> <licence name> [instancer axes...]
font() {
  local dir=$1 file=$2 out=$3 licence=$4
  shift 4
  curl -fsSLo "$tmp/in.ttf" "$src/$dir/$(printf '%s' "$file" | sed 's/\[/%5B/; s/\]/%5D/')"
  curl -fsSLo "fonts/OFL-$licence.txt" "$src/$dir/OFL.txt"
  if [ $# -gt 0 ]; then
    fonttools varLib.instancer -q "$tmp/in.ttf" "$@" -o "$tmp/pinned.ttf"
  else
    cp "$tmp/in.ttf" "$tmp/pinned.ttf"
  fi
  pyftsubset "$tmp/pinned.ttf" --unicodes="$unicodes" --flavor=woff2 --output-file="fonts/$out.woff2"
}

font bricolagegrotesque 'BricolageGrotesque[opsz,wdth,wght].ttf' BricolageGrotesque-ExtraBold BricolageGrotesque opsz=14 wght=800 wdth=100
font splinesansmono 'SplineSansMono[wght].ttf' SplineSansMono-500-700 SplineSansMono wght=500:700
font archivo 'Archivo[wdth,wght].ttf' Archivo-500-900 Archivo wdth=100 wght=500:900
font familjengrotesk 'FamiljenGrotesk[wght].ttf' FamiljenGrotesk-500-700 FamiljenGrotesk wght=500:700
font jersey15 'Jersey15-Regular.ttf' Jersey15-Regular Jersey15
