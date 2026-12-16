"""Validated orbit parameters -> GMAT script (Phase 3).

The script is rendered from ``gmat/templates/orbit-compare.script.tmpl``. Only numbers
that passed validation are substituted, never free text, so a request cannot inject
GMAT commands. ``gmat/scripts/01-leo.script`` is itself rendered from the same template
(tests check that they are identical), so the template is the script that was verified
with GMAT in Phase 1.

Messages for invalid input are Japanese because they are shown on the screen as is.
"""

from __future__ import annotations

import math
import re
from datetime import UTC, datetime
from string import Template
from typing import Annotated, Any

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, ValidationError

from app.astro.constants import EARTH_EQUATORIAL_RADIUS_KM
from app.missions import REPO_ROOT

TEMPLATE_PATH = REPO_ROOT / "gmat" / "templates" / "orbit-compare.script.tmpl"

EPHEMERIS_STEP_S = 60
MIN_PERIGEE_ALTITUDE_KM = 200.0
EPOCH_MIN = datetime(2000, 1, 1, tzinfo=UTC)
EPOCH_MAX = datetime(2050, 12, 31, 23, 59, 59, tzinfo=UTC)

_MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
_EPOCH_PATTERN = re.compile(r"^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$")


def _parse_epoch(text: str) -> str:
    m = _EPOCH_PATTERN.match(text.strip())
    if not m:
        raise ValueError("2026-01-01 00:00:00 の形で入力してください")
    try:
        epoch = datetime(*map(int, m.groups()), tzinfo=UTC)
    except ValueError:
        raise ValueError("存在しない日時です") from None
    if not EPOCH_MIN <= epoch <= EPOCH_MAX:
        raise ValueError("2000-01-01 00:00:00 から 2050-12-31 23:59:59 までにしてください")
    return epoch.strftime("%Y-%m-%d %H:%M:%S")


EpochText = Annotated[str, AfterValidator(_parse_epoch)]


class OrbitParams(BaseModel):
    """Initial orbit and run length. Field names are the API's JSON keys."""

    model_config = ConfigDict(extra="forbid")

    epoch_utc: EpochText = Field(description="元期 UTC（YYYY-MM-DD HH:MM:SS）")
    altitude_km: float = Field(ge=200, le=100_000, description="軌道長半径 − 地球赤道半径 [km]")
    eccentricity: float = Field(ge=0, le=0.9)
    inclination_deg: float = Field(ge=0, le=180)
    raan_deg: float = Field(ge=0, lt=360)
    aop_deg: float = Field(ge=0, lt=360)
    true_anomaly_deg: float = Field(ge=0, lt=360)
    duration_h: float = Field(ge=1, le=168, description="伝播時間 [h]")

    @property
    def sma_km(self) -> float:
        return EARTH_EQUATORIAL_RADIUS_KM + self.altitude_km

    @property
    def duration_s(self) -> int:
        return round(self.duration_h * 3600)

    @property
    def epoch(self) -> datetime:
        return datetime.strptime(self.epoch_utc, "%Y-%m-%d %H:%M:%S").replace(tzinfo=UTC)


class FieldError(BaseModel):
    field: str
    message: str


def _pydantic_message(error: dict[str, Any]) -> str:
    ctx = error.get("ctx", {})
    bound = {k: format_number(float(v)) for k, v in ctx.items() if k in ("ge", "le", "gt", "lt")}
    match error["type"]:
        case "missing":
            return "入力してください"
        case "float_parsing" | "float_type" | "finite_number":
            return "数値を入力してください"
        case "greater_than_equal":
            return f"{bound['ge']} 以上にしてください"
        case "less_than_equal":
            return f"{bound['le']} 以下にしてください"
        case "greater_than":
            return f"{bound['gt']} より大きくしてください"
        case "less_than":
            return f"{bound['lt']} 未満にしてください"
        case "string_type":
            return "文字で入力してください"
        case "extra_forbidden":
            return "この項目は使えません"
        case "value_error":
            return str(ctx.get("error", error["msg"]))
        case _:
            return "値が正しくありません"


def _cross_field_errors(params: OrbitParams) -> list[FieldError]:
    errors: list[FieldError] = []
    perigee = params.sma_km * (1 - params.eccentricity) - EARTH_EQUATORIAL_RADIUS_KM
    if perigee < MIN_PERIGEE_ALTITUDE_KM:
        errors.append(
            FieldError(
                field="eccentricity",
                message=(
                    f"近地点の高度が {perigee:.0f} km になり、{MIN_PERIGEE_ALTITUDE_KM:.0f} km を"
                    "下回ります。高度を上げるか、離心率を下げてください"
                ),
            )
        )
    seconds = params.duration_h * 3600
    if not math.isclose(seconds, round(seconds / EPHEMERIS_STEP_S) * EPHEMERIS_STEP_S):
        errors.append(
            FieldError(field="duration_h", message="1 分単位になるように入力してください")
        )
    return errors


def validate_params(data: Any) -> tuple[OrbitParams | None, list[FieldError]]:
    """Validate request data. Returns the parameters, or the errors per field (Japanese)."""
    try:
        params = OrbitParams.model_validate(data)
    except ValidationError as e:
        return None, [
            FieldError(
                field=".".join(str(x) for x in err["loc"]) or "params",
                message=_pydantic_message(err),
            )
            for err in e.errors()
        ]
    errors = _cross_field_errors(params)
    return (None, errors) if errors else (params, [])


def format_number(value: float) -> str:
    """Plain decimal notation for GMAT (no exponent, no trailing zeros)."""
    if not math.isfinite(value):
        raise ValueError(f"not a finite number: {value}")
    if value == int(value):
        return str(int(value))
    return f"{value:.10f}".rstrip("0").rstrip(".")


def gmat_epoch(epoch: datetime) -> str:
    return f"{epoch.day:02d} {_MONTHS[epoch.month - 1]} {epoch:%Y %H:%M:%S}.000"


def render_script(
    params: OrbitParams,
    *,
    prefix: str,
    title: str,
    sat_id: str,
    usage_cli: str = "tools/gmat-run.sh --script <this file> --out <empty dir>",
) -> str:
    """Render the GMAT script. ``prefix`` is the output file name prefix."""
    for name, value in (("prefix", prefix), ("sat_id", sat_id), ("title", title)):
        if not re.fullmatch(r"[A-Za-z0-9 :._-]+", value):
            raise ValueError(f"{name} must be plain ASCII: {value!r}")
    if not re.fullmatch(r"[A-Za-z0-9 :._=/<>-]+", usage_cli):
        raise ValueError(f"usage_cli must be plain ASCII: {usage_cli!r}")
    values: dict[str, Any] = {
        "title": title,
        "usage_cli": usage_cli,
        "prefix": prefix,
        "sat_id": sat_id,
        "epoch_iso": params.epoch.strftime("%Y-%m-%dT%H:%M:%S"),
        "epoch_gmat": gmat_epoch(params.epoch),
        "sma": format_number(params.sma_km),
        "altitude": format_number(params.altitude_km),
        "ecc": format_number(params.eccentricity),
        "inc": format_number(params.inclination_deg),
        "raan": format_number(params.raan_deg),
        "aop": format_number(params.aop_deg),
        "ta": format_number(params.true_anomaly_deg),
        "duration": str(params.duration_s),
        "step": str(EPHEMERIS_STEP_S),
    }
    text = Template(TEMPLATE_PATH.read_text(encoding="ascii")).substitute(values)
    text.encode("ascii")  # GMAT R2026a rejects non-ASCII scripts
    return text


def output_files(prefix: str) -> dict[str, list[str]]:
    """Files the template makes GMAT write."""
    sats = ("LeoSat", "LeoSatTwoBody")
    return {
        "oem": [f"{prefix}_{s}{suffix}.oem" for suffix in ("", "_ICRF", "_Fixed") for s in sats],
        "reports": [f"{prefix}_{s}_report.txt" for s in sats],
    }


def params_from_mission(mission: dict[str, Any]) -> OrbitParams:
    orbit = mission["initial_orbit"]
    epoch = datetime.fromisoformat(orbit["epoch_utc"])
    return OrbitParams(
        epoch_utc=epoch.strftime("%Y-%m-%d %H:%M:%S"),
        altitude_km=orbit["altitude_km"],
        eccentricity=orbit["eccentricity"],
        inclination_deg=orbit["inclination_deg"],
        raan_deg=orbit["raan_deg"],
        aop_deg=orbit["aop_deg"],
        true_anomaly_deg=orbit["true_anomaly_deg"],
        duration_h=mission["simulation"]["duration_s"] / 3600,
    )


def mission_script(mission: dict[str, Any]) -> str:
    return render_script(
        params_from_mission(mission),
        prefix=mission["id"],
        title=f"Mission {mission['id']}",
        sat_id=mission["spacecraft"]["id"],
        usage_cli=f"make simulate MISSION={mission['id']}",
    )
