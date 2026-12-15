# 学習ガイド

YGmatOrbitLab は、次の 3 つのツールを順に組み合わせながら、衛星ミッションの流れを体験できるように作られています。

- **GMAT**：設計と解析
- **CesiumJS**：可視化
- **Yamcs**：運用

| フェーズ | 状態 | 学べること | GMAT | CesiumJS | Yamcs |
|---|---|---|---|---|---|
| **Phase 1** 01-leo | ✅ 実装済み | 軌道要素、軌道伝播、力学モデルの違い（二体問題と J2）、CCSDS OEM | Spacecraft、ForceModel、Propagator、EphemerisFile、ReportFile、OrbitView、GroundTrackPlot | — | — |
| **Phase 2** 01-leo の可視化 | ✅ 実装済み | 座標系（EME2000 / ICRF / ECEF）、時刻系、単位の変換、CZML、補間 | EphemerisFile（EarthICRF / EarthFixed） | Viewer、CzmlDataSource、Clock と Timeline、ICRF の座標変換 | — |
| Phase 3 | 予定 | パラメータの検証とスクリプト生成、バッチ実行の管理 | GmatConsole | パラメータ入力 UI | — |
| Phase 4 02-ground-contact | 予定 | 地上局、方位角と仰角、AOS / LOS、可視判定の限界 | GroundStation、ContactLocator | 地上局と可視区間の表示 | — |
| Phase 5 | 予定 | テレメトリ、MDB（XTCE）、アーカイブ、アラーム、物理値と模擬値の区別 | （エフェメリスを使う） | — | UdpTmDataLink、XTCE、Web UI |
| Phase 6 03-maneuver | 予定 | コマンドの検証、ΔV マヌーバ、軌道の再計算 | ImpulsiveBurn、Maneuver | 変更前後の軌道の比較 | UdpTcDataLink、コマンド履歴 |
| Phase 7 04-qzss-like | 予定 | 準天頂軌道と静止軌道、離心率と傾斜角の効果、複数衛星の配置 | 複数の Spacecraft | 8 の字の地上軌跡 | — |

## Mode A と Mode B

- **Mode A（GMAT 単独）**：Phase 1 だけで完結します。GMAT GUI でスクリプトを開いて実行し、ミッション設計と軌道解析の基本を学びます。
- **Mode B（連携）**：Phase 2 から順に機能を足していきます。各ツールの得意分野と、つなぎ目（形式の変換、座標系、時刻）で何が起きるかを体験します。

## 組み合わせると何が良いのか

| ツール | 単独で使う場合の限界 | 組み合わせると可能になること |
|---|---|---|
| GMAT | 結果がファイルやプロットとして出るだけで、「運用中の衛星」としては扱えない | OEM を介して、可視化や運用のシミュレーションの入力にできる |
| CesiumJS | 軌道を計算できない | 高精度な GMAT のエフェメリスを、Web で誰でも見られる |
| Yamcs | 衛星（またはシミュレータ）がいないとテレメトリが流れない | 物理的に整合したテレメトリで、監視・アラーム・コマンドを練習できる |

## Phase 1 の進め方

1. [docs/setup.md](setup.md) に従って環境を準備します。
2. [missions/01-leo/README.md](../missions/01-leo/README.md) で、軌道要素の意味を読みます。
3. `make simulate MISSION=01-leo` で、Console から実行します。
4. GMAT GUI で同じスクリプトを開き、3D 表示と地上軌跡を見ます。
5. `make test` を実行し、テスト（`backend/tests/test_01_leo_gmat_results.py`）を読んで、何を理論値と比べているかを理解します。
6. 「試してみよう」の課題に取り組みます。

## Phase 2 の進め方

1. `make frontend` を実行し、http://localhost:5173 を開きます。
2. 再生ボタンと倍速ボタンで 24 時間を再生します。2 機（赤：JGM-2 モデル、緑：二体問題）の距離が広がっていく様子を見ます。
3. 「慣性系から見る」をオンにします。軌道面が空間に固定され、その下で地球が自転する様子が見えます。オフにすると、地球と一緒に回転する視点に戻ります。
4. 右側のパネルの「ICRF 変換差」が何を意味するのかを、[coordinates-and-time.md](coordinates-and-time.md) で確かめます。
5. テスト（`backend/tests/test_frames.py`、`backend/tests/test_czml.py`、`frontend/src/lib/satelliteState.test.ts`）を読み、座標系の違いをどのように数値で確かめているかを理解します。

用語は [glossary.md](glossary.md) を参照してください。
