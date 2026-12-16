# アーキテクチャ

## 1. 目的と利用形態

YGmatOrbitLab は、衛星ミッションの流れ（ミッション設計 → 軌道解析 → 可視化 → 運用）を、実際に使われている 3 つのツールで体験するための学習環境です。

| 利用形態 | 構成 | 体験できること |
|---|---|---|
| **Mode A：GMAT 単独** | GMAT GUI / Console のみ | 軌道設計、力学モデルの比較、エフェメリスの生成 |
| **Mode B：連携運用シミュレーション** | GMAT + Python + CesiumJS + Yamcs | 軌道計算の結果を「運用中の衛星」として監視し、コマンドを送り、軌道変更の結果を再計算する |

## 2. 全体構成（目標：Phase 6 完了時）

```mermaid
flowchart LR
  subgraph Design["ミッション設計 / 軌道計算"]
    GMAT["GMAT R2026a<br/>(GUI / Console)"]
  end
  subgraph Backend["Python / FastAPI"]
    GEN["スクリプト生成<br/>(検証済みパラメータ)"]
    RUN["GMAT 実行管理<br/>(タイムアウト・ログ)"]
    EPH["エフェメリス読込<br/>OEM → CZML"]
    SIM["仮想衛星<br/>(状態・模擬値)"]
    ADP["Yamcs アダプター<br/>(CCSDS Space Packet)"]
  end
  subgraph Viz["可視化"]
    CES["CesiumJS<br/>(CZML)"]
  end
  subgraph Ops["衛星管制"]
    YAMCS["Yamcs 5.14<br/>MDB(XTCE) / Archive / Alarm"]
    YUI["Yamcs Web UI"]
  end

  GEN -->|.script| RUN -->|GmatConsole --run| GMAT
  GMAT -->|CCSDS OEM / ReportFile| EPH
  EPH -->|CZML| CES
  EPH --> SIM
  SIM --> ADP -->|TM: UDP| YAMCS
  YAMCS -->|TC: UDP| ADP --> SIM
  SIM -->|マヌーバ要求| GEN
  YAMCS --- YUI
```

**GMAT と Yamcs は直接つながりません。** GMAT はバッチ処理の軌道計算エンジンです。Python 側にある仮想衛星とアダプターが、次の 2 つの方向の変換を担当します。

- GMAT のファイル出力をテレメトリに変換して Yamcs へ送る。
- Yamcs から届いたコマンドを GMAT の再計算に変換する。

## 3. コンポーネントの責務

| コンポーネント | 責務 | 責務ではないこと |
|---|---|---|
| **GMAT** | 軌道伝播、重力・外乱モデル、マヌーバ、燃料消費、ミッションシナリオの実行、エフェメリス（OEM）の出力。Phase 4 以降は地上局の可視判定（ContactLocator） | リアルタイムの状態管理、テレメトリの生成 |
| **Python / FastAPI** | GMAT の実行管理、検証済みパラメータからのスクリプト生成、OEM と レポートの読み込み、OEM から CZML への変換、シミュレーション時刻の管理、仮想衛星の状態管理、テレメトリの生成、Yamcs とのインターフェース | 軌道伝播の独自実装（理論値との比較やテストで使う解析式は除く） |
| **CesiumJS** | 地球の 3D 表示、衛星の位置・軌道・地上軌跡・地上局の表示、時刻操作、軌道変更前後の比較 | 軌道計算 |
| **Yamcs** | テレメトリの受信・監視・アーカイブ、コマンドの発行、イベント、アラーム | 物理計算、Yamcs Web UI に相当する画面の再実装 |

## 4. データの流れと形式

| 経路 | 形式 | 規格 |
|---|---|---|
| Python → GMAT | GMAT Script（`.script`、ASCII のみ） | GMAT 固有 |
| GMAT → Python | CCSDS OEM（KVN 形式、v1.0）／ GMAT ReportFile（CSV） | CCSDS 502.0-B（ODM） |
| Python → CesiumJS | CZML（JSON） | Cesium のオープン仕様 |
| 仮想衛星 → Yamcs | CCSDS Space Packet over UDP（`UdpTmDataLink`） | CCSDS 133.0-B |
| Yamcs → 仮想衛星 | CCSDS Space Packet over UDP（`UdpTcDataLink`） | CCSDS 133.0-B |
| Yamcs の定義 | XTCE（Mission Database） | OMG XTCE / CCSDS 660 |

## 5. 座標系・時刻系・単位の扱い

座標系と時刻系は **無条件に同一視しません**。変換は必ずどこか 1 か所で明示的に行い、テストで確かめます。

| 用語 | GMAT での名前 | CCSDS OEM での名前 | Cesium / CZML での名前 | 本プロジェクトでの扱い |
|---|---|---|---|---|
| J2000 平均赤道座標系（慣性系） | `EarthMJ2000Eq` | `EME2000` | （直接は対応しない） | GMAT の出力の基準 |
| ICRF / GCRF（慣性系） | `EarthICRF` | `ICRF` | `INERTIAL` | EME2000 との差はフレームバイアス（01-leo で最大 1.56 m）。軌道の線の表示に使う |
| 地球固定系（ECEF） | `EarthFixed`（EOP を含む） | GMAT は `TDR` と書き出す | `FIXED` | astropy の ITRS と 1 cm 以内で一致。衛星の位置の表示に使う |

詳しくは [coordinates-and-time.md](coordinates-and-time.md) と [ADR-0008](adr/0008-czml-reference-frames.md) を参照してください。

| 時刻 | 内容 |
|---|---|
| UTC | OEM の `TIME_SYSTEM`。うるう秒がある。CZML では ISO 8601 の UTC で書く |
| GMAT の内部時刻 | A.1 時刻系。出力は `UTCGregorian`、`UTCModJulian`、`TAIModJulian` などで指定する |
| GMAT の ModJulian | **基準日は 1941-01-05 12:00**。一般的な MJD より 29999.5 日小さい |

| 単位 | GMAT / OEM | CZML |
|---|---|---|
| 位置 | km | **m**（変換が必要） |
| 速度 | km/s | m/s |
| 角度 | deg | deg（cartographicDegrees の場合） |

**高度の定義に注意してください。** GMAT の `Earth.Altitude` は、扁平な地球楕円体から測った測地高度です。半径一定の円軌道（01-leo の二体問題）でも、高度は 500 km から 513 km の範囲で変わります。この性質はテスト（`test_geodetic_altitude_is_not_constant_even_for_circular_orbit`）で確かめています。

## 6. 物理計算値と模擬値の区別（Phase 5 以降）

テレメトリには、出どころを示す区分を必ず付けます。

| 区分 | 例 | 出どころ |
|---|---|---|
| `physics`（物理計算値） | 位置、速度、高度、緯度経度、質量、残燃料 | GMAT の出力（OEM とレポート）、またはそこからの決定論的な変換 |
| `geometry`（幾何計算値） | 地上局の可視状態、方位角、仰角、距離 | GMAT ContactLocator、または Python による幾何計算 |
| `simulated`（模擬値） | バッテリー電圧、温度、運用モード | 仮想衛星モデル（物理的な裏付けはない） |

XTCE のパラメータ定義でも、この区分を `LongDescription` やパラメータ名の接頭辞で示す予定です。

## 7. ディレクトリ構成

```text
.
├── README.md / LICENSE / THIRD_PARTY_NOTICES.md
├── Makefile / compose.yaml / .github/workflows/ci.yml
├── docs/            setup.md, architecture.md, glossary.md, learning-guide.md, adr/
├── docker/gmat/     GMAT Console コンテナ (Dockerfile)
├── gmat/
│   ├── scripts/     ミッションごとの GMAT スクリプト (ASCII のみ)
│   ├── reference/   コミット済み参照出力 (テストと学習用。GMAT 不要で閲覧可能)
│   └── output/      実行出力 (Git 管理外)
├── missions/<id>/   mission.toml (ミッション定義) と README.md (学習用解説)
├── backend/         Python 3.13 / uv
│   ├── app/
│   │   ├── astro/      理論値計算 (二体問題・J2 永年項)。軌道伝播は GMAT が担う
│   │   ├── gmat/       GMAT 出力の読込、スクリプト生成、実行管理 (Phase 3)
│   │   ├── ephemeris/  OEM 読込、OEM → CZML 変換 (czml3)
│   │   ├── api/        FastAPI (Phase 3。ADR-0009)
│   │   ├── simulator/  仮想衛星 (Phase 5)
│   │   └── yamcs/      Yamcs アダプター (Phase 5)
│   └── tests/
├── frontend/        React + TypeScript + Vite + CesiumJS (静的 Web 版。CZML は public/data/ に生成)
├── yamcs/           Yamcs 構成と MDB (Phase 5)
└── tools/           実行ラッパー (gmat-run.sh, fetch-gmat.sh, doctor.sh, gmat-gui.sh)
```

### 依頼時の構成案からの変更点と理由

| 変更 | 理由 |
|---|---|
| ルートを `orbitlab/` ではなくリポジトリ直下にした | 独立したリポジトリ（YGmatOrbitLab）として管理するため |
| `docker/gmat/` を追加した | GMAT Console コンテナの Dockerfile を置く場所が必要なため。将来は `docker/` 配下にほかのイメージも置ける |
| `gmat/reference/` を追加した | GMAT を入れていない環境（CI のテストジョブや学習者）でも、テストを実行し出力を見られるようにするため |
| `docs/missions/` は作らず、`missions/<id>/README.md` に一本化した | ミッションの定義（`mission.toml`）と解説を同じ場所に置き、内容の重複を避けるため |
| `missions/<id>/mission.toml` を追加した | ミッション条件の唯一の情報源にするため。GMAT スクリプトと一致しているかをテストで確かめ、Phase 3 の `GET /api/missions` でも使う。形式は Python 標準の `tomllib` で読める TOML にした |
| `backend/app/astro/` を追加した | 理論値（二体問題・J2）の計算は、GMAT とのインターフェースとも OEM の処理とも責務が違うため |
| `.cache/` を追加した（Git 管理外） | GMAT の配布物（約 400 MB）を置く場所 |

## 8. アーキテクチャ上の判断（ADR）

- [ADR-0001 ADR を記録する](adr/0001-record-architecture-decisions.md)
- [ADR-0002 GMAT R2026a を固定し、Console は Linux コンテナで実行する](adr/0002-gmat-version-and-runtime.md)
- [ADR-0003 GMAT とはファイル（スクリプト・OEM）を介して連携する](adr/0003-gmat-integration-via-files.md)
- [ADR-0004 エフェメリスの交換形式に CCSDS OEM を使い、座標系を明示する](adr/0004-ephemeris-exchange-format.md)
- [ADR-0005 Yamcs を改変しない外部サービスとして扱う](adr/0005-yamcs-as-external-service.md)
- [ADR-0006 CesiumJS を Cesium ion なしで使う](adr/0006-cesium-without-ion.md)
- [ADR-0007 GMAT の参照出力をコミットし、GMAT なしでもテストできるようにする](adr/0007-commit-reference-outputs.md)
- [ADR-0008 CZML の座標系には GMAT が出力した ICRF と EarthFixed を使う](adr/0008-czml-reference-frames.md)
