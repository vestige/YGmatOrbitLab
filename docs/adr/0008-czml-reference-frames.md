# ADR-0008: CZML の座標系には GMAT が出力した ICRF と EarthFixed を使う

- 状態: 承認
- 日付: 2026-12-15
- 関連: ADR-0004（ここで残した課題を決定する）、ADR-0006

## 背景

Cesium の CZML で使える座標系は `INERTIAL`（ICRF）と `FIXED`（地球固定）の 2 つだけです。一方、Phase 1 で GMAT が出力した OEM は EME2000（`EarthMJ2000Eq`）でした。

ADR-0004 では次の 2 案を挙げ、精度を測ってから決めることにしていました。

- (a) Python で EME2000 を ICRF に変換する
- (b) GMAT に地球固定系の OEM を出力させる

Phase 2 で、01-leo を使って実際の差を測りました（`backend/tests/test_frames.py` と `frontend/src/lib/satelliteState.test.ts`）。

| 比較 | 差（最大） |
|---|---|
| GMAT の EME2000 と GMAT の ICRF（同一視した場合の誤差） | **1.56 m** |
| GMAT の EarthFixed と astropy の ITRS（GMAT の ICRF 出力を IERS の EOP を使って変換したもの） | **9.5 mm** |
| Cesium 内部の ICRF→地球固定系の変換（EOP なし）と GMAT の EarthFixed | **約 30〜40 m** |
| Cesium の WGS84 測地座標と GMAT の Latitude / Longitude / Altitude | 1e-5° 未満、高度で約 1 m |

補足事項です。

- GMAT は EarthFixed を OEM の `REF_FRAME = TDR`（True of Date Rotating）として書き出します。ただし数値は極運動と UT1 を含む ITRS と 1 cm 以内で一致しており、実態は ITRF 相当です。
- Cesium の ICRF→地球固定系の変換は、既定では地球回転パラメータ（`EarthOrientationParameters`）を使いません。そのため UT1−UTC（2026-01-01 時点で 0.074 秒）の分だけ地球の回転角がずれ、LEO では数十 m の差になります。

## 決定

1. **座標変換は GMAT が行います。** GMAT スクリプトで、同じ伝播結果を次の 2 つの座標系で OEM に出力します。
   - `EarthICRF`（`REF_FRAME = ICRF`）→ CZML の `INERTIAL`
   - `EarthFixed`（`REF_FRAME = TDR`）→ CZML の `FIXED`
2. Python（`app/ephemeris/czml.py`）が行うのは、km から m への単位変換と、エポックからの経過秒の計算だけです。REF_FRAME と CZML の座標系の対応は **明示した対応表** に従い、表にない座標系（EME2000、TEME など）はエラーにします。
3. **衛星の位置（マーカー）と、画面に表示する緯度・経度・高度には `FIXED`（GMAT の EarthFixed）を使います。** Cesium 内部の慣性系→地球固定系の変換は通さないので、GMAT の計算結果がそのまま表示されます。
4. **1 周分の軌道の線には `INERTIAL`（GMAT の ICRF）を使います。** 慣性空間で閉じた軌道を描くには慣性系のデータが必要なためです。この線は Cesium の変換を通るので数十 m ずれますが、画面上では区別できない大きさです。そのずれの大きさは画面に「ICRF 変換差」として表示し、教材として使います。
5. 地上軌跡（衛星直下点）は、GMAT の EarthFixed の位置を astropy で WGS84 の測地座標に変換して作ります。GMAT の Latitude / Longitude との一致はテストで確かめています。

## 検討した代替案

- **(a) Python（astropy / ERFA）で EME2000 を ICRF に変換する：** 実装はできます。しかし GMAT が直接 ICRF を出力できるので、変換を自前で持つ理由がありません。
- **INERTIAL だけを渡し、地球固定系への変換は Cesium に任せる：** 実装は最も単純ですが、Cesium に EOP を読み込ませない限り数十 m の誤差が出ます。また「表示された位置が GMAT の計算と一致する」ことを確かめにくくなります。
- **Cesium に EOP を読み込ませる：** EOP データの入手・更新とその利用条件の管理が必要になります。表示の精度は 3 で確保できているので採用しません。

## 結果

- CZML のサイズは 01-leo（2 機 × 2 座標系 × 1441 点）で約 0.6 MB です。
- 新しいミッションを追加するときは、GMAT スクリプトに EarthICRF と EarthFixed の EphemerisFile を加えます。
- 将来、GMAT 以外が出力した OEM（例えば EME2000 のもの）を表示する場合は、別の ADR で変換方法を決めます。
