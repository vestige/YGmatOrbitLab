#!/usr/bin/env bash
# GMAT 公式 Linux (Ubuntu x64) 配布物を SourceForge から取得し、SHA-256 を検証する。
# 取得先: .cache/gmat/  （Git 管理外。Docker イメージのビルドに使う）
set -euo pipefail

GMAT_VERSION="R2026a"
TARBALL="gmat-ubuntu-x64-${GMAT_VERSION}.tar.gz"
URL="https://sourceforge.net/projects/gmat/files/GMAT/GMAT-${GMAT_VERSION}/${TARBALL}/download"
# 2026-12-15 に取得した公式配布物の SHA-256（docker/gmat/Dockerfile と一致させること）
SHA256="fe124b4a606b2e3b704a6fbb1c37b87598d5df0d18cb661c304b5f60074a7754"

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
dest_dir="$repo_root/.cache/gmat"
dest="$dest_dir/$TARBALL"
mkdir -p "$dest_dir"

verify() { echo "$SHA256  $dest" | shasum -a 256 -c - >/dev/null 2>&1; }

if [[ -f "$dest" ]] && verify; then
  echo ">> $TARBALL already downloaded and verified"
  exit 0
fi

echo ">> downloading $TARBALL (~400 MB) from SourceForge"
curl -fL --retry 3 -o "$dest.part" "$URL"
mv "$dest.part" "$dest"
if ! verify; then
  echo "error: SHA-256 mismatch for $dest" >&2
  exit 1
fi
echo ">> verified: $dest"
