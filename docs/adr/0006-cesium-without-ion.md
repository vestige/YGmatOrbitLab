# ADR-0006: CesiumJS を Cesium ion なしで使う

- 状態: 承認（Phase 2 で実装と動作確認を済ませた）
- 日付: 2026-12-15

## 背景

CesiumJS（Apache-2.0）の既定の `Viewer` は、Cesium ion（Bing Maps の画像、World Terrain、ジオコーダ）を使います。ion を使うにはアカウントとトークンが必要で、利用規約はソフトウェアのライセンスとは別です。本プロジェクトは無料で使えること、GitHub Pages で静的に配信できることを目指しています。

## 決定

- Cesium ion は使いません（`frontend/src/lib/cesiumViewer.ts`）。
  - `baseLayerPicker: false`、`geocoder: false` に設定する。
  - 背景画像は、CesiumJS に同梱されている **Natural Earth II** のタイルを `TileMapServiceImageryProvider` で読み込む。cesium パッケージの LICENSE.md によると、このデータは **パブリックドメイン**（naturalearthdata.com）。
  - 地形は `EllipsoidTerrainProvider`（WGS84 楕円体）を使う。
- Cesium の静的ファイル（Workers、Assets、Widgets、ThirdParty）は、公式の cesium-vite-example と同じ方法（vite-plugin-static-copy）でビルド結果に含めます。

## 結果

- localhost 以外の名前解決をすべて失敗させたヘッドレス Chrome で、地球・軌道・地上軌跡が描画されることを確認しました（2026-12-15）。外部サービスには依存していません。
- 画面の左下には Cesium のロゴ（クレジット表示）が出ます。これは CesiumJS の既定のクレジット表示で、ion を使っているという意味ではありません。
- 高解像度の画像や地形は使えませんが、軌道の学習には十分です。
- ビルド結果は約 14 MB です（Cesium の静的ファイルを含む）。
