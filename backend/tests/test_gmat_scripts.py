"""Static checks of GMAT scripts (GMAT 不要)."""

import re
from pathlib import Path

import pytest

from app.astro.constants import EARTH_EQUATORIAL_RADIUS_KM
from app.missions import list_mission_ids, load_mission

SCRIPTS = sorted((Path(__file__).resolve().parents[2] / "gmat" / "scripts").glob("*.script"))


def _assignments(script_text: str) -> dict[str, str]:
    """Collect `GMAT <name> = <value>;` lines."""
    pattern = re.compile(r"^GMAT\s+([\w.]+)\s*=\s*(.+?);\s*$", re.MULTILINE)
    return {m.group(1): m.group(2).strip() for m in pattern.finditer(script_text)}


@pytest.mark.parametrize("script", SCRIPTS, ids=lambda p: p.name)
def test_script_is_ascii_only(script: Path):
    # GMAT R2026a は非 ASCII 文字を含むスクリプトを読み込まない（Interpreter Exception）
    script.read_bytes().decode("ascii")


def test_every_mission_has_a_script(repo_root: Path):
    for mission_id in list_mission_ids():
        mission = load_mission(mission_id)
        assert (repo_root / mission["gmat_script"]).is_file()


def test_01_leo_script_matches_mission_definition(repo_root: Path):
    mission = load_mission("01-leo")
    text = (repo_root / mission["gmat_script"]).read_text()
    values = _assignments(text)
    orbit = mission["initial_orbit"]

    for sat in ("LeoSat", "LeoSatTwoBody"):
        expected_sma = EARTH_EQUATORIAL_RADIUS_KM + orbit["altitude_km"]
        assert float(values[f"{sat}.SMA"]) == pytest.approx(expected_sma, abs=1e-9)
        assert float(values[f"{sat}.ECC"]) == orbit["eccentricity"]
        assert float(values[f"{sat}.INC"]) == orbit["inclination_deg"]
        assert float(values[f"{sat}.RAAN"]) == orbit["raan_deg"]
        assert float(values[f"{sat}.AOP"]) == orbit["aop_deg"]
        assert float(values[f"{sat}.TA"]) == orbit["true_anomaly_deg"]
        assert float(values[f"{sat}.DryMass"]) == mission["spacecraft"]["mass_kg"]
        assert values[f"{sat}.CoordinateSystem"] == orbit["coordinate_system"]
        assert values[f"{sat}.Epoch"] == "'01 Jan 2026 00:00:00.000'"

    assert float(values["DurationSecs"]) == mission["simulation"]["duration_s"]
    assert float(values["LeoSatOEM.StepSize"]) == mission["simulation"]["ephemeris_step_s"]
    for output in mission["outputs"]["oem"] + mission["outputs"]["reports"]:
        assert f"'{output}'" in text
