#!/usr/bin/env bash
# GMAT Console でミッションスクリプトを 1 回実行し、出力を gmat/output/<mission>/ に置く。
#
# Usage: tools/gmat-run.sh <mission-id>        例: tools/gmat-run.sh 01-leo
#        tools/gmat-run.sh --script <file> --out <dir>
#          任意のスクリプトを実行し、出力を <dir> に置く（Phase 3 のバックエンドが使う）
#
# 環境変数:
#   GMAT_RUNNER   docker (既定) | native
#   GMAT_BIN_DIR  native 時の GMAT bin ディレクトリ
#                 例: "$HOME/Applications/GMAT R2026a/bin"（macOS 既定のインストール先）
#   GMAT_TIMEOUT  実行タイムアウト秒（既定 600）
set -euo pipefail

usage="usage: tools/gmat-run.sh <mission-id> | --script <file> --out <dir>"
repo_root="$(cd "$(dirname "$0")/.." && pwd)"

if [[ "${1:-}" == "--script" ]]; then
  [[ $# -eq 4 && "$3" == "--out" ]] || { echo "$usage" >&2; exit 2; }
  [[ -f "$2" ]] || { echo "error: script not found: $2" >&2; exit 2; }
  script="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
  # 任意の出力先は消さない。空でなければ実行しない
  if [[ -d "$4" && -n "$(ls -A "$4")" ]]; then
    echo "error: output directory is not empty: $4" >&2
    exit 2
  fi
  mkdir -p "$4"
  out_dir="$(cd "$4" && pwd)"
  label="$script"
else
  mission="${1:?$usage}"
  if [[ ! "$mission" =~ ^[0-9]{2}-[a-z0-9-]+$ ]]; then
    echo "error: invalid mission id: $mission" >&2
    exit 2
  fi
  script="$repo_root/gmat/scripts/$mission.script"
  out_dir="$repo_root/gmat/output/$mission"
  label="$mission"
fi
runner="${GMAT_RUNNER:-docker}"
timeout_s="${GMAT_TIMEOUT:-600}"

[[ -f "$script" ]] || { echo "error: script not found: $script" >&2; exit 2; }
if [[ -n "${mission:-}" ]]; then
  rm -rf "$out_dir"   # gmat/output/<mission>/ だけを作り直す
  mkdir -p "$out_dir"
fi

# macOS 標準には timeout(1) がないため、perl の alarm で代替する。
with_timeout() { perl -e 'alarm shift; exec @ARGV or die "exec: $!"' "$timeout_s" "$@"; }

run_gmat() {
case "$runner" in
  docker)
    with_timeout docker compose -f "$repo_root/compose.yaml" run --rm \
      -v "$(dirname "$script"):/work/run:ro" -v "$out_dir:/work/output" \
      gmat --run "/work/run/$(basename "$script")"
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

echo ">> GMAT ($runner) : $label"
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
