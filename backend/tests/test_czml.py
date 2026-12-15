"""OEM -> CZML 変換のテスト。"""

import json
from pathlib import Path

import astropy.units as u
import numpy as np
import pytest
from astropy.time import Time

from app.cli import mission_czml
from app.ephemeris.czml import (
    UnsupportedFrameError,
    czml_reference_frame,
    subsatellite_points_deg,
)
from app.ephemeris.oem import OemEphemeris, load_oem
from app.gmat.report import read_report

# ---------------------------------------------------------------------------
# REF_FRAME の対応（GMAT 不要）
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("ref_frame", "expected"),
    [("ICRF", "INERTIAL"), ("ITRF2014", "FIXED"), ("TDR", "FIXED"), ("icrf", "INERTIAL")],
)
def test_reference_frame_mapping(ref_frame: str, expected: str):
    assert czml_reference_frame(ref_frame) == expected


@pytest.mark.parametrize("ref_frame", ["EME2000", "TEME", "GCRF", "MOD"])
def test_frames_without_czml_equivalent_are_rejected(ref_frame: str):
    # EME2000 を INERTIAL (ICRF) と同一視しない
    with pytest.raises(UnsupportedFrameError):
        czml_reference_frame(ref_frame)


def _fake_ephem(ref_frame: str, time_system: str = "UTC") -> OemEphemeris:
    return OemEphemeris(
        object_name="X",
        object_id="X",
        center_name="EARTH",
        ref_frame=ref_frame,
        time_system=time_system,
        epochs=Time(["2026-01-01T00:00:00", "2026-01-01T00:01:00"], scale="utc"),
        positions_km=np.array([[7000.0, 0.0, 0.0], [0.0, 7000.0, 0.0]]),
        velocities_km_s=np.zeros((2, 3)),
    )


def test_subsatellite_point_requires_fixed_frame():
    with pytest.raises(UnsupportedFrameError):
        subsatellite_points_deg(_fake_ephem("ICRF"))


def test_subsatellite_point_on_equator():
    lonlat = subsatellite_points_deg(_fake_ephem("TDR"))
    np.testing.assert_allclose(lonlat, [[0.0, 0.0], [90.0, 0.0]], atol=1e-9)


# ---------------------------------------------------------------------------
# 01-leo の CZML（GMAT 参照出力から生成）
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module")
def gmat_dir(gmat_output_root: Path) -> Path:
    if not (gmat_output_root / "01-leo").is_dir():
        pytest.skip("GMAT output not found")
    return gmat_output_root


@pytest.fixture(scope="module")
def czml(gmat_dir: Path) -> dict[str, dict]:
    packets = mission_czml("01-leo", gmat_dir)
    # JSON として往復できること
    packets = json.loads(json.dumps(packets))
    return {p["id"]: p for p in packets}


def _samples(position: dict) -> tuple[np.ndarray, np.ndarray]:
    arr = np.array(position["cartesian"]).reshape(-1, 4)
    return arr[:, 0], arr[:, 1:]


def test_document_clock(czml):
    clock = czml["document"]["clock"]
    assert clock["interval"] == "2026-01-01T00:00:00.000Z/2026-01-02T00:00:00.000Z"
    assert clock["currentTime"] == "2026-01-01T00:00:00.000Z"


@pytest.mark.parametrize(
    ("packet_id", "oem_suffix", "frame"),
    [
        ("LeoSat", "LeoSat_Fixed", "FIXED"),
        ("LeoSat/orbit-inertial", "LeoSat_ICRF", "INERTIAL"),
        ("LeoSatTwoBody", "LeoSatTwoBody_Fixed", "FIXED"),
        ("LeoSatTwoBody/orbit-inertial", "LeoSatTwoBody_ICRF", "INERTIAL"),
    ],
)
def test_czml_positions_are_gmat_oem_in_metres(czml, gmat_dir, packet_id, oem_suffix, frame):
    position = czml[packet_id]["position"]
    oem = load_oem(gmat_dir / "01-leo" / f"01-leo_{oem_suffix}.oem")
    assert position["referenceFrame"] == frame
    assert position["epoch"] == "2026-01-01T00:00:00.000Z"
    assert position["interpolationAlgorithm"] == "LAGRANGE"
    assert position["interpolationDegree"] == 7
    t, xyz_m = _samples(position)
    np.testing.assert_allclose(t, np.arange(0, 86401, 60), atol=1e-6)
    # km -> m の変換だけで、値そのものは GMAT の出力
    np.testing.assert_array_equal(xyz_m, oem.positions_km * 1000.0)


def test_inertial_speed_property_is_gmat_velocity(czml, gmat_dir):
    prop = czml["LeoSatTwoBody"]["properties"]["inertialSpeedKmPerS"]
    speed = np.array(prop["number"]).reshape(-1, 2)[:, 1]
    np.testing.assert_allclose(speed, 7.612608557733, atol=1e-9)
    assert czml["LeoSatTwoBody"]["properties"]["orbitPeriodS"] == pytest.approx(5676.977, abs=1e-3)


@pytest.mark.parametrize("sat", ["LeoSat", "LeoSatTwoBody"])
def test_ground_track_matches_gmat_latitude_longitude(czml, gmat_dir, sat):
    # GMAT の Latitude/Longitude は GMAT の地球楕円体、地上軌跡は WGS84。差はごく小さい
    lonlat = np.array(
        czml[f"{sat}/ground-track"]["polyline"]["positions"]["cartographicDegrees"]
    ).reshape(-1, 3)[:, :2]
    report = read_report(gmat_dir / "01-leo" / f"01-leo_{sat}_report.txt")
    dlon = (lonlat[:, 0] - report["Earth.Longitude"] + 180.0) % 360.0 - 180.0
    np.testing.assert_allclose(dlon, 0.0, atol=1e-5)
    np.testing.assert_allclose(lonlat[:, 1], report["Earth.Latitude"], atol=1e-5)


def test_lagrange_interpolation_between_samples_keeps_two_body_radius(gmat_dir):
    # 60 s 間隔・7 次 Lagrange 補間（Cesium と同じ設定）で中間時刻の精度が十分なこと
    from oem import OrbitEphemerisMessage

    path = gmat_dir / "01-leo" / "01-leo_LeoSatTwoBody_ICRF.oem"
    message = OrbitEphemerisMessage.open(str(path))
    sma_km = 6878.1363
    t0 = message.span[0]
    for k in range(10, 1430, 97):
        state = message(t0 + (k * 60 + 30) * u.s)
        assert abs(np.linalg.norm(state.position) - sma_km) < 1e-3  # 1 m
