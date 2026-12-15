#!/usr/bin/env bash
# 開発環境の診断。必須項目が欠けていれば非 0 で終了する。
set -uo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
fail=0
ok()   { printf "  [OK]   %s\n" "$1"; }
warn() { printf "  [WARN] %s\n" "$1"; }
ng()   { printf "  [NG]   %s\n" "$1"; fail=1; }

echo "== Host"
os="$(uname -s)"; arch="$(uname -m)"
ok "$os $arch"
if [[ "$os" == "Darwin" ]]; then
  ok "macOS $(sw_vers -productVersion)"
  [[ "$arch" == "arm64" ]] && warn "Apple Silicon: GMAT Linux コンテナは x86_64 エミュレーションで実行されます"
fi

echo "== Required (Phase 1)"
if command -v docker >/dev/null; then
  ok "docker $(docker --version | sed 's/Docker version //')"
  if docker info >/dev/null 2>&1; then ok "docker daemon running"; else ng "docker daemon が起動していません (Docker Desktop を起動)"; fi
  if docker compose version >/dev/null 2>&1; then ok "$(docker compose version)"; else ng "docker compose がありません"; fi
else
  ng "docker がありません (Docker Desktop をインストール)"
fi
if command -v uv >/dev/null; then ok "$(uv --version)"; else ng "uv がありません (brew install uv)"; fi
command -v make >/dev/null && ok "$(make --version | head -1)" || ng "make がありません"

echo "== GMAT"
tarball="$repo_root/.cache/gmat/gmat-ubuntu-x64-R2026a.tar.gz"
[[ -f "$tarball" ]] && ok "GMAT Linux 配布物: .cache/gmat/" || warn "GMAT Linux 配布物が未取得 (make gmat-fetch)"
if docker image inspect ygmatorbitlab/gmat-console:R2026a >/dev/null 2>&1; then
  ok "GMAT Console イメージ: ygmatorbitlab/gmat-console:R2026a"
else
  warn "GMAT Console イメージ未ビルド (make gmat-build)"
fi
if [[ "$os" == "Darwin" ]]; then
  app=""
  for c in "$HOME"/Applications/GMAT*/bin/GMAT-*.app /Applications/GMAT*/bin/GMAT-*.app; do
    [[ -d "$c" ]] && { app="$c"; break; }
  done
  [[ -n "$app" ]] && ok "GMAT GUI (macOS): $app" || warn "GMAT GUI (macOS) 未インストール (docs/setup.md 参照、任意)"
fi

echo "== Optional (later phases)"
command -v node >/dev/null && ok "node $(node --version) (Phase 2〜)" || warn "node がありません (Phase 2 で必要)"
command -v java >/dev/null && java -version >/dev/null 2>&1 && ok "java (Yamcs をホストで動かす場合のみ)" \
  || warn "java なし (Yamcs はコンテナで実行する予定のため不要)"

echo
if [[ $fail -ne 0 ]]; then echo "doctor: 必須項目に問題があります"; exit 1; fi
echo "doctor: OK"
