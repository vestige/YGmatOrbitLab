"""CCSDS OEM -> CZML conversion (CZML is written with czml3).

方針（ADR-0008）:
  * 座標変換は GMAT に任せる。GMAT が出力した
      - EarthICRF  OEM (REF_FRAME = ICRF) -> CZML referenceFrame INERTIAL
      - EarthFixed OEM (REF_FRAME = TDR)  -> CZML referenceFrame FIXED
    を使い、このモジュールでは単位変換 (km -> m) と時刻の相対秒化だけを行う。
  * 対応表にない REF_FRAME（特に EME2000）は暗黙に同一視せずエラーにする。
"""

from __future__ import annotations

import json
import pathlib
from dataclasses import dataclass
from typing import Any

import astropy.units as u
import numpy as np
from astropy.coordinates import EarthLocation
from czml3 import Clock, Document, Packet, Path, Point, Polyline, Position, PositionList
from czml3.enums import ClockRanges, ClockSteps
from czml3.properties import Color, Label, PolylineMaterial, SolidColorMaterial
from czml3.types import (
    Cartesian3Value,
    CartographicDegreesListValue,
    RgbaValue,
    TimeInterval,
)

from app.astro.constants import EARTH_MU_KM3_S2
from app.astro.twobody import orbital_period_s
from app.ephemeris.oem import OemEphemeris, load_oem

KM_TO_M = 1000.0

# OEM REF_FRAME -> CZML referenceFrame
#   ICRF: Cesium の INERTIAL は ICRF と定義されている。
#   ITRF*: 地球固定系。
#   TDR : CCSDS では "True of Date Rotating"。GMAT の EarthFixed はこの名前で出力されるが、
#         極運動と UT1 を含み、astropy の ITRS と 1 cm 以内で一致することを
#         tests/test_frames.py で確認している（ADR-0008）。
REF_FRAME_TO_CZML = {
    "ICRF": "INERTIAL",
    "ITRF": "FIXED",
    "ITRF2000": "FIXED",
    "ITRF2005": "FIXED",
    "ITRF2008": "FIXED",
    "ITRF2014": "FIXED",
    "ITRF2020": "FIXED",
    "TDR": "FIXED",
}

INTERPOLATION_DEGREE = 7  # GMAT の EphemerisFile.InterpolationOrder と同じ


class UnsupportedFrameError(ValueError):
    pass


def czml_reference_frame(ref_frame: str) -> str:
    try:
        return REF_FRAME_TO_CZML[ref_frame.upper()]
    except KeyError:
        raise UnsupportedFrameError(
            f"OEM REF_FRAME {ref_frame!r} has no CZML equivalent. "
            "EME2000 is not ICRF: export the ephemeris from GMAT in EarthICRF or EarthFixed."
        ) from None


def czml_epoch(ephem: OemEphemeris) -> str:
    """ISO 8601 UTC epoch string for CZML (requires TIME_SYSTEM = UTC)."""
    if ephem.time_system.upper() != "UTC":
        raise ValueError(f"only UTC ephemerides are supported, got {ephem.time_system!r}")
    return ephem.epochs[0].utc.isot + "Z"


def _cartesian_samples(ephem: OemEphemeris) -> list[float]:
    """[t0, x0, y0, z0, t1, ...] with t in seconds since the first epoch and xyz in metres.

    経過秒は astropy の UTC 時刻差（うるう秒を考慮した SI 秒）で、Cesium の JulianDate と同じ扱い。
    """
    t = np.round(ephem.elapsed_s, 6)  # OEM epochs have ms resolution; drop float noise
    xyz_m = ephem.positions_km * KM_TO_M
    return np.column_stack([t, xyz_m]).ravel().tolist()


def sampled_position(ephem: OemEphemeris) -> Position:
    return Position(
        epoch=czml_epoch(ephem),
        referenceFrame=czml_reference_frame(ephem.ref_frame),
        interpolationAlgorithm="LAGRANGE",
        interpolationDegree=INTERPOLATION_DEGREE,
        cartesian=Cartesian3Value(values=_cartesian_samples(ephem)),
    )


def subsatellite_points_deg(fixed: OemEphemeris) -> np.ndarray:
    """Geodetic (WGS84) longitude/latitude [deg] of the sub-satellite points, shape (n, 2)."""
    if czml_reference_frame(fixed.ref_frame) != "FIXED":
        raise UnsupportedFrameError(f"ground track needs an Earth-fixed OEM, got {fixed.ref_frame}")
    loc = EarthLocation.from_geocentric(*(fixed.positions_km.T * u.km))
    geo = loc.to_geodetic("WGS84")
    return np.column_stack([geo.lon.to_value(u.deg), geo.lat.to_value(u.deg)])


def _period_from_state(ephem: OemEphemeris) -> float:
    r = np.linalg.norm(ephem.positions_km[0])
    v = np.linalg.norm(ephem.velocities_km_s[0])
    sma = 1.0 / (2.0 / r - v**2 / EARTH_MU_KM3_S2)  # vis-viva
    return orbital_period_s(sma)


@dataclass(frozen=True)
class SatelliteEphemerides:
    """GMAT outputs for one spacecraft (both from the same propagation)."""

    key: str
    label: str
    color_rgba: tuple[int, int, int, int]
    inertial: OemEphemeris  # REF_FRAME = ICRF
    fixed: OemEphemeris  # REF_FRAME = TDR (GMAT EarthFixed)
    description: str = ""


def _check_pair(sat: SatelliteEphemerides) -> None:
    if czml_reference_frame(sat.inertial.ref_frame) != "INERTIAL":
        raise UnsupportedFrameError(f"{sat.key}: inertial OEM must be ICRF")
    if czml_reference_frame(sat.fixed.ref_frame) != "FIXED":
        raise UnsupportedFrameError(f"{sat.key}: fixed OEM must be Earth-fixed")
    if len(sat.inertial.epochs) != len(sat.fixed.epochs) or not np.allclose(
        (sat.inertial.epochs - sat.fixed.epochs).sec, 0.0, atol=1e-6
    ):
        raise ValueError(f"{sat.key}: inertial and fixed OEMs must share epochs")


def _color(rgba: tuple[int, int, int, int]) -> Color:
    return Color(rgba=RgbaValue(values=list(rgba)))


def satellite_packets(sat: SatelliteEphemerides) -> list[Packet]:
    _check_pair(sat)
    start, stop = sat.fixed.epochs[0].utc.isot + "Z", sat.fixed.epochs[-1].utc.isot + "Z"
    availability = TimeInterval(start=start, end=stop)
    period = _period_from_state(sat.inertial)
    faded = (*sat.color_rgba[:3], 110)

    speed = np.linalg.norm(sat.inertial.velocities_km_s, axis=1)
    speed_samples = np.column_stack([np.round(sat.inertial.elapsed_s, 6), speed]).ravel().tolist()

    marker = Packet(
        id=sat.key,
        name=sat.label,
        description=sat.description,
        availability=availability,
        position=sampled_position(sat.fixed),
        point=Point(pixelSize=10, color=_color(sat.color_rgba), outlineWidth=1),
        label=Label(
            text=sat.label,
            font="16px sans-serif",
            fillColor=_color(sat.color_rgba),
            pixelOffset={"cartesian2": [12, -12]},
        ),
        # GMAT の物理計算値（慣性系での速さ）を時系列で埋め込む
        properties={
            "inertialSpeedKmPerS": {
                "epoch": czml_epoch(sat.inertial),
                "interpolationAlgorithm": "LAGRANGE",
                "interpolationDegree": INTERPOLATION_DEGREE,
                "number": speed_samples,
            },
            "orbitPeriodS": period,
        },
    )
    orbit = Packet(
        id=f"{sat.key}/orbit-inertial",
        name=f"{sat.label} orbit (ICRF)",
        parent=sat.key,
        availability=availability,
        position=sampled_position(sat.inertial),
        path=Path(
            show=True,
            leadTime=period / 2,
            trailTime=period / 2,
            width=1.5,
            resolution=60,
            material=PolylineMaterial(solidColor=SolidColorMaterial(color=_color(sat.color_rgba))),
        ),
    )
    lonlat = subsatellite_points_deg(sat.fixed)
    ground_track = Packet(
        id=f"{sat.key}/ground-track",
        name=f"{sat.label} ground track",
        parent=sat.key,
        polyline=Polyline(
            positions=PositionList(
                cartographicDegrees=CartographicDegreesListValue(
                    values=np.column_stack([lonlat, np.zeros(len(lonlat))]).ravel().tolist()
                )
            ),
            arcType="GEODESIC",
            width=1,
            material=PolylineMaterial(solidColor=SolidColorMaterial(color=_color(faded))),
        ),
    )
    return [marker, orbit, ground_track]


def build_czml(
    name: str, satellites: list[SatelliteEphemerides], multiplier: float = 60.0
) -> Document:
    if not satellites:
        raise ValueError("at least one satellite is required")
    first = satellites[0].fixed
    start, stop = first.epochs[0].utc.isot + "Z", first.epochs[-1].utc.isot + "Z"
    preamble = Packet(
        id="document",
        name=name,
        version="1.0",
        clock=Clock(
            interval=TimeInterval(start=start, end=stop),
            currentTime=start,
            multiplier=multiplier,
            range=ClockRanges.LOOP_STOP,
            step=ClockSteps.SYSTEM_CLOCK_MULTIPLIER,
        ),
    )
    packets = [preamble]
    for sat in satellites:
        packets.extend(satellite_packets(sat))
    return Document(packets=packets)


def to_json_obj(document: Document) -> list[dict[str, Any]]:
    import json

    return json.loads(document.to_json(indent=None))


def outputs_czml(name: str, satellites: list[dict], out_dir: pathlib.Path) -> list[dict]:
    """CZML packets from a GMAT output directory.

    ``satellites`` items have the keys of ``[[visualization.satellites]]`` in mission.toml:
    key, label, color_rgba, inertial_oem, fixed_oem.
    """
    ephemerides = [
        SatelliteEphemerides(
            key=s["key"],
            label=s["label"],
            color_rgba=tuple(s["color_rgba"]),
            inertial=load_oem(out_dir / s["inertial_oem"]),
            fixed=load_oem(out_dir / s["fixed_oem"]),
            description=f"GMAT output: {s['inertial_oem']}, {s['fixed_oem']}",
        )
        for s in satellites
    ]
    return json.loads(build_czml(name, ephemerides).to_json(indent=None))
