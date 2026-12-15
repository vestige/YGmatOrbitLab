"""座標系の違いを数値で確認する（GMAT 出力を独立実装 astropy/ERFA と比較）。

- EME2000 (GMAT EarthMJ2000Eq) と ICRF (GMAT EarthICRF) は同一ではない
- GMAT EarthFixed（OEM では REF_FRAME = TDR）は、IERS 地球姿勢パラメータを使う
  astropy の ITRS と 1 cm 未満で一致する → CZML の FIXED として使ってよい根拠（ADR-0008）
"""

from pathlib import Path

import astropy.units as u
import numpy as np
import pytest
from astropy.coordinates import GCRS, ITRS, CartesianRepresentation
from astropy.utils import iers

from app.ephemeris.oem import OemEphemeris, load_oem

SATS = ["LeoSat", "LeoSatTwoBody"]


@pytest.fixture(scope="module", autouse=True)
def offline_iers():
    # astropy-iers-data（uv.lock で固定）の同梱データだけを使い、ネットワークに依存しない
    with iers.conf.set_temp("auto_download", False):
        yield


@pytest.fixture(scope="module")
def output_dir(gmat_output_root: Path) -> Path:
    path = gmat_output_root / "01-leo"
    if not path.is_dir():
        pytest.skip(f"GMAT output not found: {path}")
    return path


def _oem(output_dir: Path, sat: str, suffix: str = "") -> OemEphemeris:
    return load_oem(output_dir / f"01-leo_{sat}{suffix}.oem")


@pytest.mark.parametrize("sat", SATS)
def test_gmat_frame_labels(output_dir: Path, sat: str):
    assert _oem(output_dir, sat).ref_frame == "EME2000"
    assert _oem(output_dir, sat, "_ICRF").ref_frame == "ICRF"
    # GMAT の EarthFixed は CCSDS の "TDR" (True of Date Rotating) として書き出される
    assert _oem(output_dir, sat, "_Fixed").ref_frame == "TDR"


@pytest.mark.parametrize("sat", SATS)
def test_eme2000_and_icrf_are_different_frames(output_dir: Path, sat: str):
    eme, icrf = _oem(output_dir, sat), _oem(output_dir, sat, "_ICRF")
    diff_m = np.linalg.norm(eme.positions_km - icrf.positions_km, axis=1) * 1e3
    # 同一視すると LEO で約 1.6 m の誤差になる（フレームバイアス）
    assert 1.0 < diff_m.max() < 2.0
    # 回転だけなので距離は変わらない
    np.testing.assert_allclose(
        np.linalg.norm(eme.positions_km, axis=1),
        np.linalg.norm(icrf.positions_km, axis=1),
        atol=1e-9,
    )


@pytest.mark.parametrize("sat", SATS)
def test_gmat_earthfixed_matches_astropy_itrs(output_dir: Path, sat: str):
    icrf, fixed = _oem(output_dir, sat, "_ICRF"), _oem(output_dir, sat, "_Fixed")
    gcrs = GCRS(CartesianRepresentation(icrf.positions_km.T * u.km), obstime=icrf.epochs)
    itrs = gcrs.transform_to(ITRS(obstime=icrf.epochs)).cartesian.xyz.to_value(u.km).T
    diff_m = np.linalg.norm(itrs - fixed.positions_km, axis=1) * 1e3
    assert diff_m.max() < 0.05  # 5 cm（実測は約 1 cm）


@pytest.mark.parametrize("sat", SATS)
def test_inertial_and_fixed_share_epochs(output_dir: Path, sat: str):
    icrf, fixed = _oem(output_dir, sat, "_ICRF"), _oem(output_dir, sat, "_Fixed")
    np.testing.assert_allclose((icrf.epochs - fixed.epochs).sec, 0.0, atol=1e-6)
