# GMAT 参照出力

GMAT R2026a（Linux 版の GmatConsole）で各ミッションを実行した出力のうち、OEM とレポートをコミットしています（ADR-0007）。

- `make test` は、このディレクトリの出力を検証します。GMAT は不要です。
- GMAT のスクリプトやバージョンを意図して変えたときは、`make simulate` と `make test-gmat` で確認してから `make reference` で更新します。

| ミッション | 生成環境 | 生成日 |
|---|---|---|
| 01-leo | GMAT R2026a（Build: Mar 30 2026）、ubuntu:24.04 amd64 コンテナ（Apple M5 上でエミュレーション） | 2026-12-15（Phase 2 で ICRF と EarthFixed の OEM を追加） |

> Phase 2 で EarthICRF と EarthFixed の EphemerisFile を追加したところ、既存のレポートの Latitude / Longitude / Altitude の列が 1e-9° 程度変わりました。位置と速度は完全に同じです。出力を追加したことで GMAT 内部の座標変換の計算順序が変わった影響と考えられますが、原因は確認していません。
