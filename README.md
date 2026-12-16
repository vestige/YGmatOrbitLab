# YGmatOrbitLab

NASA **GMAT**、**CesiumJS**、**Yamcs** を使って、衛星の **ミッション設計 → 軌道解析 → 可視化 → 衛星運用** の流れを学習・実験するためのオープンソースプロジェクトです。

- **Mode A：GMAT 単独**：ミッション設計と軌道解析を行います。
- **Mode B：GMAT + CesiumJS + Yamcs**：連携した衛星運用シミュレーションを行います（Phase 2 以降）。

> 現在の状態：**Phase 3（画面からの解析の実行）まで完了しています。** 進め方は [docs/learning-guide.md](docs/learning-guide.md) を参照してください。
>
> 静的 Web 版（GMAT の参照出力を CesiumJS で表示）：https://vestige.github.io/YGmatOrbitLab/

## クイックスタート

前提として、macOS（Apple Silicon / Intel）または Linux に Docker Desktop と uv が入っている必要があります。

```bash
make doctor                   # 環境診断
make setup                    # Python 環境作成 + GMAT R2026a 取得 + GMAT Console コンテナビルド
make simulate MISSION=01-leo  # GMAT Console で 24 時間の LEO 軌道伝播 → gmat/output/01-leo/
make test                     # テスト（GMAT 不要）
make test-ui                  # 画面ルールの e2e テスト（Google Chrome が必要）
make test-gmat                # GMAT を実行し、結果を理論値と比較
make gmat                     # (macOS) GMAT GUI を起動（GMAT R2026a の別途インストールが必要）
make frontend                 # GMAT の軌道を CesiumJS で 3D 表示 → http://localhost:5173
make backend                  # (別のターミナルで) 画面から GMAT を実行するバックエンド → 「解析の実行」
```

Node.js（npm）も必要です。CesiumJS の画面は Cesium ion を使わないので、アカウントやトークンなしで動きます。

詳しい手順は [docs/setup.md](docs/setup.md) を参照してください。

## ミッション

| ID | 内容 | フェーズ | 状態 |
|---|---|---|---|
| [01-leo](missions/01-leo/README.md) | 高度 500 km・傾斜角 51.6° の仮想 LEO 衛星。二体問題と JGM-2 モデルを比較し、CesiumJS で表示 | 1 / 2 | ✅ |
| 02-ground-contact | 宇都宮の仮想地上局との可視時間（AOS / LOS） | 4 | 予定 |
| 03-maneuver | ΔV マヌーバと軌道の再計算 | 3 / 6 | 予定 |
| 04-qzss-like | 準天頂軌道に似た軌道と静止軌道の比較 | 7 | 予定 |
| 05-operations | Yamcs による監視とコマンド運用 | 5 / 6 | 予定 |

## 構成

| コンポーネント | 役割 | バージョン |
|---|---|---|
| GMAT | 軌道計算エンジン（Console は Linux コンテナ、GUI は macOS のネイティブ版） | R2026a |
| Python / uv | GMAT の出力の読み込みと検証、OEM から CZML への変換（今後、FastAPI と仮想衛星を追加） | Python 3.13 |
| CesiumJS / React / Vite | 3D 可視化（静的 Web 版） | 1.148.1 / 19.3.1 / 8.4.3 |
| Yamcs | テレメトリ、コマンド、アラーム（Phase 5） | 5.14.x（予定） |

設計の詳細は [docs/architecture.md](docs/architecture.md)、座標系と時刻系は [docs/coordinates-and-time.md](docs/coordinates-and-time.md)、判断の記録は [docs/adr/](docs/adr/)、用語は [docs/glossary.md](docs/glossary.md) にあります。

## ライセンス

- 本プロジェクト独自のコードは [MIT License](LICENSE) です。
- GMAT（Apache-2.0）、CesiumJS（Apache-2.0）、Yamcs（AGPL-3.0）などの外部ソフトウェアは、それぞれのライセンスに従います。詳しくは [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を参照してください。

本プロジェクトは NASA、Cesium、Space Applications Services（Yamcs）とは関係のない、非公式の学習用プロジェクトです。軌道や衛星はすべて架空のものです。
