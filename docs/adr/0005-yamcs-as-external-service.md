# ADR-0005: Yamcs を改変しない外部サービスとして扱う

- 状態: 承認（具体的な構成は Phase 5 で確定する）
- 日付: 2026-12-15

## 背景

- Yamcs のライセンスは AGPL-3.0 です。本プロジェクト独自のコードは MIT ライセンスで公開します。
- Yamcs には汎用の公式サーバーイメージがありません。公式の起動方法は Maven プラグイン（`yamcs-maven-plugin`）です。

## 決定

- Yamcs は **改変しない独立したサービス** として、独自のプロセス（コンテナ）で動かします。Yamcs のソースコードの改変・流用、Yamcs への Java プラグインの組み込みはしません。
- 連携には、標準のプロトコルと公開 API だけを使います。
  - テレメトリとコマンド：CCSDS Space Packet over UDP（`UdpTmDataLink` / `UdpTcDataLink`）
  - Mission Database：XTCE
  - 監視と操作：Yamcs の HTTP / WebSocket API
- Yamcs の構成ファイル（`yamcs/` 以下）は、公式ドキュメントに基づいて自分で書きます。ライセンス表記のない yamcs/quickstart のファイルはコピーしません。
- Python クライアント（`yamcs-client`、LGPL-3.0）を使うかどうかは Phase 5 の前に判断します（THIRD_PARTY_NOTICES.md を参照）。

## 結果

- Yamcs をバージョンアップするときは、pom のバージョンを変えるだけで済みます。
- Yamcs Web UI の機能を自分で作り直すことはしません。
