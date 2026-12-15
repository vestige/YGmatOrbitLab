"""Unit tests for the closed-form reference formulas (GMAT 不要)."""

import math

import numpy as np
import pytest

from app.astro import twobody as tb
from app.astro.constants import EARTH_EQUATORIAL_RADIUS_KM, EARTH_J2


def test_j2_matches_jgm2_coefficient():
    # JGM-2 の J2 は約 1.08263e-3
    assert EARTH_J2 == pytest.approx(1.0826270e-3, rel=1e-6)


def test_leo_period_is_about_94_6_minutes():
    period = tb.orbital_period_s(EARTH_EQUATORIAL_RADIUS_KM + 500.0)
    assert period / 60.0 == pytest.approx(94.62, abs=0.01)


def test_geostationary_radius_gives_sidereal_day():
    # 静止軌道半径 42164.17 km の周期は恒星日 86164.09 s
    assert tb.orbital_period_s(42164.17) == pytest.approx(86164.09, abs=0.5)


def test_circular_speed():
    assert tb.circular_speed_km_s(6878.1363) == pytest.approx(7.6126, abs=1e-4)


def test_keplerian_to_cartesian_circular_at_node():
    r, v = tb.keplerian_to_cartesian(7000.0, 0.0, 51.6, 0.0, 0.0, 0.0)
    np.testing.assert_allclose(r, [7000.0, 0.0, 0.0], atol=1e-9)
    speed = tb.circular_speed_km_s(7000.0)
    inc = math.radians(51.6)
    np.testing.assert_allclose(v, [0.0, speed * math.cos(inc), speed * math.sin(inc)], atol=1e-12)


def test_keplerian_to_cartesian_preserves_energy_for_elliptic_orbit():
    sma = 26560.0
    r, v = tb.keplerian_to_cartesian(sma, 0.3, 40.0, 120.0, 270.0, 33.0)
    energy = np.dot(v, v) / 2.0 - 398600.4415 / np.linalg.norm(r)
    assert energy == pytest.approx(-398600.4415 / (2.0 * sma), rel=1e-12)


def test_propagate_circular_full_period_returns_to_start():
    sma = 6878.1363
    period = tb.orbital_period_s(sma)
    r0, _ = tb.propagate_circular(sma, 51.6, 10.0, 0.0, 0.0)
    r1, _ = tb.propagate_circular(sma, 51.6, 10.0, 0.0, period)
    np.testing.assert_allclose(r1, r0, atol=1e-8)


def test_j2_raan_rate_sign_and_magnitude():
    # 順行軌道 (i < 90 deg) では RAAN は西向きに回る（負）。ISS 型軌道で約 -5 deg/day
    rate = tb.j2_raan_rate_deg_day(6878.1363, 0.0, 51.6)
    assert -5.0 < rate < -4.5
    # 極軌道では J2 による RAAN 変化はない
    assert tb.j2_raan_rate_deg_day(6878.1363, 0.0, 90.0) == pytest.approx(0.0, abs=1e-12)
