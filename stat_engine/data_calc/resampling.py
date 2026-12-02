"""Nonparametric Bootstrapping & Permutation / Randomization Tests."""

from __future__ import annotations

from typing import Any, Literal, Sequence

import numpy as np

from stat_engine.core.validation import ValidationError, parse_numeric_series
from stat_engine.data_calc.rng_state import get_rng

BootStatKind = Literal["mean", "median", "stdev", "variance", "iqr", "sum"]
AltKind = Literal["two-sided", "greater", "less"]
_MAX_BATCH_ELEMENTS = 1_000_000  # ~8 MB cap per resample batch for Render 512 MB RAM safety


def _apply_boot_stat(mat: np.ndarray, stat: BootStatKind) -> np.ndarray:
    """Evaluate statistic along axis=1 across bootstrap resample matrix (B, n)."""
    if stat == "mean":
        return np.mean(mat, axis=1)
    if stat == "median":
        return np.median(mat, axis=1)
    if stat == "stdev":
        return np.std(mat, axis=1, ddof=1)
    if stat == "variance":
        return np.var(mat, axis=1, ddof=1)
    if stat == "iqr":
        return np.percentile(mat, 75, axis=1) - np.percentile(mat, 25, axis=1)
    if stat == "sum":
        return np.sum(mat, axis=1)
    raise ValidationError(f"Unsupported bootstrap statistic '{stat}'.")


def bootstrap_1sample(
    values: Sequence[Any],
    stat: BootStatKind = "mean",
    n_boot: int = 1000,
    confidence: float = 0.95,
    seed: int | None = None,
    variable_name: str = "Sample",
) -> dict[str, Any]:
    if n_boot < 50 or n_boot > 20_000:
        raise ValidationError("Number of bootstrap resamples must be between 50 and 20,000.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence level must be in [0.50, 1.0).")

    min_req = 2 if stat in ("stdev", "variance") else 1
    arr, n_miss = parse_numeric_series(values, variable_name, min_valid=min_req)
    n = int(arr.size)
    rng = get_rng(seed)

    batch_size = max(1, min(n_boot, _MAX_BATCH_ELEMENTS // max(1, n)))
    if batch_size >= n_boot:
        idx = rng.integers(0, n, size=(n_boot, n))
        boot_vals = _apply_boot_stat(arr[idx], stat)
    else:
        boot_vals = np.empty(n_boot, dtype=np.float64)
        for start in range(0, n_boot, batch_size):
            cur = min(batch_size, n_boot - start)
            idx = rng.integers(0, n, size=(cur, n))
            boot_vals[start : start + cur] = _apply_boot_stat(arr[idx], stat)
    obs = float(_apply_boot_stat(arr.reshape(1, n), stat)[0])

    alpha = 1.0 - confidence
    ci_low, ci_high = np.percentile(boot_vals, [100.0 * alpha / 2.0, 100.0 * (1.0 - alpha / 2.0)])
    boot_mean = float(np.mean(boot_vals))

    return {
        "kind": "boot-1sample",
        "variable": variable_name,
        "stat": stat,
        "n": n,
        "n_missing": int(n_miss),
        "n_resamples": n_boot,
        "confidence": confidence,
        "observed": obs,
        "boot_mean": boot_mean,
        "bias": boot_mean - obs,
        "se_boot": float(np.std(boot_vals, ddof=1)),
        "ci_low": float(ci_low),
        "ci_high": float(ci_high),
        "distribution": [float(v) for v in boot_vals],
    }


def bootstrap_2sample_means(
    values1: Sequence[Any],
    values2: Sequence[Any],
    n_boot: int = 1000,
    confidence: float = 0.95,
    seed: int | None = None,
    name1: str = "Sample 1",
    name2: str = "Sample 2",
) -> dict[str, Any]:
    if n_boot < 50 or n_boot > 20_000:
        raise ValidationError("Number of bootstrap resamples must be between 50 and 20,000.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence level must be in [0.50, 1.0).")

    a1, m1 = parse_numeric_series(values1, name1, min_valid=1)
    a2, m2 = parse_numeric_series(values2, name2, min_valid=1)
    rng = get_rng(seed)

    batch_size = max(1, min(n_boot, _MAX_BATCH_ELEMENTS // max(1, int(a1.size), int(a2.size))))
    if batch_size >= n_boot:
        s1 = a1[rng.integers(0, a1.size, size=(n_boot, a1.size))]
        s2 = a2[rng.integers(0, a2.size, size=(n_boot, a2.size))]
        diffs = np.mean(s1, axis=1) - np.mean(s2, axis=1)
    else:
        diffs = np.empty(n_boot, dtype=np.float64)
        for start in range(0, n_boot, batch_size):
            cur = min(batch_size, n_boot - start)
            s1 = a1[rng.integers(0, a1.size, size=(cur, a1.size))]
            s2 = a2[rng.integers(0, a2.size, size=(cur, a2.size))]
            diffs[start : start + cur] = np.mean(s1, axis=1) - np.mean(s2, axis=1)
    obs_diff = float(np.mean(a1) - np.mean(a2))
    alpha = 1.0 - confidence
    ci_low, ci_high = np.percentile(diffs, [100.0 * alpha / 2.0, 100.0 * (1.0 - alpha / 2.0)])

    return {
        "kind": "boot-2sample",
        "name1": name1,
        "name2": name2,
        "n1": int(a1.size),
        "n2": int(a2.size),
        "n_missing": int(m1 + m2),
        "n_resamples": n_boot,
        "confidence": confidence,
        "observed": obs_diff,
        "boot_mean": float(np.mean(diffs)),
        "se_boot": float(np.std(diffs, ddof=1)),
        "ci_low": float(ci_low),
        "ci_high": float(ci_high),
        "distribution": [float(v) for v in diffs],
    }


def _perm_pvalue(null_vals: np.ndarray, obs: float, null_center: float, alternative: AltKind) -> float:
    n_perm = int(null_vals.size)
    if alternative == "greater":
        cnt = int(np.sum(null_vals >= obs - 1e-12))
    elif alternative == "less":
        cnt = int(np.sum(null_vals <= obs + 1e-12))
    else:
        cnt = int(np.sum(np.abs(null_vals - null_center) >= abs(obs - null_center) - 1e-12))
    return float((cnt + 1) / (n_perm + 1))


def randomization_test_1mean(
    values: Sequence[Any],
    null_mean: float = 0.0,
    n_perm: int = 2000,
    alternative: AltKind = "two-sided",
    seed: int | None = None,
    variable_name: str = "Sample",
) -> dict[str, Any]:
    """One-sample sign-flip randomization test for mean against hypothesized mu0."""
    if n_perm < 100 or n_perm > 20_000:
        raise ValidationError("Number of permutations must be between 100 and 20,000.")
    if not np.isfinite(null_mean):
        raise ValidationError("Hypothesized mean must be finite.")

    arr, n_miss = parse_numeric_series(values, variable_name, min_valid=2)
    centered = arr - float(null_mean)
    obs = float(np.mean(arr))
    rng = get_rng(seed)
    n_obs = int(arr.size)
    batch_size = max(1, min(n_perm, _MAX_BATCH_ELEMENTS // max(1, n_obs)))
    if batch_size >= n_perm:
        signs = rng.choice([-1.0, 1.0], size=(n_perm, n_obs))
        null_means = float(null_mean) + np.mean(signs * centered[None, :], axis=1)
    else:
        null_means = np.empty(n_perm, dtype=np.float64)
        for start in range(0, n_perm, batch_size):
            cur = min(batch_size, n_perm - start)
            signs = rng.choice([-1.0, 1.0], size=(cur, n_obs))
            null_means[start : start + cur] = float(null_mean) + np.mean(signs * centered[None, :], axis=1)
    p_val = _perm_pvalue(null_means, obs, float(null_mean), alternative)

    return {
        "kind": "rand-1mean",
        "variable": variable_name,
        "n": int(arr.size),
        "n_missing": int(n_miss),
        "n_resamples": n_perm,
        "null_value": float(null_mean),
        "alternative": alternative,
        "observed": obs,
        "p_value": p_val,
        "distribution": [float(v) for v in null_means],
    }


def randomization_test_1prop(
    events: int,
    trials: int,
    null_p: float = 0.5,
    n_sim: int = 2000,
    alternative: AltKind = "two-sided",
    seed: int | None = None,
) -> dict[str, Any]:
    """Monte Carlo null randomization test for 1-sample proportion vs p0."""
    if trials < 1 or events < 0 or events > trials:
        raise ValidationError("Requires trials >= 1 and 0 <= events <= trials.")
    if not (0.0 < null_p < 1.0):
        raise ValidationError("Hypothesized proportion p0 must be strictly between 0 and 1.")
    if n_sim < 100 or n_sim > 50_000:
        raise ValidationError("Number of simulations must be between 100 and 50,000.")

    obs_p = float(events / trials)
    rng = get_rng(seed)
    sim_props = rng.binomial(n=trials, p=null_p, size=n_sim) / float(trials)
    p_val = _perm_pvalue(sim_props, obs_p, float(null_p), alternative)

    return {
        "kind": "rand-1prop",
        "events": int(events),
        "trials": int(trials),
        "n_resamples": n_sim,
        "null_value": float(null_p),
        "alternative": alternative,
        "observed": obs_p,
        "p_value": p_val,
        "distribution": [float(v) for v in sim_props],
    }


def randomization_test_2means(
    values1: Sequence[Any],
    values2: Sequence[Any],
    n_perm: int = 2000,
    alternative: AltKind = "two-sided",
    seed: int | None = None,
    name1: str = "Sample 1",
    name2: str = "Sample 2",
) -> dict[str, Any]:
    """Two-sample permutation test for difference between means (X1 - X2)."""
    if n_perm < 100 or n_perm > 20_000:
        raise ValidationError("Number of permutations must be between 100 and 20,000.")
    a1, m1 = parse_numeric_series(values1, name1, min_valid=1)
    a2, m2 = parse_numeric_series(values2, name2, min_valid=1)
    n1 = int(a1.size)
    pooled = np.concatenate([a1, a2])
    obs_diff = float(np.mean(a1) - np.mean(a2))

    rng = get_rng(seed)
    total_sum = float(np.sum(pooled))
    n2 = int(a2.size)
    null_diffs = np.empty(n_perm, dtype=np.float64)
    for b in range(n_perm):
        perm = rng.permutation(pooled)
        s1 = float(np.sum(perm[:n1]))
        s2 = total_sum - s1
        null_diffs[b] = (s1 / n1) - (s2 / n2)

    p_val = _perm_pvalue(null_diffs, obs_diff, 0.0, alternative)
    return {
        "kind": "rand-2means",
        "name1": name1,
        "name2": name2,
        "n1": n1,
        "n2": n2,
        "n_missing": int(m1 + m2),
        "n_resamples": n_perm,
        "null_value": 0.0,
        "alternative": alternative,
        "observed": obs_diff,
        "p_value": p_val,
        "distribution": [float(v) for v in null_diffs],
    }
