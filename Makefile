# YGmatOrbitLab
# 各ターゲットは対応フェーズで実装する。未実装のものは help に (Phase N) と表示する。

SHELL := /bin/bash
MISSION ?= 01-leo
BACKEND := backend
FRONTEND := frontend
UV := uv --directory $(BACKEND)
NPM := npm --prefix $(FRONTEND)
# CZML の生成元: reference (コミット済み参照出力) | output (make simulate の出力)
GMAT_SOURCE ?= reference
CZML := $(FRONTEND)/public/data/$(MISSION).czml

.DEFAULT_GOAL := help

.PHONY: help
help: ## このヘルプを表示
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

# ---------------------------------------------------------------- setup ----
.PHONY: setup
setup: ## Python (uv) と Node (npm) の依存を入れ、GMAT を取得・コンテナをビルド
	$(UV) sync
	$(NPM) ci
	$(MAKE) gmat-build

.PHONY: doctor
doctor: ## 開発環境を診断
	@tools/doctor.sh

# ----------------------------------------------------------------- GMAT ----
.PHONY: gmat-fetch
gmat-fetch: ## GMAT R2026a Linux 配布物を取得 (SHA-256 検証付き)
	@tools/fetch-gmat.sh

.PHONY: gmat-build
gmat-build: gmat-fetch ## GMAT Console コンテナイメージをビルド
	docker compose build gmat

.PHONY: gmat
gmat: ## GMAT GUI を起動 (macOS。MISSION=01-leo のスクリプトパスを表示)
	@MISSION=$(MISSION) tools/gmat-gui.sh

.PHONY: simulate
simulate: ## GMAT Console でミッションを実行 (MISSION=01-leo, GMAT_RUNNER=docker|native)
	@tools/gmat-run.sh $(MISSION)

.PHONY: reference
reference: ## gmat/output/$(MISSION) の OEM/レポートを参照出力 gmat/reference/ に反映
	@test -d gmat/output/$(MISSION) || { echo "run 'make simulate MISSION=$(MISSION)' first"; exit 1; }
	mkdir -p gmat/reference/$(MISSION)
	cp gmat/output/$(MISSION)/*.oem gmat/output/$(MISSION)/*_report.txt gmat/reference/$(MISSION)/

# ------------------------------------------------------------- frontend ----
.PHONY: czml
czml: ## GMAT の OEM から CZML を生成 (MISSION=01-leo, GMAT_SOURCE=reference|output)
	$(UV) run python -m app.cli czml $(MISSION) --source $(GMAT_SOURCE) --out ../$(CZML)

.PHONY: stars
stars: ## Yale 輝星星表 (BSC5) から 3 等星までの星を抽出 (frontend/src/data/bright-stars.json。生成物はコミット済み)
	tools/fetch-bsc5.sh
	$(UV) run python -m app.cli stars --catalog ../.cache/bsc5/catalog.gz --max-vmag 3.0 --out ../$(FRONTEND)/src/data/bright-stars.json

.PHONY: script
script: ## テンプレートからミッションの GMAT スクリプトを生成 (gmat/scripts/$(MISSION).script)
	$(UV) run python -m app.cli script $(MISSION) --out ../gmat/scripts/$(MISSION).script

.PHONY: backend
backend: ## バックエンド (FastAPI) を起動 (http://127.0.0.1:8000。画面からは make frontend の /api 経由)
	$(UV) run uvicorn app.api.main:app --host 127.0.0.1 --port 8000

.PHONY: frontend
frontend: czml ## CesiumJS フロントエンドの開発サーバを起動 (http://localhost:5173)
	$(NPM) run dev

.PHONY: frontend-build
frontend-build: czml ## 静的 Web 版をビルド (frontend/dist。BASE_PATH=/YGmatOrbitLab/ で Pages 用)
	$(NPM) run build

.PHONY: frontend-preview
frontend-preview: frontend-build ## ビルドした静的 Web 版をローカルで確認 (http://localhost:4173)
	$(NPM) run preview

# ----------------------------------------------------------------- test ----
.PHONY: test
test: lint czml ## テスト実行 (GMAT 不要。参照出力 gmat/reference/ を検証)
	$(UV) run pytest
	$(NPM) test

.PHONY: test-ui
test-ui: frontend-build ## 画面ルールの e2e テスト (Playwright + インストール済みの Chrome。画像は frontend/test-results/screens)
	$(NPM) run test:e2e

.PHONY: test-gmat
test-gmat: simulate ## GMAT を実行し、その出力を検証 (生成したスクリプトの実行も含む)
	ORBITLAB_GMAT_OUTPUT_DIR=gmat/output ORBITLAB_RUN_GMAT=1 $(UV) run pytest

.PHONY: lint
lint: ## ruff による静的検査と TypeScript の型検査
	$(UV) run ruff check .
	$(UV) run ruff format --check .
	$(NPM) run typecheck

# ------------------------------------------------------- later phases ----
.PHONY: up down
up: ## (Phase 3/5) backend・Yamcs などを起動
	@echo "up は Phase 3 以降で実装予定です"; exit 1
down: ## (Phase 3/5) 起動したサービスを停止
	@echo "down は Phase 3 以降で実装予定です"; exit 1

.PHONY: clean
clean: ## 生成物を削除 (gmat/output, キャッシュ類。GMAT 配布物 .cache は残す)
	rm -rf gmat/output/*/ $(BACKEND)/.pytest_cache $(BACKEND)/.ruff_cache
	rm -rf $(FRONTEND)/dist $(FRONTEND)/public/data $(FRONTEND)/test-results
	find $(BACKEND) -name __pycache__ -type d -prune -exec rm -rf {} +
