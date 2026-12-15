# 用語集

| 用語 | 説明 | 本プロジェクトでの登場箇所 |
|---|---|---|
| **Orbit Propagation（軌道伝播）** | ある時刻の衛星の状態（位置と速度）から、運動方程式を数値積分して将来や過去の状態を求めること。精度は、力学モデルと積分器の設定で決まる。 | GMAT の `Propagator` と `Propagate` コマンド（Phase 1） |
| **Ephemeris（エフェメリス、軌道暦）** | 時刻と、その時刻の位置・速度を並べた表。決まった間隔で出力し、間の時刻は補間で求める。 | GMAT の `EphemerisFile`（Phase 1） |
| **Keplerian Elements（ケプラー軌道要素）** | 軌道を表す 6 つの数：軌道長半径 a、離心率 e、軌道傾斜角 i、昇交点赤経 Ω、近地点引数 ω、真近点角 ν。二体問題では ν 以外は一定になる。 | [missions/01-leo](../missions/01-leo/README.md) |
| **ECI（地球中心慣性座標系）** | 地球の中心を原点とし、恒星に対して回転しない座標系の総称。J2000（EME2000）、ICRF/GCRF、TOD など複数の実装があり、互いに少しずつ違う。 | GMAT の `EarthMJ2000Eq`、OEM の `EME2000` |
| **ECEF（地球中心地球固定座標系）** | 地球と一緒に回転する座標系。緯度・経度・地上局の位置はこの系で表す。ECI との変換には、歳差・章動・地球の自転・極運動（EOP）が関わる。 | GMAT の `EarthFixed`、CZML の `FIXED` |
| **J2000 / EME2000** | 2000 年 1 月 1 日 12:00 TT の平均赤道と平均春分点を基準にした慣性系。GMAT の `EarthMJ2000Eq` にあたる。 | OEM の `REF_FRAME` |
| **ICRF** | 国際天文基準座標系。遠方のクエーサーの位置で定義される。EME2000 とはフレームバイアス（数十ミリ秒角）だけ向きが違う。Cesium の `INERTIAL` は ICRF を指す。 | Phase 2 |
| **UTC / TAI / TT** | UTC は協定世界時でうるう秒がある。TAI は国際原子時（UTC + 37 秒、2017 年以降）。TT は地球時（TAI + 32.184 秒）。GMAT は内部で A.1 時刻系を使い、出力するときに指定した時刻系へ変換する。 | OEM の `TIME_SYSTEM` |
| **Force Model（力学モデル）** | 衛星にかかる力のモデル。地球の重力場（球面調和関数の次数と階数）、他の天体の引力、大気抵抗、太陽輻射圧、相対論補正などを含む。 | GMAT の `ForceModel`（01-leo では JGM-2 4×4 ＋太陽と月） |
| **J2** | 地球の扁平さを表す重力場の係数（約 1.0826×10⁻³）。昇交点の歳差や近地点の回転を引き起こす、LEO で最も大きな摂動。 | 01-leo のテスト |
| **ΔV（デルタブイ）** | 軌道を変えるのに必要な速度の変化量（m/s）。燃料の消費量は、ロケット方程式により ΔV と比推力から決まる。 | Phase 3（03-maneuver）、Phase 6 |
| **Maneuver（マヌーバ、軌道変更）** | スラスタを噴射して軌道を変えること。瞬間的に速度を変える Impulsive Burn と、時間をかけて噴射する Finite Burn がある。 | GMAT の `ImpulsiveBurn` と `Maneuver` コマンド（Phase 3 / 6） |
| **AOS / LOS** | Acquisition of Signal と Loss of Signal。地上局から見て、衛星が最低仰角より上に昇った時刻と沈んだ時刻。その間が通信可能時間（パス）になる。 | Phase 4 |
| **Ground Track（地上軌跡）** | 衛星の真下の地点（直下点）が地表に描く軌跡。地球が自転するため、周回ごとに西へずれる。 | GMAT の `GroundTrackPlot`、Cesium（Phase 2） |
| **CCSDS** | 宇宙データシステム諮問委員会。NASA・ESA・JAXA などの宇宙機関が参加し、宇宙のデータ形式や通信プロトコルを標準化している。 | OEM、Space Packet、XTCE |
| **OEM（Orbit Ephemeris Message）** | CCSDS の軌道データメッセージ（ODM、CCSDS 502.0-B）の一種で、エフェメリスを機関の間で交換するための標準形式。ヘッダに座標系と時刻系を持つ。 | GMAT の出力（Phase 1） |
| **CZML** | Cesium の時系列シーン記述形式（JSON）。位置は m 単位で書き、座標系は `FIXED` か `INERTIAL` を指定する。 | Phase 2 |
| **XTCE** | XML Telemetric and Command Exchange。テレメトリとコマンドの定義を記述する標準（OMG と CCSDS 660）。 | Yamcs の MDB（Phase 5） |
| **Telemetry（テレメトリ）** | 衛星から地上へ送られる状態データ（位置、電圧、温度、モードなど）。 | Phase 5 |
| **Telecommand（テレコマンド）** | 地上から衛星へ送る指令。衛星はそれを受理するか拒否するかを判断し、実行結果を返す。 | Phase 6 |
| **Mission Database（MDB）** | パケットの構造、パラメータ、校正式、制限値（アラーム）、コマンドを定義したデータベース。Yamcs はこれに従ってパケットを解読する。 | Phase 5 |
| **Space Packet** | CCSDS Space Packet Protocol（CCSDS 133.0-B）のパケット。APID（アプリケーション ID）とシーケンスカウンタを持つ 6 バイトのヘッダが付く。 | Phase 5 |
