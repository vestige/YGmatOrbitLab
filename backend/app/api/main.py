"""FastAPI application (Phase 3).

    make backend      # uv run uvicorn app.api.main:app --host 127.0.0.1 --port 8000

The frontend reaches it through the Vite proxy (/api). It listens on localhost only:
it starts GMAT on this machine and has no authentication.
"""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import Annotated, Any

from fastapi import Body, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, Response
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.gmat.runs import RunBusy, RunManager, RunNotFound, RunRecord, RunStatus
from app.gmat.script import FieldError, params_from_mission, validate_params
from app.missions import list_mission_ids, load_mission

LABEL_MAX_LENGTH = 40


class MissionSummary(BaseModel):
    id: str
    title: str
    defaults: dict[str, Any]


class ValidationErrors(BaseModel):
    errors: list[FieldError]


class _ValidationFailed(Exception):
    def __init__(self, errors: list[FieldError]):
        super().__init__("validation failed")
        self.errors = errors


def _not_found(run_id: str) -> HTTPException:
    return HTTPException(404, f"解析 {run_id} は見つかりません。一覧を再読み込みしてください。")


def create_app(manager: RunManager | None = None) -> FastAPI:
    runs = manager or RunManager()

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        runs.recover()
        runs.start()
        yield
        await runs.stop()

    app = FastAPI(title="YGmatOrbitLab API", lifespan=lifespan)
    app.state.runs = runs

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        # エラーは常に {"message": 日本語の文} で返す。ルーティングの 404 なども含む
        message = exc.detail if isinstance(exc, HTTPException) else None
        if not message or message.isascii():
            message = (
                f"要求を処理できませんでした（HTTP {exc.status_code}）。URL を確認してください。"
            )
            if exc.status_code == 404:
                message = "見つかりません。URL を確認してください。"
        return JSONResponse({"message": message}, status_code=exc.status_code)

    @app.exception_handler(_ValidationFailed)
    async def _invalid(_: Request, exc: _ValidationFailed) -> JSONResponse:
        return JSONResponse(ValidationErrors(errors=exc.errors).model_dump(), status_code=422)

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "gmat_runner": os.environ.get("GMAT_RUNNER", "docker")}

    @app.get("/api/missions")
    def missions() -> list[MissionSummary]:
        result = []
        for mission_id in list_mission_ids():
            mission = load_mission(mission_id)
            defaults = params_from_mission(mission).model_dump()
            result.append(MissionSummary(id=mission_id, title=mission["title"], defaults=defaults))
        return result

    @app.get("/api/runs")
    def list_runs() -> list[RunRecord]:
        return runs.list()

    @app.post(
        "/api/runs",
        status_code=201,
        responses={422: {"model": ValidationErrors}},
    )
    async def create_run(body: Annotated[dict[str, Any], Body()]) -> RunRecord:
        # async: RunManager の asyncio.Queue をイベントループのスレッドから使うため
        params, errors = validate_params(body.get("params"))
        label = body.get("label", "")
        if not isinstance(label, str):
            errors.append(FieldError(field="label", message="文字で入力してください"))
        elif len(label.strip()) > LABEL_MAX_LENGTH:
            errors.append(
                FieldError(field="label", message=f"{LABEL_MAX_LENGTH} 文字以内にしてください")
            )
        if errors or params is None:
            raise _ValidationFailed(errors)
        return runs.submit(params, label.strip())

    @app.get("/api/runs/{run_id}")
    def get_run(run_id: str) -> RunRecord:
        try:
            return runs.get(run_id)
        except RunNotFound:
            raise _not_found(run_id) from None

    @app.get("/api/runs/{run_id}/czml")
    def run_czml(run_id: str) -> FileResponse:
        record = get_run(run_id)
        if record.status != RunStatus.succeeded:
            raise HTTPException(409, "この解析はまだ完了していないため、表示できません。")
        return FileResponse(runs.czml_path(run_id), media_type="application/json")

    @app.get("/api/runs/{run_id}/script", response_class=PlainTextResponse)
    def run_script(run_id: str) -> str:
        get_run(run_id)
        return runs.script_path(run_id).read_text(encoding="ascii")

    @app.get("/api/runs/{run_id}/log", response_class=PlainTextResponse)
    def run_log(run_id: str) -> str:
        get_run(run_id)
        path = runs.log_path(run_id)
        return path.read_text(encoding="utf-8", errors="replace") if path.is_file() else ""

    @app.delete("/api/runs/{run_id}", status_code=204)
    def delete_run(run_id: str) -> Response:
        try:
            runs.delete(run_id)
        except RunNotFound:
            raise _not_found(run_id) from None
        except RunBusy:
            raise HTTPException(
                409, "実行中または待機中の解析は削除できません。終わってから削除してください。"
            ) from None
        return Response(status_code=204)

    return app


app = create_app()
