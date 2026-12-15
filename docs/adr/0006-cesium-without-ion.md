# ADR-0006: CesiumJS を Cesium ion なしで使う

- 状態: 提案（Phase 2 で実装して確定する）
- 日付: 2026-12-15

## 背景

CesiumJS（Apache-2.0）の既定の `Viewer` は、Cesium ion（Bing Maps の画像、World Terrain、ジオコーダ）を使います。ion を使うにはアカウントとトークンが必要で、利用規約はソフトウェアのライセンスとは別です。本プロジェクトは無料で使えること、GitHub Pages で静的に配信できることを目指しています。

## 決定

- Cesium ion は使いません。
  - `baseLayerPicker: false`、`geocoder: false` に設定する。
  - 背景画像には、CesiumJS に同梱されている Natural Earth II のタイル（`TileMapServiceImageryProvider`）を使う。
  - 地形は楕円体を使う。
- 同梱データの利用条件は、Phase 2 で cesium パッケージ内のライセンス表記を見て確認し、THIRD_PARTY_NOTICES.md に記載します。

## 結果

- トークンなし、オフラインでも動きます。
- 高解像度の画像や地形は使えませんが、軌道の学習には十分です。
