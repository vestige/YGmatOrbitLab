# ADR-0002: GMAT R2026a を固定し、GMAT Console は Linux コンテナで実行する

- 状態: 承認
- 日付: 2026-12-15

## 背景

- GMAT の最新安定版は R2026a（2026-04）です。
  - R2025a の macOS 版は Apple Silicon 専用で、公証されていませんでした。
  - R2026a の macOS 版はユニバーサル版で、公証済みです。
- 開発環境として macOS（Apple Silicon と Intel の両方）を想定しています。CI では GitHub Actions の Linux x86_64 ランナーを使います。
- バックエンド（Phase 3）から GMAT を呼び出すので、どの環境でも同じ実行結果が得られる必要があります。

## 決定

1. GMAT のバージョンは **R2026a** に固定します。配布物の SHA-256 は `tools/fetch-gmat.sh` と `docker/gmat/Dockerfile` に記録します。
2. **GMAT Console は、公式の Ubuntu x64 版を展開した `ubuntu:24.04`（linux/amd64）コンテナで実行する** ことを標準にします。Apple Silicon では Docker Desktop の x86_64 エミュレーションを使います。
3. **GMAT GUI はホスト OS のネイティブ版**（macOS 版の R2026a）を使います。GUI をコンテナから X11 経由で表示する方法は使いません。
4. ネイティブの GmatConsole で実行する経路（`GMAT_RUNNER=native`）も残しますが、テストと CI ではコンテナ版を基準にします。

## 検討した代替案

- **ネイティブの GmatConsole だけを使う：** OS ごとにインストール手順と実行結果がばらつき、CI と揃えにくい。
- **ソースからビルドする：** 時間がかかり依存関係も多く、学習用には負担が大きい。
- **GMAT の Python API（gmatpy）を使う：** ADR-0003 を参照。

## 結果

- Apple M5 で実行を確認しました。01-leo（2 機 × 24 時間）の伝播は約 0.5 秒で終わります。
- macOS ネイティブ版の GUI と Console でも同じスクリプトを実行できました。ネイティブ版と Linux 版の位置の差は最大 7 µm です。
- 公式の startup file は変更せず、出力先とプラグインの設定だけを差し替えたファイルをビルド時に派生させます。
- GMAT のイメージは再配布しません（THIRD_PARTY_NOTICES.md を参照）。
