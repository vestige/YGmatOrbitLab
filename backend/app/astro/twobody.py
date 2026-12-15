"""Closed-form orbital mechanics used as the "theory" side of GMAT checks.

ここでの式は二体問題（中心天体を点質量とみなす）と J2 の永年摂動の
教科書的な近似式であり、軌道伝播そのものは GMAT に任せる。
"""

import math

import numpy as np

from app.astro.constants import EARTH_EQUATORIAL_RADIUS_KM, EARTH_J2, EARTH_MU_KM3_S2


def orbital_period_s(sma_km: float, mu: float = EARTH_MU_KM3_S2) -> float:
    """Keplerian orbital period T = 2*pi*sqrt(a^3/mu) [s]."""
    return 2.0 * math.pi * math.sqrt(sma_km**3 / mu)


def mean_motion_rad_s(sma_km: float, mu: float = EARTH_MU_KM3_S2) -> float:
    """Mean motion n = sqrt(mu/a^3) [rad/s]."""
    return math.sqrt(mu / sma_km**3)


def circular_speed_km_s(radius_km: float, mu: float = EARTH_MU_KM3_S2) -> float:
    """Circular orbit speed v = sqrt(mu/r) [km/s]."""
    return math.sqrt(mu / radius_km)


def j2_raan_rate_deg_day(
    sma_km: float,
    ecc: float,
    inc_deg: float,
    j2: float = EARTH_J2,
    radius_km: float = EARTH_EQUATORIAL_RADIUS_KM,
    mu: float = EARTH_MU_KM3_S2,
) -> float:
    """Secular RAAN drift due to J2 [deg/day].

    dOmega/dt = -3/2 * n * J2 * (Re/p)^2 * cos(i),  p = a(1-e^2)
    """
    n = mean_motion_rad_s(sma_km, mu)
    p = sma_km * (1.0 - ecc**2)
    rate = -1.5 * n * j2 * (radius_km / p) ** 2 * math.cos(math.radians(inc_deg))
    return math.degrees(rate) * 86400.0


def keplerian_to_cartesian(
    sma_km: float,
    ecc: float,
    inc_deg: float,
    raan_deg: float,
    aop_deg: float,
    ta_deg: float,
    mu: float = EARTH_MU_KM3_S2,
) -> tuple[np.ndarray, np.ndarray]:
    """Convert classical elements to inertial position [km] / velocity [km/s].

    出力座標系は入力要素を定義した慣性系（本プロジェクトでは EarthMJ2000Eq）と同じ。
    """
    inc, raan, aop, ta = (math.radians(x) for x in (inc_deg, raan_deg, aop_deg, ta_deg))
    p = sma_km * (1.0 - ecc**2)
    r = p / (1.0 + ecc * math.cos(ta))
    r_pf = np.array([r * math.cos(ta), r * math.sin(ta), 0.0])
    v_pf = math.sqrt(mu / p) * np.array([-math.sin(ta), ecc + math.cos(ta), 0.0])

    cO, sO = math.cos(raan), math.sin(raan)
    ci, si = math.cos(inc), math.sin(inc)
    cw, sw = math.cos(aop), math.sin(aop)
    rot = np.array(
        [
            [cO * cw - sO * sw * ci, -cO * sw - sO * cw * ci, sO * si],
            [sO * cw + cO * sw * ci, -sO * sw + cO * cw * ci, -cO * si],
            [sw * si, cw * si, ci],
        ]
    )
    return rot @ r_pf, rot @ v_pf


def propagate_circular(
    sma_km: float,
    inc_deg: float,
    raan_deg: float,
    arg_lat0_deg: float,
    t_s: float,
    mu: float = EARTH_MU_KM3_S2,
) -> tuple[np.ndarray, np.ndarray]:
    """Analytic two-body propagation of a circular orbit (argument of latitude advances by n*t)."""
    u = arg_lat0_deg + math.degrees(mean_motion_rad_s(sma_km, mu) * t_s)
    return keplerian_to_cartesian(sma_km, 0.0, inc_deg, raan_deg, 0.0, u, mu)
