"""GMAT batch runs (Phase 3).

Each run lives in ``gmat/runs/<run-id>/``::

    run.json     RunRecord (status, parameters, times)
    run.script   generated GMAT script
    output/      GMAT outputs (OEM, reports, console.log)
    run.czml     CZML for the frontend, written when the run succeeded

Runs are executed one at a time by a single worker: GMAT in the amd64 container is
emulated on Apple silicon, and the learner should see a queue rather than a slow machine.
The record on disk is the source of truth, so the run list survives a backend restart;
runs that were queued or running when the backend stopped are marked failed on start.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import secrets
import shutil
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from enum import StrEnum
from pathlib import Path

from pydantic import BaseModel

from app.ephemeris.czml import outputs_czml
from app.gmat.script import OrbitParams, output_files, render_script
from app.missions import REPO_ROOT

log = logging.getLogger(__name__)

RUNS_DIR = REPO_ROOT / "gmat" / "runs"
RUN_SCRIPT = REPO_ROOT / "tools" / "gmat-run.sh"
OUTPUT_PREFIX = "run"
RUN_ID_PATTERN = re.compile(r"^[0-9a-f]{12}$")

# Same satellites, labels and colors as [[visualization.satellites]] of missions/01-leo
VISUALIZATION = (
    ("LeoSat", (255, 80, 80, 255)),
    ("LeoSatTwoBody", (80, 220, 120, 255)),
)


def template_visualization(prefix: str) -> list[dict]:
    return [
        {
            "key": key,
            "label": key,
            "color_rgba": list(color),
            "inertial_oem": f"{prefix}_{key}_ICRF.oem",
            "fixed_oem": f"{prefix}_{key}_Fixed.oem",
        }
        for key, color in VISUALIZATION
    ]


class RunStatus(StrEnum):
    queued = "queued"
    running = "running"
    succeeded = "succeeded"
    failed = "failed"


class RunRecord(BaseModel):
    id: str
    label: str
    status: RunStatus
    created_at: str
    started_at: str | None = None
    finished_at: str | None = None
    params: OrbitParams
    error: str | None = None


@dataclass
class RunnerResult:
    ok: bool
    output: str


Runner = Callable[[Path, Path], Awaitable[RunnerResult]]


async def gmat_runner(script: Path, out_dir: Path) -> RunnerResult:
    """Run GMAT Console through tools/gmat-run.sh (GMAT_RUNNER=docker|native)."""
    proc = await asyncio.create_subprocess_exec(
        str(RUN_SCRIPT),
        "--script",
        str(script),
        "--out",
        str(out_dir),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
        env=os.environ.copy(),
    )
    stdout, _ = await proc.communicate()
    return RunnerResult(ok=proc.returncode == 0, output=stdout.decode("utf-8", "replace"))


class RunNotFound(LookupError):
    pass


class RunBusy(RuntimeError):
    pass


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


class RunManager:
    def __init__(self, root: Path = RUNS_DIR, runner: Runner = gmat_runner):
        self.root = root
        self.runner = runner
        self._queue: asyncio.Queue[str] = asyncio.Queue()
        self._worker: asyncio.Task | None = None

    # ------------------------------------------------------------ storage
    def _dir(self, run_id: str) -> Path:
        if not RUN_ID_PATTERN.match(run_id):
            raise RunNotFound(run_id)
        return self.root / run_id

    def _save(self, record: RunRecord) -> None:
        path = self._dir(record.id) / "run.json"
        tmp = path.with_suffix(".json.tmp")
        tmp.write_text(record.model_dump_json(indent=2), encoding="utf-8")
        tmp.replace(path)

    def get(self, run_id: str) -> RunRecord:
        path = self._dir(run_id) / "run.json"
        if not path.is_file():
            raise RunNotFound(run_id)
        return RunRecord.model_validate_json(path.read_text(encoding="utf-8"))

    def list(self) -> list[RunRecord]:
        if not self.root.is_dir():
            return []
        records = []
        for path in self.root.glob("*/run.json"):
            try:
                records.append(self.get(path.parent.name))
            except (RunNotFound, ValueError):
                log.warning("skipping unreadable run record %s", path)
        return sorted(records, key=lambda r: (r.created_at, r.id), reverse=True)

    def script_path(self, run_id: str) -> Path:
        return self._dir(run_id) / "run.script"

    def log_path(self, run_id: str) -> Path:
        return self._dir(run_id) / "output" / "console.log"

    def czml_path(self, run_id: str) -> Path:
        return self._dir(run_id) / "run.czml"

    # ------------------------------------------------------------ lifecycle
    def recover(self) -> None:
        """Mark runs interrupted by a backend restart as failed."""
        for record in self.list():
            if record.status in (RunStatus.queued, RunStatus.running):
                record.status = RunStatus.failed
                record.finished_at = _now()
                record.error = (
                    "バックエンドが再起動したため、実行を中断しました。もう一度実行してください。"
                )
                self._save(record)

    def start(self) -> None:
        if self._worker is None:
            self._worker = asyncio.create_task(self._work())

    async def stop(self) -> None:
        if self._worker is not None:
            self._worker.cancel()
            try:
                await self._worker
            except asyncio.CancelledError:
                pass
            self._worker = None

    async def wait_idle(self) -> None:
        """For tests: wait until every submitted run has finished."""
        await self._queue.join()

    # ------------------------------------------------------------ operations
    def submit(self, params: OrbitParams, label: str) -> RunRecord:
        run_id = secrets.token_hex(6)
        run_dir = self._dir(run_id)
        run_dir.mkdir(parents=True)
        script = render_script(
            params, prefix=OUTPUT_PREFIX, title=f"Run {run_id}", sat_id=f"YGOL-RUN-{run_id}"
        )
        (run_dir / "run.script").write_text(script, encoding="ascii")
        record = RunRecord(
            id=run_id, label=label, status=RunStatus.queued, created_at=_now(), params=params
        )
        self._save(record)
        self._queue.put_nowait(run_id)
        return record

    def delete(self, run_id: str) -> None:
        record = self.get(run_id)
        if record.status in (RunStatus.queued, RunStatus.running):
            raise RunBusy(run_id)
        shutil.rmtree(self._dir(run_id))

    async def _work(self) -> None:
        while True:
            run_id = await self._queue.get()
            try:
                await self._execute(run_id)
            except Exception:
                log.exception("run %s crashed", run_id)
            finally:
                self._queue.task_done()

    async def _execute(self, run_id: str) -> None:
        try:
            record = self.get(run_id)
        except RunNotFound:
            return  # deleted while queued
        record.status = RunStatus.running
        record.started_at = _now()
        self._save(record)

        out_dir = self._dir(run_id) / "output"
        try:
            result = await self.runner(self.script_path(run_id), out_dir)
            if not result.ok:
                raise RuntimeError(
                    "GMAT の実行に失敗しました。実行ログを確認し、条件を見直してください。"
                )
            expected = output_files(OUTPUT_PREFIX)
            missing = [
                f for f in expected["oem"] + expected["reports"] if not (out_dir / f).is_file()
            ]
            if missing:
                raise RuntimeError(
                    f"GMAT の出力 {', '.join(missing)} がありません。実行ログを確認してください。"
                )
            czml = await asyncio.to_thread(
                outputs_czml, f"Run {run_id}", template_visualization(OUTPUT_PREFIX), out_dir
            )
            self.czml_path(run_id).write_text(json.dumps(czml, separators=(",", ":")))
            record.status = RunStatus.succeeded
        except Exception as e:
            log.warning("run %s failed: %s", run_id, e)
            record.status = RunStatus.failed
            record.error = (
                str(e)
                if isinstance(e, RuntimeError)
                else "出力を CZML に変換できませんでした。実行ログを確認してください。"
            )
        record.finished_at = _now()
        self._save(record)
