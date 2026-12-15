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
| CesiumJS（Phase 2 以降） | 1.148.x（予定） | Apache-2.0 | npm の依存関係 | 同梱データ（Natural Earth II など）の条件は Phase 2 で確認する |

## 2. Python の依存ライブラリ（`backend/uv.lock` で固定）

| パッケージ | 版 | ライセンス | 種別 |
|---|---|---|---|
| oem | 1.0.1 | MIT | 実行時 |
| astropy | 8.0.3 | BSD-3-Clause | 実行時 |
| astropy-iers-data | 0.2026.12.14.0.39.43 | BSD-3-Clause（IERS のデータを含む） | 実行時（間接依存） |
| numpy | 2.5.5 | BSD-3-Clause ほか（0BSD、MIT、Zlib、CC0-1.0） | 実行時 |
| pyerfa | 2.0.1.5 | BSD-3-Clause | 実行時（間接依存） |
| lxml | 6.2.1 | BSD-3-Clause | 実行時（間接依存） |
| defusedxml | 0.7.1 | PSF | 実行時（間接依存） |
| PyYAML | 6.0.5 | MIT | 実行時（間接依存） |
| packaging | 26.4 | Apache-2.0 OR BSD-2-Clause | 実行時（間接依存） |
| pytest | 9.2.0 | MIT | 開発時のみ |
| ruff | 0.17.7 | MIT | 開発時のみ |
| pluggy, iniconfig, Pygments | — | MIT / MIT / BSD-2-Clause | 開発時のみ（間接依存） |

## 3. 再配布に伴う義務

- **GMAT 入りのコンテナイメージは公開しません。** 公開する場合は、少なくとも次の対応が必要になります。
  - Apache-2.0 の LICENSE と NOTICE を同梱する。
  - 同梱されているサードパーティのライセンスをすべて同梱する。
  - 惑星暦（DE405）や EOP などのデータの出典を表示する。
  - 輸出管理などの確認を行う。

  そのため、現状は「利用者が自分でビルドする」方式にしています。
- GMAT の参照出力（`gmat/reference/` にある OEM とレポート）は、GMAT で計算した **結果のデータ** です。ソフトウェアの一部ではありません。
- Yamcs のイメージやバンドルを公開する場合は、AGPL-3.0 に従ってソースを提供する必要があります。本プロジェクトでは Yamcs を改変しない方針です。

## 4. ソフトウェアライセンスとは別に確認するもの

- Cesium ion、地図、地形、衛星画像の利用規約。本プロジェクトは Cesium ion を使わない方針です（ADR-0006）。
- 宇宙天気（CSSI）や EOP のデータの利用条件。Phase 1 では大気抵抗を使わないため、CSSI のデータには依存しません。

## 5. 判断が必要な事項（実装の前に確認してください）

| # | 事項 | 現時点の推奨 | 判断の時期 |
|---|---|---|---|
| L-1 | Yamcs の Python クライアント `yamcs-client` は **LGPL-3.0** です。MIT のバックエンドから import するのは、一般には LGPL の条件の範囲内と考えられます。ただし、配布物に含める場合は LGPL の義務（ライセンス文の同梱、差し替えの自由）が生じます。 | 初めは Yamcs の HTTP / WebSocket API を、`httpx`（BSD-3）などで直接呼び出す。必要になった時点で、`yamcs-client` を別の依存グループとして使うかどうかを判断する | Phase 5 の前 |
| L-2 | yamcs/quickstart リポジトリにはライセンスの表記がありません。 | ファイルはコピーせず、公式ドキュメントを見ながら自分で書く | Phase 5 |
| L-3 | `czml3` のライセンス表記が一致していません（GitHub は MIT、PyPI のメタデータは BSD-3-Clause）。どちらも寛容なライセンスで、利用上の支障はありません。 | Phase 2 で配布物に含まれる LICENSE ファイルを確認する | Phase 2 |
| L-4 | CesiumJS に同梱されている Natural Earth II の画像の利用条件 | cesium パッケージ内の表記で確認する | Phase 2 |
