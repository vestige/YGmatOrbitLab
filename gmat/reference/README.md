# GMAT 参照出力

GMAT R2026a（Linux 版の GmatConsole）で各ミッションを実行した出力のうち、OEM とレポートをコミットしています（ADR-0007）。

- `make test` は、このディレクトリの出力を検証します。GMAT は不要です。
- GMAT のスクリプトやバージョンを意図して変えたときは、`make simulate` と `make test-gmat` で確認してから `make reference` で更新します。

| ミッション | 生成環境 | 生成日 |
|---|---|---|
| 01-leo | GMAT R2026a（Build: Mar 30 2026）、ubuntu:24.04 amd64 コンテナ（Apple M5 上でエミュレーション） | 2026-12-15 |
