# セットアップと Phase 0 技術調査

このドキュメントは、開発環境の構築手順と、Phase 0 で行った技術調査の結果をまとめたものです。
調査日は **2026-12-15**、情報源は公式配布物・公式ドキュメント・公式リポジトリを優先しています。

- 「✅ 確認済み」は、このリポジトリの環境で実際に動かしたり、ファイルを読んだりして確かめた項目です。
- 「📄 文書確認」は、公式ドキュメントの記述だけで確かめた項目です（実機では未検証）。
- 「❓ 未確認」は、まだ確かめられていない項目です。

---

## 1. クイックスタート（macOS / Linux）

```bash
make doctor                  # 環境診断
make setup                   # Python (uv) と Node (npm) の依存 + GMAT 取得(約400MB) + GMAT コンテナビルド
make simulate MISSION=01-leo # GMAT Console でミッション 01-leo を実行 → gmat/output/01-leo/
make test                    # テスト（GMAT 不要。コミット済みの参照出力を検証。Python + TypeScript）
make test-gmat               # GMAT を実行してから、その出力を検証
make test-ui                 # 画面ルールの e2e テスト（Playwright。インストール済みの Google Chrome を使う）
make gmat                    # (macOS) GMAT GUI を起動
make frontend                # CZML を生成して CesiumJS の画面を起動 → http://localhost:5173
```

### 可視化（Phase 2）

| コマンド | 内容 |
|---|---|
| `make czml` | GMAT の OEM から `frontend/public/data/<mission>.czml` を生成する。既定では参照出力を使い、`GMAT_SOURCE=output` を付けると `make simulate` の出力を使う |
| `make frontend` | 開発サーバー（http://localhost:5173） |
| `make frontend-build` | 静的 Web 版を `frontend/dist/` にビルドする。GitHub Pages 用には `BASE_PATH=/YGmatOrbitLab/` を付ける |
| `make frontend-preview` | ビルドした静的 Web 版を確認する（http://localhost:4173） |

URL パラメータで、開いたときの状態を指定できます：`?t=<開始からの経過秒>`、`view=inertial`（慣性系から見る）、`play=1`（自動で再生する）。

### 解析の実行（Phase 3）

| コマンド | 内容 |
|---|---|
| `make backend` | バックエンド（FastAPI）を http://127.0.0.1:8000 で起動する。`make frontend` の画面から `/api` 経由で使う。GMAT は `GMAT_RUNNER`（既定は docker）で実行する |
| `make script` | `gmat/templates/orbit-compare.script.tmpl` と `missions/<id>/mission.toml` から `gmat/scripts/<id>.script` を作り直す |

画面の「解析の実行」で条件を入力すると、バックエンドがスクリプトを生成し、GMAT を 1 件ずつ実行します。結果は `gmat/runs/<id>/` に保存され（Git 管理外）、「軌道表示で開く」で表示できます。不要になった解析は画面から削除できます。静的 Web 版にはバックエンドがないため、この画面は使えません。

main にマージすると、`.github/workflows/pages.yml` が静的 Web 版を GitHub Pages（https://vestige.github.io/YGmatOrbitLab/ ）に公開します。手動でも実行できます。リポジトリの Settings > Pages で、Source を「GitHub Actions」にしてあります。公開物の `licenses/` には、本プロジェクトの LICENSE、THIRD_PARTY_NOTICES.md、CesiumJS・React・Noto Sans JP のライセンス文が含まれます。

### 必要なソフトウェア

| ソフトウェア | 用途 | 確認したバージョン |
|---|---|---|
| Docker Desktop（Docker Compose v2 を含む） | GMAT Console の実行、将来は Yamcs など | Docker 29.5.2 / Compose v5.1.4 |
| uv | Python 3.13 の取得と依存関係の固定 | 0.12.23 |
| GNU Make | 操作コマンドの入口 | 3.81（macOS 標準） |
| GMAT R2026a（macOS 版、任意） | GMAT GUI | R2026a（手順は §3） |
| Node.js / npm | フロントエンド（Phase 2 以降） | 26.3.0 / 11.16.0 |

Java のインストールは不要です。Yamcs はコンテナで動かす予定です（§6）。

---

## 2. 検証環境

| 項目 | 値 |
|---|---|
| ハードウェア | Apple M5（arm64） |
| OS | macOS 26.7.3 |
| GMAT Console | R2026a（Linux 版を Ubuntu 24.04 の amd64 コンテナで実行） ✅ |

---

## 3. GMAT

### 3.1 配布元と安定版

- 公式の配布元は SourceForge です：<https://sourceforge.net/projects/gmat/files/GMAT/>。GitHub の <https://github.com/nasa/GMAT> は副次的な配布元です。
- 最新の安定版は **R2026a**（2026-04-02 公開）で、本プロジェクトはこのバージョンに固定します ✅。

| ファイル | 対象 |
|---|---|
| `gmat-win-R2026a.zip` | Windows |
| `gmat-mac-x64-R2026a-signed.dmg` | macOS。README では「ユニバーサル版、macOS 14.5 以上、Intel / Apple Silicon 両対応」とされている |
| `gmat-ubuntu-x64-R2026a.tar.gz` | Linux（Ubuntu 22.04 でビルド、24.04 で検証済み）。**本プロジェクトのコンテナで使用** |
| `gmat-rhel7-x64-R2026a.tar.gz` | Linux（RHEL 系） |
| `GMAT-src-R2026a.tar.gz` | ソースコード |

- ライセンスは Apache License 2.0 です（README.txt と GitHub で確認 ✅）。NASA Docket No. GSC-19468-1 として公開されています。
- Ubuntu 版の SHA-256 は `fe124b4a606b2e3b704a6fbb1c37b87598d5df0d18cb661c304b5f60074a7754` です（2026-12-15 に取得して計算 ✅）。この値は `tools/fetch-gmat.sh` と `docker/gmat/Dockerfile` に固定しています。

### 3.2 macOS の対応状況

| リリース | Apple Silicon | Intel Mac | 備考 |
|---|---|---|---|
| R2025a | ○ | ✕（README に非対応と明記） | 公証（notarize）されていないため、Gatekeeper を回避する手順が必要 📄 |
| **R2026a** | ○ | ○ | ユニバーサル DMG。公証済みのため回避手順は不要 📄 |

macOS で GMAT GUI を動かす場合は R2026a を使います。Apple M5 上で、`~/Applications/GMAT R2026a` にインストールした GUI で 01-leo を実行できることを確認しました ✅。手順は次の §3.3 を参照してください。

### 3.3 macOS に GMAT GUI をインストールする（ユーザー作業）

GUI のインストールはユーザーの操作が必要なので、自動化していません。

1. <https://sourceforge.net/projects/gmat/files/GMAT/GMAT-R2026a/> から `gmat-mac-x64-R2026a-signed.dmg`（約 455 MB）をダウンロードします。
2. DMG をダブルクリックしてマウントします。
3. 中の「GMAT R2026a」フォルダを **`~/Applications/`**（管理者権限が不要）または `/Applications/` にドラッグしてコピーします。
   - README によると、それ以外の場所に置くとプラグインの読み込みに問題が出ることがあります。
4. `make doctor` を実行し、「GMAT GUI (macOS)」が `[OK]` になることを確認します。
5. `make gmat` を実行します。GMAT が起動し、ターミナルにスクリプトのパスが表示されます。
6. GMAT のメニューから **File > Open** を選び、表示されたスクリプト（例：`gmat/scripts/01-leo.script`）を開きます。

続きの操作は [missions/01-leo/README.md](../missions/01-leo/README.md) の「GMAT GUI での操作手順」を参照してください。

macOS 版の GmatConsole は、`GMAT R2026a/bin` で `./GmatConsole` として実行できると README に記載があります 📄。ネイティブ版では次のように実行します（Apple M5 で確認済み ✅）。

```bash
GMAT_RUNNER=native GMAT_BIN_DIR="$HOME/Applications/GMAT R2026a/bin" make simulate MISSION=01-leo
```

ネイティブ版（arm64）と Linux 版（x86_64 コンテナ）の結果を比べると、位置の差は最大 7 µm でした。CPU アーキテクチャによる浮動小数点演算の違いによるもので、テストの許容誤差よりも十分小さい値です ✅。テストと CI では、Linux 版の出力を基準（参照出力）にしています。

> 注意：ネイティブ版の GMAT は、OEM の `CREATION_DATE` を **ローカル時刻**（JST）で書き込みます。コンテナの中はタイムゾーンが UTC なので、コンテナ版では UTC になります。CCSDS では UTC で書くのが前提なので、`CREATION_DATE` の値には頼らないでください ✅。

### 3.4 GMAT Console

GmatConsole のソース（`src/console/driver.cpp`）とヘルプ出力で確認したオプションです ✅。

| オプション | 意味 |
|---|---|
| `--run, -r <file>` | スクリプトを 1 回実行して終了する |
| `--startup_file, -s <file>` | startup file（データやプラグイン、出力先のパス設定）を指定する |
| `--logfile, -l <file>` | ログファイルを指定する |
| `--batch, -b <file>` | 一覧に書かれた複数のスクリプトを実行する |
| `--verbose <on/off>` | 実行中のメッセージを画面に出すかどうか |
| `--version, -v` | バージョンを表示する |

補足事項です。

- 起動時のカレントディレクトリは `bin/` にする必要があります。startup file の中のパスが `../data` のような相対パスで書かれているためです ✅。
- 正常に終了すると `Mission run completed.` と表示され、終了コードは 0 になります。スクリプトにエラーがあると `Interpreter Exception` が表示され、終了コードは 1 になります ✅。
- **GMAT スクリプトには ASCII 文字しか書けません。** 日本語のコメントを入れると次のエラーで読み込みに失敗します ✅。そのため、スクリプトのコメントは英語で書き、テスト（`test_script_is_ascii_only`）でもチェックしています。

  ```
  Interpreter Exception: The script ... contains characters outside of the ASCII character set
  ```

- OrbitView や GroundTrackPlot といった GUI 用の出力は、Console では無視されます ✅。

### 3.5 Linux コンテナでの GMAT 実行（Apple Silicon での推奨構成）

`docker/gmat/Dockerfile` の構成は次のとおりです ✅。

- ベースイメージは `ubuntu:24.04`（`linux/amd64`）です。公式の Ubuntu 版をそのまま展開し、SHA-256 を検証します。
- Apple Silicon では、Docker Desktop の x86_64 エミュレーションで動きます。01-leo（2 機 × 24 時間）の伝播は約 0.5 秒で終わりました ✅。
- 公式の `gmat_startup_file.txt` は変更しません。代わりに、次の 2 点だけを変えた `gmat_startup_file.container.txt` をビルド時に派生させます。
  - `OUTPUT_PATH` を `/work/output/`（ホストの `gmat/output/<mission>/` をマウント）に変える。
  - コンテナにない Python / MATLAB / OpenFrames（GUI）連携のプラグインを無効にする。これらは警告が出るだけで計算には不要ですが、ログを読みやすくするために外しています。
- GMAT の配布物（約 400 MB）は Git に含めません。`make gmat-fetch` が `.cache/gmat/` にダウンロードします。
- ビルドしたイメージは **ローカル専用** で、レジストリには公開しません（理由は [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) を参照）。

### 3.6 エフェメリスの出力形式

GMAT の `EphemerisFile` リソースで確認した内容です（GitHub `doc/help/src/Resource_EphemerisFile.xml` を参照 📄、実際の出力でも ✅）。

- `FileFormat` には `CCSDS-OEM`（推奨・既定）、`SPK`、`Code-500`（非推奨）、`STK-TimePosVel` を指定できます。
- 01-leo で実際に出力された OEM のヘッダは次のとおりです ✅。

  ```
  CCSDS_OEM_VERS = 1.0
  CENTER_NAME = Earth
  REF_FRAME = EME2000
  TIME_SYSTEM = UTC
  ```

  - `CoordinateSystem = EarthMJ2000Eq` を指定すると `REF_FRAME = EME2000` になります。
  - 時刻系は `EpochFormat = UTCGregorian` の指定に従って UTC になりました。
- 位置の単位は km、速度の単位は km/s です（CCSDS OEM の規定どおり）。
- GMAT の `ReportFile` を使うと、任意のパラメータを CSV 形式（`Delimiter = ','`）で出力できます。パラメータ名は `Sat.Earth.Altitude` や `Sat.EarthMJ2000Eq.INC` のように「依存する天体または座標系」を間に挟んだ形になります。`OrbitPeriod`、`Latitude`、`Longitude`、`Altitude` は天体に依存し、`INC`、`RAAN`、`VMAG` は座標系に依存します（`System_CalculationParameters.xml` で確認 ✅）。
- **時刻の注意点：** GMAT の `ModJulian` は基準日が 1941-01-05 12:00 で、一般的な MJD とは **29999.5 日** ずれています ✅。例えば `UTCModJulian = 31041.5` は 2026-01-01T00:00:00 UTC（標準の MJD では 61041.0）にあたります。

### 3.7 GMAT の地上局解析（Phase 4 に向けて）

`GroundStation` リソース（`MinimumElevationAngle` などの設定を持つ）と、`ContactLocator` リソース（SPICE ベースの可視判定）が存在することを、公式ドキュメントのソースで確認しました 📄。Phase 4 ではこれらを優先して使います。

---

## 4. OEM と CZML の変換に使える既存 OSS

| パッケージ | 版 | ライセンス | 内容 | 判断 |
|---|---|---|---|---|
| [`oem`](https://github.com/bradsease/oem) | 1.0.1 | MIT | CCSDS OEM（KVN と XML）の読み書き・補間・リサンプル | **Phase 1 で採用**（OEM の読み込み） ✅ |
| [`czml3`](https://github.com/poliastro/czml3) | 4.0.0 | BSD-3-Clause（配布物に含まれる LICENSE で確認。GitHub 上の表記は MIT） | CZML を書き出すライブラリ | **Phase 2 で採用**（CZML の生成） ✅ |
| [`gmat-czml`](https://pypi.org/project/gmat-czml/) | 0.3.0 | MIT | GMAT の軌道を CZML に変換する | 詳しい評価はしていない。座標系の扱いを自分で明示したかったため、汎用の czml3 を選んだ |
| `oacmpy` | 0.0.3 | MIT | OEM / AEM / CDM を CZML に変換する | 開発が停滞しているため採用しない予定 |
| `ccsds-ndm` | — | — | NDM の XML 版を扱う | 今回は KVN 形式を使うので不要 |

---

## 5. CesiumJS

- 最新版は `cesium` 1.148.1（npm、2026-12-02）で、ライセンスは Apache-2.0 です ✅。
- **外部サービスへの依存：** `Viewer` の既定設定は Cesium ion（Bing Maps の画像、Cesium World Terrain、ジオコーダ）を使います。ion を使うにはアクセストークンが必要で、Cesium のガイドでは「既定のトークンはローカル開発用であり、本番では自分のトークンに置き換える」とされています 📄。
- **本プロジェクトの方針：** Cesium ion は使いません（[ADR-0006](adr/0006-cesium-without-ion.md)、実装済み ✅）。
  - `baseLayerPicker: false`、`geocoder: false` に設定する。
  - 背景画像には、CesiumJS に同梱されている Natural Earth II のタイル（パブリックドメイン）をローカルで配信して使う。
  - 地形は楕円体（`EllipsoidTerrainProvider`）を使う。

  こうすることで、トークンなしでも、GitHub Pages のような静的サイトでも動きます。外部の名前解決をすべて失敗させたブラウザでも描画できることを確認しました ✅。
- **CZML の座標系：** `position.referenceFrame` には `FIXED`（地球固定、既定）か `INERTIAL` を指定でき、cartesian の単位は **m** です 📄。
  - Cesium の慣性系は ICRF（GCRF）です。ICRF と地球固定系の間を変換するには `Transforms.preloadIcrfFixed` で事前にデータを読み込む必要があります 📄。
  - Cesium の既定の変換は EOP を使わないため、GMAT の EarthFixed と比べて LEO で約 30〜40 m ずれます ✅。
  - GMAT の EME2000 と ICRF の差は、01-leo で最大 1.56 m でした ✅。
  - 以上を踏まえ、GMAT に EarthICRF と EarthFixed の OEM を出力させる方式にしました（[ADR-0008](adr/0008-czml-reference-frames.md)、[coordinates-and-time.md](coordinates-and-time.md)）。

---

## 6. Yamcs

- 最新の安定版は **5.14.2**（2026-11-30）で、ライセンスは **AGPL-3.0** です（GitHub API で確認 ✅）。
- **公式の Docker イメージについて：**
  - Docker Hub の `yamcs/*` にあるのはサンプル用のイメージ（`yamcs/example-simulation:latest` など）だけです。中に入っている Yamcs のバージョンは明記されておらず、汎用のサーバーイメージはありません 📄。
  - 公式の [yamcs/quickstart](https://github.com/yamcs/quickstart) は Maven プロジェクトです（`./mvnw yamcs:run`、Java 21 以上）。`docker/` に `maven:3.9.16-eclipse-temurin-21` ベースの Dockerfile と compose ファイルがあります 📄。
  - **本プロジェクトの方針（Phase 5）：** `yamcs-maven-plugin` を使う独自の Maven プロジェクト（`yamcs/`）を Maven と JDK 21 のコンテナで動かし、Yamcs のバージョンを pom で固定します。quickstart リポジトリにはライセンスの表記がないため、そのファイルはコピーせず、公式ドキュメントに基づいて自分で書きます。
- **テレメトリの入力：**
  - `org.yamcs.tctm.UdpTmDataLink` を使います。1 データグラムが 1 つの CCSDS パケットになります。
  - 設定キーは `stream`、`port`、`maxLength`、`packetPreprocessorClassName` です 📄。
  - 5.12.1 以降は `packetPreprocessorClassName` を明示しないと非推奨の警告が出ます。汎用のプリプロセッサのクラス名は Phase 5 で確認します ❓。
- **コマンドの出力：**
  - `org.yamcs.tctm.UdpTcDataLink` を使います。1 データグラムが 1 コマンドになります。
  - 設定キーは `host`、`port`、`commandPostprocessorClassName`（既定は `GenericCommandPostprocessor`）です 📄。
  - コマンドの検証（Command Verifier）と応答の返し方は Phase 6 で調べます ❓。
- **Mission Database：**
  - XTCE ローダーとスプレッドシートローダーがあります 📄。本プロジェクトでは標準規格である XTCE を使います。
  - アラームは XTCE のアラーム定義に対応しています（監視レベルは WATCH / WARNING / DISTRESS / CRITICAL / SEVERE） 📄。
- **API：**
  - HTTP / WebSocket API を使えます。
  - Python クライアント `yamcs-client` 2.2.0 のライセンスは **LGPL-3.0** です。採用するかどうかは Phase 5 の前に判断します（[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) の「判断が必要な事項」を参照）。

---

## 7. トラブルシューティング

| 症状 | 対処 |
|---|---|
| `make doctor` で docker daemon が NG になる | Docker Desktop を起動してください。 |
| `does not provide the specified platform (linux/amd64)` | `docker compose build gmat` をやり直してください（compose.yaml の `platforms` でイメージを amd64 としてビルドします）。 |
| `contains characters outside of the ASCII character set` | GMAT スクリプトから ASCII 以外の文字（日本語のコメントなど）を取り除いてください。 |
| GMAT GUI が起動しない（macOS） | R2026a を `~/Applications` か `/Applications` に置いているか確認してください。R2025a を使っている場合は、公式の Mac R2025a Installation Guidance の手順が必要です。 |

## 参考資料

- GMAT の配布物：<https://sourceforge.net/projects/gmat/files/GMAT/>
- GMAT のソースとドキュメント：<https://github.com/nasa/GMAT>（`doc/help/src/`）
- GMAT Wiki：<https://gmat.atlassian.net/wiki/spaces/GW/overview>
- Mac R2025a Installation Guidance：<https://gmat.atlassian.net/wiki/spaces/GW/pages/2921332741>
- Yamcs のリリース：<https://github.com/yamcs/yamcs/releases>
- Yamcs Server Manual（Links）：<https://docs.yamcs.org/yamcs-server-manual/links/>
- Yamcs quickstart：<https://github.com/yamcs/quickstart>
- CZML の Position：<https://github.com/AnalyticalGraphicsInc/czml-writer/wiki/Position>
- CesiumJS の Transforms：<https://cesium.com/learn/cesiumjs/ref-doc/Transforms.html>
