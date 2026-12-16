# Third-Party Notices / 外部ソフトウェアのライセンス

YGmatOrbitLab 独自のコードは MIT ライセンスです（[LICENSE](LICENSE)）。
本リポジトリが利用する外部ソフトウェアは、それぞれのライセンスに従います。**外部ソフトウェアのライセンスを MIT に変更するものではありません。**

調査日：2026-12-15

## 1. リポジトリに含めず、利用者の環境で取得・実行するもの

| ソフトウェア | 版 | ライセンス | 利用方法 | 補足 |
|---|---|---|---|---|
| NASA GMAT | R2026a | Apache-2.0（NASA Docket GSC-19468-1） | 公式の配布物を利用者が SourceForge から取得し、ローカルでコンテナイメージをビルドする | 同梱物：wxWidgets、TSPlot、SOFA、Apache Xerces、JPL SPICE、OpenFramesInterface、Boost、f2c、MSISE-90、NRLMSISE-00、IRI 2007、惑星画像（JPL / USGS ほか）。それぞれのライセンスは GMAT の配布物に従う |
| Ubuntu（コンテナのベースイメージ） | 24.04 | 各パッケージのライセンス | `ubuntu:24.04` | — |
| Yamcs（Phase 5 以降） | 5.14.x（予定） | **AGPL-3.0** | 改変しない独立したサービスとして実行する（ADR-0005） | — |
| Yale Bright Star Catalogue（BSC5）| 5th Revised Ed. | 正式なライセンス文なし（§6 の L-7） | `tools/fetch-bsc5.sh` で CDS/ADC の V/50 を取得し、3 等星までの 173 個の位置と等級だけを `frontend/src/data/bright-stars.json` に抽出してコミットする（かんむり座 T 星は回帰新星で、星表の等級が増光時の値のため除く）。静的 Web 版に含まれる。画面に表示する星の名前（`frontend/src/data/starNames.ts`）は、一般的な呼び名を本プロジェクトでカタカナにしたもので、星表には含まれない | 出典：Hoffleit, D. & Warren Jr., W.H. 1991, The Bright Star Catalogue, 5th Revised Ed., Yale University Observatory。CDS（Strasbourg）の VizieR カタログ V/50 から取得 |
| CesiumJS | 1.148.1 | Apache-2.0 | npm の依存関係（§3 を参照） | 同梱の Natural Earth II の画像はパブリックドメイン（cesium パッケージの LICENSE.md で確認）。静的 Web 版のビルド結果に含まれる |

## 2. Python の依存ライブラリ（`backend/uv.lock` で固定）

| パッケージ | 版 | ライセンス | 種別 |
|---|---|---|---|
| oem | 1.0.1 | MIT | 実行時 |
| czml3 | 4.0.0 | BSD-3-Clause（配布物の LICENSE で確認） | 実行時 |
| pydantic / pydantic-core | 2.14.4 / 2.50.5 | MIT | 実行時（間接依存） |
| python-dateutil | 2.9.0.post0 | Apache-2.0 OR BSD-3-Clause | 実行時（間接依存） |
| typing-extensions / typing-inspection / annotated-types / six | — | PSF-2.0 / MIT / MIT / MIT | 実行時（間接依存） |
| astropy | 8.0.3 | BSD-3-Clause | 実行時 |
| astropy-iers-data | 0.2026.12.14.0.39.43 | BSD-3-Clause（IERS のデータを含む） | 実行時（間接依存） |
| numpy | 2.5.5 | BSD-3-Clause ほか（0BSD、MIT、Zlib、CC0-1.0） | 実行時 |
| pyerfa | 2.0.1.5 | BSD-3-Clause | 実行時（間接依存） |
| lxml | 6.2.1 | BSD-3-Clause | 実行時（間接依存） |
| defusedxml | 0.7.1 | PSF | 実行時（間接依存） |
| PyYAML | 6.0.5 | MIT | 実行時（間接依存） |
| packaging | 26.4 | Apache-2.0 OR BSD-2-Clause | 実行時（間接依存） |
| fastapi | 0.168.1 | MIT | 実行時（Phase 3 のバックエンド） |
| starlette | 1.10.0 | BSD-3-Clause | 実行時（間接依存） |
| uvicorn / click / h11 | 0.57.0 / 8.5.1 / 0.16.0 | BSD-3-Clause / BSD-3-Clause / MIT | 実行時 |
| anyio / idna / annotated-doc | 4.16.0 / 3.22 / 0.0.7 | MIT / BSD-3-Clause / MIT | 実行時（間接依存） |
| opentelemetry-api | 1.46.1 | Apache-2.0 | 実行時（fastapi の間接依存） |
| httpx2 / httpcore2 / truststore | 2.18.1 / 2.18.1 / 0.10.5 | BSD-3-Clause / BSD-3-Clause / MIT | 開発時のみ（API のテスト） |
| pytest | 9.2.0 | MIT | 開発時のみ |
| ruff | 0.17.7 | MIT | 開発時のみ |
| pluggy, iniconfig, Pygments | — | MIT / MIT / BSD-2-Clause | 開発時のみ（間接依存） |

## 3. JavaScript の依存ライブラリ（`frontend/package-lock.json` で固定）

本番用の依存（静的 Web 版に含まれるもの）は、cesium 1.148.1、react 19.3.1、react-dom 19.3.1、@fontsource/noto-sans-jp 5.3.2 と、それらの間接依存の合計 36 パッケージです。2026-12-15 に集計したライセンスの内訳は次のとおりです。

| ライセンス | パッケージ数 | 主なもの |
|---|---|---|
| MIT | 16 | react、react-dom |
| Apache-2.0 | 10 | cesium、@cesium/engine、@cesium/widgets |
| ISC | 4 | — |
| BSD-3-Clause | 2 | — |
| 0BSD | 1 | — |
| MPL-2.0 OR Apache-2.0 | 1 | dompurify（Apache-2.0 を選択） |
| MIT AND Zlib | 1 | pako |
| OFL-1.1 | 1 | @fontsource/noto-sans-jp（Noto Sans JP のフォントファイル。ライセンス文はパッケージの LICENSE に含まれる） |

開発時だけ使うもの（vite、@vitejs/plugin-react、vite-plugin-static-copy、typescript、vitest、jsdom、@playwright/test、@types/*）は MIT または Apache-2.0 です。@playwright/test 1.66.0 は Apache-2.0 で、ブラウザはダウンロードせずインストール済みの Google Chrome を使います。

## 4. 再配布に伴う義務

- **GMAT 入りのコンテナイメージは公開しません。** 公開する場合は、少なくとも次の対応が必要になります。
  - Apache-2.0 の LICENSE と NOTICE を同梱する。
  - 同梱されているサードパーティのライセンスをすべて同梱する。
  - 惑星暦（DE405）や EOP などのデータの出典を表示する。
  - 輸出管理などの確認を行う。

  そのため、現状は「利用者が自分でビルドする」方式にしています。
- GMAT の参照出力（`gmat/reference/` にある OEM とレポート）は、GMAT で計算した **結果のデータ** です。ソフトウェアの一部ではありません。
- Yamcs のイメージやバンドルを公開する場合は、AGPL-3.0 に従ってソースを提供する必要があります。本プロジェクトでは Yamcs を改変しない方針です。
- **静的 Web 版（`frontend/dist`、GitHub Pages で公開）** には CesiumJS（Apache-2.0）のビルド済みファイル、Natural Earth II の画像（パブリックドメイン）、React（MIT）、Noto Sans JP（OFL-1.1）が含まれます。OFL-1.1 のフォントは、ライセンス文を添えれば再配布できます（フォント単体での販売は不可）。ビルド時に `licenses/` へ、本プロジェクトの LICENSE、このファイル、CesiumJS の LICENSE.md、React と React DOM の LICENSE、Noto Sans JP の OFL-1.1 を同梱します。画面のナビゲーションの「ライセンス」から、このファイルを開けます。

## 5. ソフトウェアライセンスとは別に確認するもの

- Cesium ion、地図、地形、衛星画像の利用規約。本プロジェクトは Cesium ion を使いません（ADR-0006、実装済み）。画面左下の Cesium のロゴは、CesiumJS の既定のクレジット表示です。
- IERS の EOP データ（astropy-iers-data に含まれる）は、テストで GMAT の座標変換を照合するためだけに使います。
- 宇宙天気（CSSI）や EOP のデータの利用条件。Phase 1 では大気抵抗を使わないため、CSSI のデータには依存しません。

## 6. 判断が必要な事項（実装の前に確認してください）

| # | 事項 | 現時点の推奨 | 判断の時期 |
|---|---|---|---|
| L-1 | Yamcs の Python クライアント `yamcs-client` は **LGPL-3.0** です。MIT のバックエンドから import するのは、一般には LGPL の条件の範囲内と考えられます。ただし、配布物に含める場合は LGPL の義務（ライセンス文の同梱、差し替えの自由）が生じます。 | 初めは Yamcs の HTTP / WebSocket API を、`httpx`（BSD-3）などで直接呼び出す。必要になった時点で、`yamcs-client` を別の依存グループとして使うかどうかを判断する | Phase 5 の前 |
| L-2 | yamcs/quickstart リポジトリにはライセンスの表記がありません。 | ファイルはコピーせず、公式ドキュメントを見ながら自分で書く | Phase 5 |
| L-3 | ~~`czml3` のライセンス表記の不一致~~ | **解決済み**：配布物（wheel）の LICENSE は BSD-3-Clause だった | Phase 2 |
| L-4 | ~~Natural Earth II の画像の利用条件~~ | **解決済み**：cesium パッケージの LICENSE.md によるとパブリックドメイン | Phase 2 |
| L-5 | ~~静的 Web 版を GitHub Pages で公開するかどうか~~ | **解決済み**：公開する（2026-12-15 に決定）。main へのマージで公開する | Phase 2 |
| L-6 | Astro UXDS のパッケージ。`@astrouxds/tokens` 1.14.0 には、npm にも GitHub のリポジトリにもライセンスの表記がありません（表記がないものは、原則として利用・再配布の許諾がないものとして扱う）。`@astrouxds/astro-web-components` 8.0.1 は Rocket Communications 独自の条件です（米国内ではパブリックドメイン、それ以外では著作権表示と保証の否認を残すことを条件に無償で利用できる。利用者側の補償（indemnify）の条項を含む）。 | どちらも取り込まない。画面は、同じ役割の CSS 変数と状態の記号を自前で用意して満たす。取り込む場合は、tokens のライセンスを Rocket Communications に確認し、web components の補償条項を受け入れるかを判断する | 取り込みを検討するとき |
| L-7 | ~~3 等星までの星に使う星表~~ | **解決済み**：Yale 輝星星表（BSC5）を使う（2026-12-15 に決定）。Yale による正式なライセンス文はない。NASA HEASARC 版（BSC5P）は data.gov で米国政府著作物として登録されており、CDS は出典を示せば再配布してよいと回答している（Debian の yale パッケージの記録）。位置と等級だけを抽出し、出典をこのファイルに記載する。Hipparcos 星表は CC BY-NC 3.0 IGO（非商用）のため使わない | Phase 2 |
