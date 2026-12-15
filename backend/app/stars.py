"""Bright stars from the Yale Bright Star Catalogue, 5th Revised Ed. (BSC5).

Source: Hoffleit D., Warren Jr W.H., 1991, CDS/ADC catalogue V/50
(file ``catalog.gz``, fetched by ``tools/fetch-bsc5.sh``).

Positions are equinox J2000, epoch 2000.0 (FK5), which agrees with ICRF to well
below the display resolution, so the frontend treats them as ICRF directions.
"""

from __future__ import annotations

import gzip
from dataclasses import dataclass
from pathlib import Path

# Records whose catalog V magnitude does not describe the star as it normally appears.
EXCLUDED_HR = {
    5958: "T CrB: recurrent nova; catalog V = 2.0 is the outburst maximum (quiescent V ~ 10)",
}

SOURCE = "Yale Bright Star Catalogue, 5th Revised Ed. (Hoffleit & Warren 1991), CDS/ADC V/50"


@dataclass(frozen=True)
class BrightStar:
    hr: int
    name: str
    ra_deg: float
    dec_deg: float
    vmag: float


def _field(line: str, start: int, end: int) -> str:
    """Byte range in the ReadMe's 1-based, inclusive notation."""
    return line[start - 1 : end].strip()


def parse_line(line: str) -> BrightStar | None:
    """Parse one catalog record; None for records without J2000 position or V magnitude."""
    ra_h, vmag = _field(line, 76, 77), _field(line, 103, 107)
    if not ra_h or not vmag:
        return None
    ra_deg = 15.0 * (
        int(ra_h) + int(_field(line, 78, 79)) / 60 + float(_field(line, 80, 83)) / 3600
    )
    dec_abs = (
        int(_field(line, 85, 86))
        + int(_field(line, 87, 88)) / 60
        + int(_field(line, 89, 90)) / 3600
    )
    dec_deg = -dec_abs if _field(line, 84, 84) == "-" else dec_abs
    return BrightStar(
        hr=int(_field(line, 1, 4)),
        name=_field(line, 5, 14),
        ra_deg=round(ra_deg, 5),
        dec_deg=round(dec_deg, 5),
        vmag=float(vmag),
    )


def read_catalog(path: Path, max_vmag: float) -> list[BrightStar]:
    """Stars with V <= max_vmag, brightest first."""
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="ascii") as f:
        stars = [
            s
            for s in map(parse_line, f)
            if s is not None and s.vmag <= max_vmag and s.hr not in EXCLUDED_HR
        ]
    return sorted(stars, key=lambda s: (s.vmag, s.hr))


def stars_document(stars: list[BrightStar], max_vmag: float) -> dict:
    return {
        "source": SOURCE,
        "frame": "ICRF (catalog: FK5 J2000, epoch 2000.0)",
        "maxVmag": max_vmag,
        "excluded": [{"hr": hr, "reason": reason} for hr, reason in sorted(EXCLUDED_HR.items())],
        "stars": [
            {"hr": s.hr, "name": s.name, "raDeg": s.ra_deg, "decDeg": s.dec_deg, "vmag": s.vmag}
            for s in stars
        ],
    }
