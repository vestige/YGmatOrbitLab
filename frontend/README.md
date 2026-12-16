# frontend：CesiumJS による可視化（静的 Web 版）

React + TypeScript + Vite + CesiumJS を使い、GMAT のエフェメリス（CZML）を 3D で表示します。バックエンドがなくても動き、Cesium ion も使いません（ADR-0006）。

```bash
make frontend          # CZML を生成して開発サーバーを起動（http://localhost:5173）
make frontend-build    # 静的 Web 版を dist/ にビルド（Pages 用には BASE_PATH=/YGmatOrbitLab/ を付ける）
make test-ui           # 画面ルールの e2e テスト（Playwright + インストール済みの Google Chrome）
npm test               # 単体テスト。Cesium で読んだ位置が GMAT の値と一致するか、時刻の表記など（先に make czml が必要）
```

| ファイル | 役割 |
|---|---|
| `src/theme.css` | 色・間隔・角丸・文字の CSS 変数。ダーク（既定）とライト |
| `src/styles.css` | 画面のスタイル。`theme.css` の変数だけを使う |
| `src/components/StatusBar.tsx` | 画面最上部の状態バー（現在時刻 UTC / JST、エフェメリス、衛星、アラート、次の AOS、最終受信） |
| `src/components/Status.tsx` | 6 段階の状態を記号と文字で表示する |
| `src/lib/cesiumViewer.ts` | ion を使わない Viewer の作成、CZML の読み込み、衛星の色とラベルの設定、慣性系カメラ |
| `src/lib/satelliteState.ts` | 衛星の位置（FIXED）から、緯度・経度・高度と慣性系での速さを求める |
| `src/lib/stars.ts` | 3 等星までの星（Yale 輝星星表 BSC5、173 個）と星の名前を、慣性系 (ICRF) の方向に描く。Cesium 同梱の星空に重ねる |
| `src/data/starNames.ts` | 名前を表示する星（2.0 等以上と北極星、48 個）と、その日本語の呼び名 |
| `src/data/bright-stars.json` | `make stars` で生成した星の一覧（コミット済み） |
| `src/lib/timeFormat.ts` | 時刻の表記（`2026-11-16 09:30:00 UTC`）と、日時の入力の読み取り |
| `src/App.tsx` | 画面の外枠。状態バー、ナビゲーション、テーマ、バックエンドとの接続 |
| `src/screens/OrbitScreen.tsx` | 軌道表示。左：表示の設定、中央：3D 表示、右：衛星の状態、下：時刻の操作 |
| `src/screens/RunsScreen.tsx` | 解析の実行（Phase 3）。条件の入力、解析の一覧、スクリプトと実行ログ、削除の確認 |
| `src/lib/api.ts` | バックエンドの API。開発時は Vite の `/api` プロキシ経由（`make backend`） |
| `src/lib/route.ts` | 画面の切り替え（`#/` と `#/runs`）。静的配信でも再読み込みで 404 にならない |
| `e2e/runs.spec.ts`, `e2e/mockApi.ts` | 解析の実行の e2e テスト。API をブラウザ内で差し替えるので、バックエンドも GMAT も不要 |
| `e2e/ui-rules.spec.ts` | 画面ルールの e2e テスト。確認用の画像を `test-results/screens/` に保存する |
| `public/data/*.czml` | `make czml` で生成する（Git 管理外） |

URL パラメータ `?t=<開始からの経過秒>&view=inertial&play=1&theme=light&stars=0&starNames=0` で、表示の状態を指定して開けます。
