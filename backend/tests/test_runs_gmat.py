"""A generated script run by real GMAT through RunManager (make test-gmat のみ).

Set ORBITLAB_RUN_GMAT=1 to enable; it needs the GMAT container (make gmat-build) or
GMAT_RUNNER=native.
"""

import asyncio
import json
import os

import numpy as np
import pytest

from app.astro import twobody as tb
from app.gmat.report import read_report
from app.gmat.runs import RunManager, RunStatus
from app.gmat.script import validate_params

pytestmark = pytest.mark.skipif(
    os.environ.get("ORBITLAB_RUN_GMAT") != "1", reason="set ORBITLAB_RUN_GMAT=1 to run GMAT"
)

# 高度 800 km、傾斜角 98.6 deg のやや楕円の軌道を 3 時間（01-leo とは別の条件）
PARAMS = {
    "epoch_utc": "2026-03-01 12:00:00",
    "altitude_km": 800,
    "eccentricity": 0.01,
    "inclination_deg": 98.6,
    "raan_deg": 30,
    "aop_deg": 90,
    "true_anomaly_deg": 10,
    "duration_h": 3,
}


def test_generated_script_runs_in_gmat(tmp_path):
    params, errors = validate_params(PARAMS)
    assert errors == []

    async def run():
        manager = RunManager(root=tmp_path / "runs")
        manager.start()
        record = manager.submit(params, "integration")
        await manager.wait_idle()
        await manager.stop()
        return manager, manager.get(record.id)

    manager, record = asyncio.run(run())
    assert record.status == RunStatus.succeeded, record.error

    out = tmp_path / "runs" / record.id / "output"
    report = read_report(out / "run_LeoSatTwoBody_report.txt")
    np.testing.assert_allclose(report["Earth.SMA"], params.sma_km, atol=1e-6)
    np.testing.assert_allclose(report["Earth.ECC"], 0.01, atol=1e-9)
    np.testing.assert_allclose(
        report["Earth.OrbitPeriod"], tb.orbital_period_s(params.sma_km), atol=1e-6
    )
    assert report["ElapsedSecs"][-1] == pytest.approx(3 * 3600)

    czml = json.loads(manager.czml_path(record.id).read_text())
    document = next(p for p in czml if p["id"] == "document")
    assert document["clock"]["interval"].startswith("2026-03-01T12:00:00")
