"""CCSDS OEM loading via the `oem` library (https://github.com/bradsease/oem).

パース自体は既存 OSS に任せ、本モジュールは
「座標系・時刻系・単位を明示した単純なデータ構造」に詰め替えるだけにする。
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
from astropy.time import Time
from oem import OrbitEphemerisMessage


@dataclass(frozen=True)
class OemEphemeris:
    """A single-segment OEM ephemeris.

    positions_km / velocities_km_s は REF_FRAME で表された値（CCSDS OEM の単位は km, km/s）。
    epochs は TIME_SYSTEM の時刻系を持つ astropy Time。
    """

    object_name: str
    object_id: str
    center_name: str
    ref_frame: str
    time_system: str
    epochs: Time
    positions_km: np.ndarray
    velocities_km_s: np.ndarray

    @property
    def elapsed_s(self) -> np.ndarray:
        return (self.epochs - self.epochs[0]).sec


def load_oem(path: str | Path) -> OemEphemeris:
    message = OrbitEphemerisMessage.open(str(path))
    if len(message.segments) != 1:
        raise ValueError(f"expected exactly one OEM segment, got {len(message.segments)}")
    segment = message.segments[0]
    meta = segment.metadata
    states = list(segment.states)
    return OemEphemeris(
        object_name=meta["OBJECT_NAME"],
        object_id=meta["OBJECT_ID"],
        center_name=meta["CENTER_NAME"],
        ref_frame=meta["REF_FRAME"],
        time_system=meta["TIME_SYSTEM"],
        epochs=Time([s.epoch for s in states]),
        positions_km=np.array([s.position for s in states]),
        velocities_km_s=np.array([s.velocity for s in states]),
    )
