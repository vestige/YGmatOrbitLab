"""GMAT script generation from validated parameters (Phase 3, GMAT 不要)."""

import pytest

from app.gmat.runs import template_visualization
from app.gmat.script import (
    format_number,
    gmat_epoch,
    mission_script,
    output_files,
    params_from_mission,
    render_script,
    validate_params,
)
from app.missions import load_mission

VALID = {
    "epoch_utc": "2026-03-01 12:00:00",
    "altitude_km": 800,
    "eccentricity": 0.01,
    "inclination_deg": 98.6,
    "raan_deg": 30,
    "aop_deg": 90,
    "true_anomaly_deg": 10,
    "duration_h": 3,
}


def errors_of(data: dict) -> dict[str, str]:
    params, errors = validate_params(data)
    assert params is None
    return {e.field: e.message for e in errors}


def test_01_leo_script_is_rendered_from_the_template(repo_root):
    # gmat/scripts/01-leo.script は GMAT で検証済み。テンプレートとの一致で生成器を保証する
    mission = load_mission("01-leo")
    assert mission_script(mission) == (repo_root / mission["gmat_script"]).read_text()


def test_template_outputs_match_mission_definition():
    mission = load_mission("01-leo")
    files = output_files("01-leo")
    assert sorted(files["oem"]) == sorted(mission["outputs"]["oem"])
    assert sorted(files["reports"]) == sorted(mission["outputs"]["reports"])
    assert template_visualization("01-leo") == mission["visualization"]["satellites"]


def test_render_substitutes_validated_numbers_only():
    params, errors = validate_params(VALID)
    assert errors == [] and params is not None
    text = render_script(params, prefix="run", title="Run abc", sat_id="YGOL-RUN-abc")
    text.encode("ascii")
    assert "$" not in text
    for line in (
        "GMAT LeoSat.Epoch = '01 Mar 2026 12:00:00.000';",
        "GMAT LeoSat.SMA = 7178.1363;",
        "GMAT LeoSatTwoBody.INC = 98.6;",
        "GMAT LeoSat.RAAN = 30;",
        "GMAT DurationSecs = 10800;",
        "GMAT LeoSatICRF.Filename = 'run_LeoSat_ICRF.oem';",
    ):
        assert line in text


@pytest.mark.parametrize("bad", ["Run; Propagate", "run\nBeginMissionSequence", "ラン"])
def test_render_rejects_non_plain_identifiers(bad):
    params, _ = validate_params(VALID)
    with pytest.raises(ValueError):
        render_script(params, prefix=bad, title="Run", sat_id="X")


def test_mission_defaults_are_valid():
    params = params_from_mission(load_mission("01-leo"))
    assert validate_params(params.model_dump()) == (params, [])
    assert params.duration_s == 86400


@pytest.mark.parametrize(
    ("field", "value", "message"),
    [
        ("altitude_km", 150, "200 以上にしてください"),
        ("altitude_km", "abc", "数値を入力してください"),
        ("eccentricity", 0.95, "0.9 以下にしてください"),
        ("inclination_deg", 180.5, "180 以下にしてください"),
        ("raan_deg", 360, "360 未満にしてください"),
        ("duration_h", 0.5, "1 以上にしてください"),
        ("duration_h", 200, "168 以下にしてください"),
        ("epoch_utc", "2026-01-01T00:00:00", "2026-01-01 00:00:00 の形で入力してください"),
        ("epoch_utc", "2026-02-30 00:00:00", "存在しない日時です"),
        ("epoch_utc", "1999-12-31 23:59:59", "2000-01-01 00:00:00 から 2050-12-31 23:59:59 まで"),
    ],
)
def test_single_field_errors_are_japanese(field, value, message):
    assert message in errors_of({**VALID, field: value})[field]


def test_missing_and_unknown_fields():
    data = {k: v for k, v in VALID.items() if k != "aop_deg"} | {"drag": True}
    errors = errors_of(data)
    assert errors["aop_deg"] == "入力してください"
    assert errors["drag"] == "この項目は使えません"


def test_perigee_below_200_km_is_rejected_with_next_action():
    message = errors_of({**VALID, "altitude_km": 500, "eccentricity": 0.1})["eccentricity"]
    assert "近地点の高度が" in message and "離心率を下げてください" in message


def test_duration_must_be_whole_minutes():
    assert "1 分単位" in errors_of({**VALID, "duration_h": 1.001})["duration_h"]
    assert validate_params({**VALID, "duration_h": 1.5})[1] == []


def test_number_and_epoch_formatting():
    assert format_number(6878.1363) == "6878.1363"
    assert format_number(0.0) == "0"
    assert format_number(1e-7) == "0.0000001"
    with pytest.raises(ValueError):
        format_number(float("nan"))
    params, _ = validate_params({**VALID, "epoch_utc": "2026-07-04 03:05:09"})
    assert gmat_epoch(params.epoch) == "04 Jul 2026 03:05:09.000"
