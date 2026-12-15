#!/usr/bin/env bash
# GMAT Console でミッションスクリプトを 1 回実行し、出力を gmat/output/<mission>/ に置く。
#
# Usage: tools/gmat-run.sh <mission-id>        例: tools/gmat-run.sh 01-leo
#
# 環境変数:
#   GMAT_RUNNER   docker (既定) | native
#   GMAT_BIN_DIR  native 時の GMAT bin ディレクトリ
#                 例: "$HOME/Applications/GMAT R2026a/bin"（macOS 既定のインストール先）
#   GMAT_TIMEOUT  実行タイムアウト秒（既定 600）
set -euo pipefail

mission="${1:?usage: tools/gmat-run.sh <mission-id>}"
if [[ ! "$mission" =~ ^[0-9]{2}-[a-z0-9-]+$ ]]; then
  echo "error: invalid mission id: $mission" >&2
  exit 2
fi

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
script="$repo_root/gmat/scripts/$mission.script"
out_dir="$repo_root/gmat/output/$mission"
runner="${GMAT_RUNNER:-docker}"
timeout_s="${GMAT_TIMEOUT:-600}"

[[ -f "$script" ]] || { echo "error: script not found: $script" >&2; exit 2; }
rm -rf "$out_dir"
mkdir -p "$out_dir"

# macOS 標準には timeout(1) がないため、perl の alarm で代替する。
with_timeout() { perl -e 'alarm shift; exec @ARGV or die "exec: $!"' "$timeout_s" "$@"; }

run_gmat() {
case "$runner" in
  docker)
    with_timeout docker compose -f "$repo_root/compose.yaml" run --rm \
      -v "$out_dir:/work/output" gmat --run "/work/scripts/$mission.script"
    ;;
  native)
    bin_dir="${GMAT_BIN_DIR:?GMAT_BIN_DIR を GMAT の bin ディレクトリに設定してください}"
    # 公式 startup file の OUTPUT_PATH を差し替えた一時ファイルを使う（公式ファイルは変更しない）
    startup="$out_dir/gmat_startup_file.txt"
    sed -e "s|^OUTPUT_PATH .*|OUTPUT_PATH              = $out_dir/|" \
      "$bin_dir/gmat_startup_file.txt" > "$startup"
    (cd "$bin_dir" && with_timeout ./GmatConsole --startup_file "$startup" --run "$script")
    ;;
  *)
    echo "error: unknown GMAT_RUNNER: $runner" >&2; exit 2 ;;
esac
}

echo ">> GMAT ($runner) : $mission"
set +e
run_gmat 2>&1 | tee "$out_dir/console.log"
status=${PIPESTATUS[0]}
set -e

if [[ $status -ne 0 ]] || ! grep -q "^Mission run completed\." "$out_dir/console.log" \
   || grep -q -E "Interpreter Exception|Execution Failed" "$out_dir/console.log"; then
  echo "error: GMAT run failed (exit=$status). See $out_dir/console.log" >&2
  exit 1
fi
echo ">> outputs:"
ls -1 "$out_dir"
