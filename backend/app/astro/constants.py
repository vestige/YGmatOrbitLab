"""Physical constants used for cross-checking GMAT results.

値は GMAT R2026a が実際に使う値に合わせている（出典を各定数に記載）。
単位は GMAT に合わせて km, s, deg とする。
"""

import math

# GMAT data/gravity/earth/JGM2.cof の POTFIELD 行: GM = 3.986004415e14 m^3/s^2
EARTH_MU_KM3_S2 = 398600.4415

# 同 POTFIELD 行: 基準半径 6378136.3 m（GMAT の Earth.EquatorialRadius 既定値と同じ）
EARTH_EQUATORIAL_RADIUS_KM = 6378.1363

# 同ファイル RECOEF 2 0: 正規化係数 C20 = -4.8416539e-4
# 非正規化 J2 = -C20 * sqrt(2n+1) (n=2, m=0)
JGM2_C20_NORMALIZED = -4.8416539e-4
EARTH_J2 = -JGM2_C20_NORMALIZED * math.sqrt(5.0)

SECONDS_PER_DAY = 86400.0
