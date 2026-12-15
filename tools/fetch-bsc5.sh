#!/usr/bin/env bash
# Fetch the Yale Bright Star Catalogue (BSC5, CDS/ADC V/50) into .cache/bsc5/.
# Only needed to regenerate frontend/src/data/bright-stars.json (make stars).
set -euo pipefail

cd "$(dirname "$0")/.."
DEST=.cache/bsc5
BASE=https://vizier.cfa.harvard.edu/ftp/cats/V/50
mkdir -p "$DEST"

fetch() {
  local name=$1 sha=$2
  if [[ ! -f "$DEST/$name" ]]; then
    echo "downloading $BASE/$name"
    curl -fsSL -o "$DEST/$name.part" "$BASE/$name"
    mv "$DEST/$name.part" "$DEST/$name"
  fi
  echo "$sha  $DEST/$name" | shasum -a 256 -c -
}

fetch ReadMe 44fd9c73e2eecad0beb47bdfa3f01c60fd43f93d6964198e31fcd48732de5b33
fetch catalog.gz 3dc44b1e90be8fbe5bcc7656032560f51275f985c7e3f783c9028e1838ec7bed
