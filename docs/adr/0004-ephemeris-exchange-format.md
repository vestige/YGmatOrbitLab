# ADR-0004: エフェメリスの交換形式に CCSDS OEM を使い、座標系と時刻系を明示する

- 状態: 承認（CZML の座標系は [ADR-0008](0008-czml-reference-frames.md) で決定）
- 日付: 2026-12-15

## 背景

GMAT は CCSDS OEM、SPK、STK 形式などでエフェメリスを出力できます。CCSDS OEM は宇宙機関の間で使われる標準形式で、ヘッダに座標系（`REF_FRAME`）と時刻系（`TIME_SYSTEM`）を持っています。

## 決定

- GMAT と Python の間で軌道をやり取りする正式な形式は **CCSDS OEM（KVN 形式）** とします。
- OEM は既存の OSS（`oem` 1.0.1、MIT）でパースします。独自のパーサは書きません。
- OEM のヘッダにある `REF_FRAME` と `TIME_SYSTEM` は、読み込んだ後のデータ構造（`OemEphemeris`）にもそのまま持たせます。暗黙の既定値は使いません。
- **GMAT の EME2000（EarthMJ2000Eq）と Cesium の INERTIAL（ICRF）は同一視しません。** Phase 2 では次のどちらかを、精度の比較テストを付けて ADR に追記します（→ ADR-0008 で、GMAT に EarthICRF と EarthFixed を出力させる方式に決定しました）。
  - (a) Python（astropy / ERFA）で EME2000 を GCRS/ICRF に変換し、`INERTIAL` として渡す。
  - (b) GMAT に地球固定系の OEM を出力させ、`FIXED` として渡す。
- 単位は OEM が km と km/s、CZML が m と m/s です。km から m への変換は CZML の生成処理の中だけで行います。

## 結果

- GMAT 以外のツール（STK、Orekit など）が出力した OEM も同じ処理で扱えます。
- 参照出力のテストで、OEM のヘッダが `EME2000` と `UTC` であることを確かめています。
