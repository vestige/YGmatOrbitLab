#!/usr/bin/env bash
# macOS 版 GMAT GUI を起動する（GMAT R2026a を事前にインストールしておくこと）。
# 起動後、File > Open で表示されるスクリプトを開き、Run (F5) で実行する。
set -euo pipefail

mission="${MISSION:-01-leo}"
repo_root="$(cd "$(dirname "$0")/.." && pwd)"
script="$repo_root/gmat/scripts/$mission.script"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "このスクリプトは macOS 専用です。Linux/Windows は docs/setup.md を参照してください。" >&2
  exit 1
fi

app="${GMAT_APP:-}"
if [[ -z "$app" ]]; then
  for candidate in "$HOME"/Applications/GMAT*/bin/GMAT-*.app /Applications/GMAT*/bin/GMAT-*.app; do
    [[ -d "$candidate" ]] && { app="$candidate"; break; }
  done
fi
if [[ -z "$app" || ! -d "$app" ]]; then
  echo "GMAT.app が見つかりません。docs/setup.md の「macOS に GMAT GUI をインストール」を参照し、" >&2
  echo "インストール後に再実行するか GMAT_APP=/path/to/GMAT-R2026a_Beta.app を指定してください。" >&2
  exit 1
fi

echo ">> launching: $app"
open "$app"
echo ">> GMAT の File > Open で次のスクリプトを開いてください:"
echo "   $script"
