"""Run management and HTTP API with a fake GMAT runner (Phase 3, GMAT 不要).

The fake runner copies the committed 01-leo reference outputs under the run's file
names, so the CZML conversion of a run is exercised with real GMAT data.
"""

import asyncio
import shutil
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.main import create_app
from app.gmat.runs import RunManager, RunnerResult, RunRecord, RunStatus
from app.gmat.script import validate_params
from tests.test_gmat_script_generation import VALID

REFERENCE = Path(__file__).resolve().parents[2] / "gmat" / "reference" / "01-leo"


async def copy_reference(script: Path, out_dir: Path) -> RunnerResult:
    out_dir.mkdir(parents=True, exist_ok=True)
    for f in REFERENCE.iterdir():
        shutil.copy(f, out_dir / f.name.replace("01-leo_", "run_"))
    (out_dir / "console.log").write_text("Mission run completed.\n")
    return RunnerResult(ok=True, output="ok")


async def failing(script: Path, out_dir: Path) -> RunnerResult:
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "console.log").write_text("Interpreter Exception\n")
    return RunnerResult(ok=False, output="Interpreter Exception")


class Gate:
    """A runner that waits until released, to observe the running state."""

    def __init__(self):
        self.release = asyncio.Event()

    async def __call__(self, script: Path, out_dir: Path) -> RunnerResult:
        await self.release.wait()
        return await copy_reference(script, out_dir)


def client_for(tmp_path: Path, runner) -> TestClient:
    return TestClient(create_app(RunManager(root=tmp_path / "runs", runner=runner)))


def wait_for(client: TestClient, run_id: str, *statuses: str, timeout: float = 30) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        record = client.get(f"/api/runs/{run_id}").json()
        if record["status"] in statuses:
            return record
        time.sleep(0.05)
    raise AssertionError(f"run {run_id} did not reach {statuses}: {record}")


def test_missions_provide_form_defaults(tmp_path):
    with client_for(tmp_path, copy_reference) as client:
        missions = client.get("/api/missions").json()
    leo = next(m for m in missions if m["id"] == "01-leo")
    assert leo["defaults"]["altitude_km"] == 500
    assert leo["defaults"]["epoch_utc"] == "2026-01-01 00:00:00"
    assert leo["defaults"]["duration_h"] == 24


def test_invalid_request_returns_japanese_field_errors(tmp_path):
    with client_for(tmp_path, copy_reference) as client:
        r = client.post(
            "/api/runs",
            json={"label": "x" * 41, "params": {**VALID, "altitude_km": 100}},
        )
        assert r.status_code == 422
        errors = {e["field"]: e["message"] for e in r.json()["errors"]}
        assert errors == {
            "altitude_km": "200 以上にしてください",
            "label": "40 文字以内にしてください",
        }
        assert client.get("/api/runs").json() == []


def test_run_succeeds_and_serves_czml_script_and_log(tmp_path):
    with client_for(tmp_path, copy_reference) as client:
        r = client.post("/api/runs", json={"label": " 太陽同期 ", "params": VALID})
        assert r.status_code == 201
        created = r.json()
        assert created["status"] == "queued" and created["label"] == "太陽同期"

        record = wait_for(client, created["id"], "succeeded", "failed")
        assert record["status"] == "succeeded", record
        assert record["started_at"] and record["finished_at"]

        czml = client.get(f"/api/runs/{created['id']}/czml").json()
        ids = {p["id"] for p in czml}
        assert {"document", "LeoSat", "LeoSatTwoBody/orbit-inertial"} <= ids

        script = client.get(f"/api/runs/{created['id']}/script").text
        assert "GMAT LeoSat.SMA = 7178.1363;" in script
        assert "Mission run completed." in client.get(f"/api/runs/{created['id']}/log").text
        assert [r["id"] for r in client.get("/api/runs").json()] == [created["id"]]


def test_failed_run_reports_what_to_do(tmp_path):
    with client_for(tmp_path, failing) as client:
        run_id = client.post("/api/runs", json={"params": VALID}).json()["id"]
        record = wait_for(client, run_id, "succeeded", "failed")
        assert record["status"] == "failed"
        assert "実行ログを確認" in record["error"]
        assert client.get(f"/api/runs/{run_id}/czml").status_code == 409
        assert "Interpreter Exception" in client.get(f"/api/runs/{run_id}/log").text


def test_runs_execute_one_at_a_time_and_busy_runs_cannot_be_deleted(tmp_path):
    gate = Gate()
    with client_for(tmp_path, gate) as client:
        first = client.post("/api/runs", json={"params": VALID}).json()["id"]
        second = client.post("/api/runs", json={"params": VALID}).json()["id"]
        wait_for(client, first, "running")
        assert client.get(f"/api/runs/{second}").json()["status"] == "queued"
        r = client.delete(f"/api/runs/{first}")
        assert r.status_code == 409 and "削除できません" in r.json()["message"]

        client.portal.call(gate.release.set)
        wait_for(client, first, "succeeded")
        wait_for(client, second, "succeeded")
        assert client.delete(f"/api/runs/{first}").status_code == 204
        assert client.get(f"/api/runs/{first}").status_code == 404
        assert [r["id"] for r in client.get("/api/runs").json()] == [second]


@pytest.mark.parametrize("bad_id", ["zzzzzzzzzzzz", "abc", "..%2F..%2Fetc"])
def test_unknown_or_malformed_ids_are_404(tmp_path, bad_id):
    with client_for(tmp_path, copy_reference) as client:
        for path in (f"/api/runs/{bad_id}", f"/api/runs/{bad_id}/script"):
            r = client.get(path)
            assert r.status_code == 404
            assert "見つかりません" in r.json()["message"]


def test_interrupted_runs_are_marked_failed_on_start(tmp_path):
    manager = RunManager(root=tmp_path / "runs", runner=copy_reference)
    params, _ = validate_params(VALID)
    run_dir = manager.root / "0123456789ab"
    run_dir.mkdir(parents=True)
    record = RunRecord(
        id="0123456789ab",
        label="",
        status=RunStatus.running,
        created_at="2026-12-15T00:00:00Z",
        params=params,
    )
    (run_dir / "run.json").write_text(record.model_dump_json())
    with TestClient(create_app(manager)) as client:
        record = client.get("/api/runs/0123456789ab").json()
    assert record["status"] == "failed"
    assert "もう一度実行してください" in record["error"]
