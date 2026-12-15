"""Mission 01-leo: GMAT の計算結果を理論値と比較する。

二体問題モデル (LeoSatTwoBody) は解析解と厳密に一致するはず。
JGM-2 モデル (LeoSat) は J2 の影響で理論値からずれるが、そのずれ方
（RAAN の西向きドリフト、交点周期の短縮）が J2 理論と整合することを確認する。
"""

from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import pytest

from app.astro import twobody as tb
from app.astro.constants import EARTH_EQUATORIAL_RADIUS_KM
from app.ephemeris.oem import OemEphemeris, load_oem
from app.gmat.report import GmatReport, gmat_modjulian_to_datetime, read_report
from app.missions import load_mission

MISSION = load_mission("01-leo")
ORBIT = MISSION["initial_orbit"]
SMA_KM = EARTH_EQUATORIAL_RADIUS_KM + ORBIT["altitude_km"]
INC_DEG = ORBIT["inclination_deg"]
DURATION_S = MISSION["simulation"]["duration_s"]
STEP_S = MISSION["simulation"]["ephemeris_step_s"]


@pytest.fixture(scope="module")
def output_dir(gmat_output_root: Path) -> Path:
    path = gmat_output_root / "01-leo"
    if not path.is_dir():
        pytest.skip(f"GMAT output not found: {path} (run `make simulate MISSION=01-leo`)")
    return path


def _report(output_dir: Path, sat: str) -> GmatReport:
    return read_report(output_dir / f"01-leo_{sat}_report.txt")


def _oem(output_dir: Path, sat: str) -> OemEphemeris:
    return load_oem(output_dir / f"01-leo_{sat}.oem")


def _ascending_node_times(report: GmatReport) -> np.ndarray:
    """Times [s] where Z (EarthMJ2000Eq) crosses zero going north, by linear interpolation."""
    t, z = report["ElapsedSecs"], report["EarthMJ2000Eq.Z"]
    i = np.where((z[:-1] < 0.0) & (z[1:] >= 0.0))[0]
    return t[i] - z[i] * (t[i + 1] - t[i]) / (z[i + 1] - z[i])


# ---------------------------------------------------------------------------
# 時刻系
# ---------------------------------------------------------------------------


def test_gmat_modjulian_epoch_differs_from_standard_mjd(output_dir: Path):
    report = _report(output_dir, "LeoSat")
    # GMAT の UTCModJulian 31041.5 は 2026-01-01T00:00:00 UTC（標準 MJD では 61041.0）
    assert report["UTCModJulian"][0] == pytest.approx(31041.5)
    assert gmat_modjulian_to_datetime(report["UTCModJulian"][0]) == datetime(2026, 1, 1, tzinfo=UTC)
    assert report["ElapsedSecs"][-1] == pytest.approx(DURATION_S)


# ---------------------------------------------------------------------------
# 二体問題モデル vs 解析解
# ---------------------------------------------------------------------------


def test_twobody_radius_and_speed_are_constant(output_dir: Path):
    report = _report(output_dir, "LeoSatTwoBody")
    np.testing.assert_allclose(report["Earth.RMAG"], SMA_KM, atol=1e-6)  # 1 mm
    np.testing.assert_allclose(
        report["EarthMJ2000Eq.VMAG"], tb.circular_speed_km_s(SMA_KM), atol=1e-9
    )


def test_twobody_reported_period_matches_kepler(output_dir: Path):
    report = _report(output_dir, "LeoSatTwoBody")
    np.testing.assert_allclose(report["Earth.OrbitPeriod"], tb.orbital_period_s(SMA_KM), atol=1e-6)


def test_twobody_measured_nodal_period_matches_kepler(output_dir: Path):
    nodes = _ascending_node_times(_report(output_dir, "LeoSatTwoBody"))
    assert len(nodes) >= 14  # 24 h / 94.6 min = 15.2 周
    # 線形補間による交点時刻の誤差を考慮して 0.05 s
    assert np.diff(nodes).mean() == pytest.approx(tb.orbital_period_s(SMA_KM), abs=0.05)


def test_twobody_orbit_plane_is_fixed(output_dir: Path):
    report = _report(output_dir, "LeoSatTwoBody")
    np.testing.assert_allclose(report["EarthMJ2000Eq.INC"], INC_DEG, atol=1e-9)
    assert report["Earth.ECC"].max() < 1e-10


def test_twobody_ephemeris_matches_analytic_propagation(output_dir: Path):
    ephem = _oem(output_dir, "LeoSatTwoBody")
    for k in (0, len(ephem.epochs) // 3, len(ephem.epochs) - 1):
        t = ephem.elapsed_s[k]
        r_ref, v_ref = tb.propagate_circular(SMA_KM, INC_DEG, ORBIT["raan_deg"], 0.0, t)
        assert np.linalg.norm(ephem.positions_km[k] - r_ref) < 1e-3  # 1 m
        assert np.linalg.norm(ephem.velocities_km_s[k] - v_ref) < 1e-6  # 1 mm/s


def test_geodetic_altitude_is_not_constant_even_for_circular_orbit(output_dir: Path):
    # GMAT の Altitude は扁平な地球楕円体からの高度。半径一定の円軌道でも緯度により変わる
    alt = _report(output_dir, "LeoSatTwoBody")["Earth.Altitude"]
    assert alt.min() == pytest.approx(500.0, abs=0.01)
    assert 510.0 < alt.max() < 515.0


# ---------------------------------------------------------------------------
# JGM-2 4x4 + Sun/Moon モデル vs J2 理論
# ---------------------------------------------------------------------------


def test_full_model_raan_drift_matches_j2_theory(output_dir: Path):
    report = _report(output_dir, "LeoSat")
    raan_deg = np.degrees(np.unwrap(np.radians(report["EarthMJ2000Eq.RAAN"])))
    slope_deg_day = np.polyfit(report["ElapsedSecs"] / 86400.0, raan_deg, 1)[0]
    expected = tb.j2_raan_rate_deg_day(SMA_KM, 0.0, INC_DEG)
    assert slope_deg_day == pytest.approx(expected, rel=0.02)


def test_full_model_nodal_period_is_shorter_than_kepler(output_dir: Path):
    nodal = np.diff(_ascending_node_times(_report(output_dir, "LeoSat"))).mean()
    shortening = tb.orbital_period_s(SMA_KM) - nodal
    # J2 の影響で交点周期は約 11.6 s 短くなる
    assert 10.0 < shortening < 13.0


def test_full_model_orbit_stays_near_initial(output_dir: Path):
    report = _report(output_dir, "LeoSat")
    assert np.ptp(report["Earth.RMAG"]) < 20.0
    np.testing.assert_allclose(report["EarthMJ2000Eq.INC"], INC_DEG, atol=0.1)
    np.testing.assert_allclose(report["TotalMass"], MISSION["spacecraft"]["mass_kg"])


# ---------------------------------------------------------------------------
# CCSDS OEM
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("sat", ["LeoSat", "LeoSatTwoBody"])
def test_oem_metadata(output_dir: Path, sat: str):
    ephem = _oem(output_dir, sat)
    assert ephem.object_name == sat
    assert ephem.center_name.upper() == "EARTH"
    # GMAT の EarthMJ2000Eq は OEM 上 EME2000 と表記される（ICRF とは別の座標系として扱う）
    assert ephem.ref_frame == "EME2000"
    assert ephem.time_system == "UTC"
    assert ephem.epochs[0].isot == "2026-01-01T00:00:00.000"


@pytest.mark.parametrize("sat", ["LeoSat", "LeoSatTwoBody"])
def test_oem_has_regular_steps_over_24h(output_dir: Path, sat: str):
    ephem = _oem(output_dir, sat)
    assert len(ephem.epochs) == int(DURATION_S / STEP_S) + 1
    np.testing.assert_allclose(np.diff(ephem.elapsed_s), STEP_S, atol=1e-6)


@pytest.mark.parametrize("sat", ["LeoSat", "LeoSatTwoBody"])
def test_oem_initial_state_matches_keplerian_elements(output_dir: Path, sat: str):
    ephem = _oem(output_dir, sat)
    r0, v0 = tb.keplerian_to_cartesian(
        SMA_KM,
        ORBIT["eccentricity"],
        INC_DEG,
        ORBIT["raan_deg"],
        ORBIT["aop_deg"],
        ORBIT["true_anomaly_deg"],
    )
    np.testing.assert_allclose(ephem.positions_km[0], r0, atol=1e-9)
    np.testing.assert_allclose(ephem.velocities_km_s[0], v0, atol=1e-12)


@pytest.mark.parametrize("sat", ["LeoSat", "LeoSatTwoBody"])
def test_oem_is_consistent_with_report(output_dir: Path, sat: str):
    # ReportFile は積分ステップ（MaxStep=60 s）ごと、OEM は 60 s 間隔の補間値。
    # 両者の時刻差は 1e-6 s 未満なので、位置差は 1 m 未満のはず。
    report, ephem = _report(output_dir, sat), _oem(output_dir, sat)
    assert len(report) == len(ephem.epochs)
    np.testing.assert_allclose(report["ElapsedSecs"], ephem.elapsed_s, atol=1e-6)
    r_report = np.column_stack(
        [report["EarthMJ2000Eq.X"], report["EarthMJ2000Eq.Y"], report["EarthMJ2000Eq.Z"]]
    )
    assert np.linalg.norm(r_report - ephem.positions_km, axis=1).max() < 1e-3
