"""Unit tests for the GMAT ReportFile reader (GMAT 不要)."""

from datetime import UTC, datetime

import pytest

from app.gmat.report import gmat_modjulian_to_datetime, read_report


def test_gmat_modjulian_reference_epoch():
    # GMAT ModJulian の基準 (0.0) は 1941-01-05 12:00
    assert gmat_modjulian_to_datetime(0.0) == datetime(1941, 1, 5, 12, tzinfo=UTC)
    # J2000.0 (2000-01-01 12:00) は GMAT ModJulian 21545.0
    assert gmat_modjulian_to_datetime(21545.0) == datetime(2000, 1, 1, 12, tzinfo=UTC)


def test_read_report(tmp_path):
    path = tmp_path / "r.txt"
    path.write_text("Sat.ElapsedSecs,Sat.Earth.Altitude\n0,500.0\n60,500.5\n")
    report = read_report(path)
    assert report.object_name == "Sat"
    assert len(report) == 2
    assert list(report["Earth.Altitude"]) == [500.0, 500.5]


def test_read_report_rejects_multiple_objects(tmp_path):
    path = tmp_path / "r.txt"
    path.write_text("A.ElapsedSecs,B.ElapsedSecs\n0,0\n")
    with pytest.raises(ValueError, match="single object"):
        read_report(path)


def test_read_report_rejects_empty(tmp_path):
    path = tmp_path / "r.txt"
    path.write_text("Sat.ElapsedSecs\n")
    with pytest.raises(ValueError, match="no data"):
        read_report(path)
