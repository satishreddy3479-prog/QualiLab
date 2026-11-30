"""Authoritative Minitab & ASTM E2587 statistical control-chart and unbiasing constants.

Published 4-significant-digit tables for subgroup sizes n = 2..25:
- d2(n): Expected range E[R / sigma] of n i.i.d. N(0, 1) observations
- d3(n): Standard deviation StDev(R / sigma) of n i.i.d. N(0, 1) observations
- d4(n): Median of the range of n i.i.d. N(0, 1) observations (for Median Moving Range)
- c4(n): Unbiasing constant E[s / sigma] for sample standard deviation
- c5(n): Standard deviation factor StDev(s / sigma) = sqrt(1 - c4(n)^2)

For sample sizes n > 25, exact Gamma ratios and normal-range integrals are evaluated
from first principles so arbitrary degrees of freedom (e.g., pooled df + 1) stay exact.
"""

from __future__ import annotations

import functools
import math
from dataclasses import dataclass

from scipy import integrate, optimize, special, stats

# Published Minitab / ASTM E2587 table constants keyed by subgroup size n = 2..25
D2_TABLE: dict[int, float] = {
    2: 1.128,
    3: 1.693,
    4: 2.059,
    5: 2.326,
    6: 2.534,
    7: 2.704,
    8: 2.847,
    9: 2.970,
    10: 3.078,
    11: 3.173,
    12: 3.258,
    13: 3.336,
    14: 3.407,
    15: 3.472,
    16: 3.532,
    17: 3.588,
    18: 3.640,
    19: 3.689,
    20: 3.735,
    21: 3.778,
    22: 3.819,
    23: 3.858,
    24: 3.895,
    25: 3.931,
}

D3_TABLE: dict[int, float] = {
    2: 0.8525,
    3: 0.8884,
    4: 0.8798,
    5: 0.8641,
    6: 0.8480,
    7: 0.8332,
    8: 0.8198,
    9: 0.8078,
    10: 0.7971,
    11: 0.7873,
    12: 0.7785,
    13: 0.7704,
    14: 0.7630,
    15: 0.7562,
    16: 0.7499,
    17: 0.7441,
    18: 0.7386,
    19: 0.7335,
    20: 0.7287,
    21: 0.7242,
    22: 0.7199,
    23: 0.7159,
    24: 0.7121,
    25: 0.7084,
}

D4_TABLE: dict[int, float] = {
    2: 0.954,
    3: 1.588,
    4: 1.978,
    5: 2.257,
    6: 2.472,
    7: 2.645,
    8: 2.791,
    9: 2.915,
    10: 3.024,
    11: 3.121,
    12: 3.207,
    13: 3.285,
    14: 3.356,
    15: 3.422,
    16: 3.482,
    17: 3.538,
    18: 3.591,
    19: 3.640,
    20: 3.686,
    21: 3.729,
    22: 3.771,
    23: 3.810,
    24: 3.847,
    25: 3.883,
}

C4_TABLE: dict[int, float] = {
    2: 0.7979,
    3: 0.8862,
    4: 0.9213,
    5: 0.9400,
    6: 0.9515,
    7: 0.9594,
    8: 0.9650,
    9: 0.9693,
    10: 0.9727,
    11: 0.9754,
    12: 0.9776,
    13: 0.9794,
    14: 0.9810,
    15: 0.9823,
    16: 0.9835,
    17: 0.9845,
    18: 0.9854,
    19: 0.9862,
    20: 0.9869,
    21: 0.9876,
    22: 0.9882,
    23: 0.9887,
    24: 0.9892,
    25: 0.9896,
}

C5_TABLE: dict[int, float] = {
    2: 0.6028,
    3: 0.4633,
    4: 0.3888,
    5: 0.3412,
    6: 0.3075,
    7: 0.2822,
    8: 0.2621,
    9: 0.2458,
    10: 0.2322,
    11: 0.2207,
    12: 0.2107,
    13: 0.2019,
    14: 0.1942,
    15: 0.1872,
    16: 0.1810,
    17: 0.1753,
    18: 0.1702,
    19: 0.1655,
    20: 0.1611,
    21: 0.1571,
    22: 0.1534,
    23: 0.1499,
    24: 0.1466,
    25: 0.1436,
}


@functools.lru_cache(maxsize=256)
def c4(n: int) -> float:
    """Unbiasing constant c4(n) for sample standard deviation of Normal data."""
    if n < 2:
        raise ValueError(f"Subgroup size n must be >= 2 for c4(n); got {n}.")
    if n in C4_TABLE:
        return C4_TABLE[n]
    log_ratio = special.gammaln(n / 2.0) - special.gammaln((n - 1) / 2.0)
    return math.sqrt(2.0 / (n - 1.0)) * math.exp(log_ratio)


@functools.lru_cache(maxsize=256)
def c5(n: int) -> float:
    """Standard deviation constant c5(n) = sqrt(1 - c4(n)^2) for sample standard deviation."""
    if n < 2:
        raise ValueError(f"Subgroup size n must be >= 2 for c5(n); got {n}.")
    if n in C5_TABLE:
        return C5_TABLE[n]
    c4_val = c4(n)
    return math.sqrt(max(0.0, 1.0 - c4_val * c4_val))


def _range_cdf(w: float, n: int) -> float:
    """Exact CDF P(R <= w) of the sample range of n i.i.d. N(0, 1) variables."""
    if w <= 0.0:
        return 0.0

    def integrand(x: float) -> float:
        p = stats.norm.cdf(x + w) - stats.norm.cdf(x)
        if p <= 0.0:
            return 0.0
        return stats.norm.pdf(x) * (p ** (n - 1))

    val, _ = integrate.quad(integrand, -10.0, 10.0, epsabs=1e-12, epsrel=1e-11, limit=200)
    return min(max(n * val, 0.0), 1.0)


@functools.lru_cache(maxsize=128)
def d2_d3(n: int) -> tuple[float, float]:
    """Mean d2(n) and standard deviation d3(n) of the normal sample range."""
    if n < 2:
        raise ValueError(f"Subgroup size n must be >= 2 for d2/d3; got {n}.")
    if n in D2_TABLE and n in D3_TABLE:
        return D2_TABLE[n], D3_TABLE[n]

    def tippett_integrand(x: float) -> float:
        phi = stats.norm.cdf(x)
        return 1.0 - (phi**n) - ((1.0 - phi) ** n)

    d2_val, _ = integrate.quad(
        tippett_integrand, -10.0, 10.0, epsabs=1e-11, epsrel=1e-10, limit=200
    )

    def second_moment_integrand(w: float) -> float:
        return 2.0 * w * (1.0 - _range_cdf(w, n))

    e_r2, _ = integrate.quad(
        second_moment_integrand, 0.0, 12.0, epsabs=1e-10, epsrel=1e-9, limit=150
    )
    variance = e_r2 - d2_val * d2_val
    if variance <= 0.0:
        raise RuntimeError(f"Numerical variance failure computing d3({n}): {variance}")
    return d2_val, math.sqrt(variance)


def d2(n: int) -> float:
    """Expected value of the range of n i.i.d. N(0, 1) observations."""
    if n in D2_TABLE:
        return D2_TABLE[n]
    return d2_d3(n)[0]


def d3(n: int) -> float:
    """Standard deviation of the range of n i.i.d. N(0, 1) observations."""
    if n in D3_TABLE:
        return D3_TABLE[n]
    return d2_d3(n)[1]


@functools.lru_cache(maxsize=128)
def d4(n: int) -> float:
    """Unbiasing constant d4(n) = Median(R / sigma) of n i.i.d. N(0, 1) observations."""
    if n < 2:
        raise ValueError(f"Subgroup size n must be >= 2 for d4(n); got {n}.")
    if n in D4_TABLE:
        return D4_TABLE[n]
    return float(optimize.brentq(lambda w: _range_cdf(w, n) - 0.5, 0.1, 10.0, xtol=1e-8))


@dataclass(frozen=True)
class SubgroupConstants:
    """Standard Shewhart control chart constants for subgroup size n."""

    n: int
    c4: float
    c5: float
    d2: float
    d3: float
    d4: float
    A2: float
    A3: float
    B3: float
    B4: float
    D3: float
    D4: float


@functools.lru_cache(maxsize=128)
def subgroup_constants(n: int) -> SubgroupConstants:
    """Compute all Shewhart subgroup constants using exact 3-sigma unbiasing formulas."""
    c4_val = c4(n)
    c5_val = c5(n)
    d2_val, d3_val = d2_d3(n)
    d4_val = d4(n)
    a2_val = 3.0 / (d2_val * math.sqrt(n))
    a3_val = 3.0 / (c4_val * math.sqrt(n))
    b_delta = 3.0 * c5_val / c4_val
    b3_val = max(0.0, 1.0 - b_delta)
    b4_val = 1.0 + b_delta
    d_delta = 3.0 * d3_val / d2_val
    d3_factor = max(0.0, 1.0 - d_delta)
    d4_factor = 1.0 + d_delta
    return SubgroupConstants(
        n=n,
        c4=c4_val,
        c5=c5_val,
        d2=d2_val,
        d3=d3_val,
        d4=d4_val,
        A2=a2_val,
        A3=a3_val,
        B3=b3_val,
        B4=b4_val,
        D3=d3_factor,
        D4=d4_factor,
    )
