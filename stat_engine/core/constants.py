"""Authoritative statistical & SPC control-chart constants.

Re-exports published Minitab & ASTM E2587 tables and exact large-n estimators from
`stat_engine.minitab_constants` alongside cached distribution quantiles.
"""

from __future__ import annotations

import functools

from scipy import stats

from stat_engine.minitab_constants import (
    C4_TABLE,
    C5_TABLE,
    D2_TABLE,
    D3_TABLE,
    D4_TABLE,
    SubgroupConstants,
    c4,
    c5,
    d2,
    d2_d3,
    d3,
    d4,
    subgroup_constants,
)


@functools.lru_cache(maxsize=512)
def cached_norm_ppf(p: float) -> float:
    return float(stats.norm.ppf(p))


@functools.lru_cache(maxsize=512)
def cached_t_ppf(p: float, df: float) -> float:
    return float(stats.t.ppf(p, df))


@functools.lru_cache(maxsize=512)
def cached_f_ppf(p: float, dfn: float, dfd: float) -> float:
    return float(stats.f.ppf(p, dfn, dfd))


@functools.lru_cache(maxsize=128)
def cached_benard_beta_bounds(
    n: int, confidence: float
) -> tuple[tuple[float, ...], tuple[float, ...], tuple[float, ...], tuple[float, ...]]:
    """Cache Benard median ranks and pointwise Beta order-statistic confidence bounds."""
    import numpy as np

    i = np.arange(1, n + 1, dtype=np.float64)
    p_ranks = (i - 0.3) / (n + 0.4)
    z_ranks = stats.norm.ppf(p_ranks)
    alpha = 1.0 - confidence
    p_low = stats.beta.ppf(alpha / 2.0, i, n - i + 1)
    p_high = stats.beta.ppf(1.0 - alpha / 2.0, i, n - i + 1)
    return (
        tuple(p_ranks.tolist()),
        tuple(z_ranks.tolist()),
        tuple(stats.norm.ppf(p_low).tolist()),
        tuple(stats.norm.ppf(p_high).tolist()),
    )
