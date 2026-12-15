"""Bright-star extraction from BSC5 and the committed frontend star list."""

import json

import pytest

from app.missions import REPO_ROOT
from app.stars import parse_line

# Two records of BSC5 (CDS V/50 catalog), truncated after B-V.
POLARIS = (
    " 424  1Alp UMiBD+88    8   8890   308 907    1477  Alp UMi  "
    "012233.7+884626023148.7+891551123.28 26.46 2.02  +0.60"
)
SIRIUS = (
    "2491  9Alp CMaBD-16 1591  48915151881 257I   5423           "
    "064044.6-163444064508.9-164258227.22-08.88-1.46   0.00"
)
NOVA_WITHOUT_POSITION = "  92 NOVA 1572" + " " * 37 + "B Cas"

STARS_JSON = REPO_ROOT / "frontend" / "src" / "data" / "bright-stars.json"


def test_parse_sirius_negative_declination():
    star = parse_line(SIRIUS)
    assert star is not None
    assert star.hr == 2491
    assert star.vmag == -1.46
    # 06h45m08.9s, -16d42m58s
    assert star.ra_deg == pytest.approx(15 * (6 + 45 / 60 + 8.9 / 3600), abs=1e-5)
    assert star.dec_deg == pytest.approx(-(16 + 42 / 60 + 58 / 3600), abs=1e-5)


def test_parse_polaris_near_pole():
    star = parse_line(POLARIS)
    assert star is not None
    assert star.vmag == 2.02
    assert star.dec_deg == pytest.approx(89 + 15 / 60 + 51 / 3600, abs=1e-5)


def test_records_without_position_are_skipped():
    assert parse_line(NOVA_WITHOUT_POSITION) is None


def test_committed_star_list():
    doc = json.loads(STARS_JSON.read_text(encoding="utf-8"))
    assert "Hoffleit" in doc["source"]
    assert doc["maxVmag"] == 3.0
    stars = doc["stars"]
    assert len(stars) == 173
    assert all(s["hr"] != 5958 for s in stars)  # T CrB (recurrent nova) is excluded
    assert all(s["vmag"] <= 3.0 for s in stars)
    assert all(0 <= s["raDeg"] < 360 and -90 <= s["decDeg"] <= 90 for s in stars)
    assert stars[0]["hr"] == 2491  # Sirius is the brightest
    assert [s["vmag"] for s in stars] == sorted(s["vmag"] for s in stars)
