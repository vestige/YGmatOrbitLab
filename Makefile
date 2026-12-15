# YGmatOrbitLab
# 各ターゲットは対応フェーズで実装する。未実装のものは help に (Phase N) と表示する。

SHELL := /bin/bash
MISSION ?= 01-leo
BACKEND := backend
UV := uv --directory $(BACKEND)

.DEFAULT_GOAL := help

.PHONY: help
help: ## このヘルプを表示
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

# ---------------------------------------------------------------- setup ----
.PHONY: setup
setup: ## Python 環境 (uv) を準備し、GMAT を取得・コンテナをビルド
	$(UV) sync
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

# ----------------------------------------------------------------- test ----
.PHONY: test
test: lint ## テスト実行 (GMAT 不要。参照出力 gmat/reference/ を検証)
	$(UV) run pytest

.PHONY: test-gmat
test-gmat: simulate ## GMAT を実行し、その出力を検証
	ORBITLAB_GMAT_OUTPUT_DIR=gmat/output $(UV) run pytest

.PHONY: lint
lint: ## ruff による静的検査
	$(UV) run ruff check .
	$(UV) run ruff format --check .

# ------------------------------------------------------- later phases ----
.PHONY: frontend up down
frontend: ## (Phase 2) CesiumJS フロントエンド開発サーバ
	@echo "frontend は Phase 2 で実装予定です"; exit 1
up: ## (Phase 3/5) backend・Yamcs などを起動
	@echo "up は Phase 3 以降で実装予定です"; exit 1
down: ## (Phase 3/5) 起動したサービスを停止
	@echo "down は Phase 3 以降で実装予定です"; exit 1

.PHONY: clean
clean: ## 生成物を削除 (gmat/output, キャッシュ類。GMAT 配布物 .cache は残す)
	rm -rf gmat/output/*/ $(BACKEND)/.pytest_cache $(BACKEND)/.ruff_cache
	find $(BACKEND) -name __pycache__ -type d -prune -exec rm -rf {} +
