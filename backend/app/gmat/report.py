"""Reader for GMAT ReportFile output (comma-delimited, header row)."""

from __future__ import annotations

import csv
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np

# GMAT の ModJulian は一般的な MJD (JD - 2400000.5) と基準日が異なる。
# GMAT: JD - 2430000.0 （基準 1941-01-05 12:00）。よって MJD = GMAT_MJD + 29999.5
GMAT_MJD_OFFSET_FROM_MJD = 29999.5
_MJD_EPOCH = datetime(1858, 11, 17, tzinfo=UTC)


def gmat_modjulian_to_datetime(gmat_mjd: float) -> datetime:
    """Convert a GMAT ModJulian value to datetime (same time scale as input; UTC for UTCModJulian).

    注意: datetime はうるう秒を表現できない。UTC のうるう秒をまたぐ区間の厳密な計算には
    astropy.time などを使うこと。
    """
    return _MJD_EPOCH + timedelta(days=gmat_mjd + GMAT_MJD_OFFSET_FROM_MJD)


@dataclass(frozen=True)
class GmatReport:
    """Columns of a GMAT report, keyed by the GMAT parameter name without the object prefix.

    例: 'LeoSat.Earth.Altitude' -> key 'Earth.Altitude'
    """

    object_name: str
    columns: dict[str, np.ndarray]

    def __getitem__(self, key: str) -> np.ndarray:
        return self.columns[key]

    def __len__(self) -> int:
        return len(next(iter(self.columns.values())))


def read_report(path: str | Path) -> GmatReport:
    """Read a GMAT ReportFile written with Delimiter=',' and WriteHeaders=true."""
    with Path(path).open(newline="") as f:
        rows = [row for row in csv.reader(f) if row]
    header, body = rows[0], rows[1:]
    if not body:
        raise ValueError(f"GMAT report has no data rows: {path}")

    object_names = {h.split(".", 1)[0] for h in header}
    if len(object_names) != 1:
        raise ValueError(f"report must contain a single object, got {sorted(object_names)}")
    object_name = object_names.pop()

    data = np.array([[float(v) for v in row] for row in body])
    columns = {h.split(".", 1)[1]: data[:, i] for i, h in enumerate(header)}
    return GmatReport(object_name=object_name, columns=columns)
