"""Nonnormal Distribution Identification, Box-Cox, and Nonnormal Capability.

Follows Minitab percentile capability method (0.135%, 50%, 99.865%) and MLE fitting.
"""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.histogram import compute_pretty_histogram
from stat_engine.core.validation import ValidationError, parse_numeric_series

DistName = Literal[
    "normal",
    "weibull",
    "lognormal",
    "gamma",
    "exponential",
    "logistic",
    "loglogistic",
    "boxcox",
]


def _anderson_darling_from_cdf(cdf_sorted: np.ndarray) -> float:
    n = int(cdf_sorted.size)
    u = np.clip(cdf_sorted, 1e-15, 1.0 - 1e-15)
    i = np.arange(1, n + 1, dtype=np.float64)
    term = (2.0 * i - 1.0) * (np.log(u) + np.log(1.0 - u[::-1]))
    return float(-n - np.mean(term))


def _fit_single_dist(arr: np.ndarray, name: str) -> dict[str, Any]:
    """Fit a continuous distribution via MLE and compute exact AD, KS, AIC, and quantiles."""
    x_sorted = np.sort(arr)
    n = int(arr.size)
    requires_positive = name in ("weibull", "lognormal", "gamma", "exponential", "loglogistic")
    if requires_positive and np.any(arr <= 0.0):
        raise ValidationError(f"Distribution '{name}' requires strictly positive values (> 0).")

    if name == "normal":
        loc, scale = float(np.mean(arr)), float(np.std(arr, ddof=1))
        dist = stats.norm(loc=loc, scale=scale)
        k_params = 2
        params = {"mean": loc, "stdev": scale}
    elif name == "weibull":
        shape, _loc, scale = stats.weibull_min.fit(arr, floc=0)
        dist = stats.weibull_min(c=shape, loc=0, scale=scale)
        k_params = 2
        params = {"shape": float(shape), "scale": float(scale)}
    elif name == "lognormal":
        shape, _loc, scale = stats.lognorm.fit(arr, floc=0)
        dist = stats.lognorm(s=shape, loc=0, scale=scale)
        k_params = 2
        params = {"location_mu": float(math.log(scale)), "scale_sigma": float(shape)}
    elif name == "gamma":
        shape, _loc, scale = stats.gamma.fit(arr, floc=0)
        dist = stats.gamma(a=shape, loc=0, scale=scale)
        k_params = 2
        params = {"shape": float(shape), "scale": float(scale)}
    elif name == "exponential":
        _loc, scale = stats.expon.fit(arr, floc=0)
        dist = stats.expon(loc=0, scale=scale)
        k_params = 1
        params = {"scale_mean": float(scale)}
    elif name == "logistic":
        loc, scale = stats.logistic.fit(arr)
        dist = stats.logistic(loc=loc, scale=scale)
        k_params = 2
        params = {"location": float(loc), "scale": float(scale)}
    elif name == "loglogistic":
        shape, _loc, scale = stats.fisk.fit(arr, floc=0)
        dist = stats.fisk(c=shape, loc=0, scale=scale)
        k_params = 2
        params = {"shape": float(shape), "scale": float(scale)}
    else:
        raise ValidationError(f"Unknown distribution '{name}'.")

    cdf_vals = dist.cdf(x_sorted)
    ad_stat = _anderson_darling_from_cdf(cdf_vals)
    ks_stat, ks_p = stats.kstest(x_sorted, dist.cdf)
    ll = float(np.sum(np.log(np.maximum(dist.pdf(x_sorted), 1e-300))))
    aic = 2.0 * k_params - 2.0 * ll

    return {
        "distribution": name,
        "params": params,
        "ad": ad_stat,
        "ks": float(ks_stat),
        "ks_p_value": float(ks_p),
        "aic": aic,
        "dist_obj": dist,
        "n": n,
    }


def identify_distributions(
    values: Sequence[Any],
    variable_name: str,
) -> dict[str, Any]:
    """Run Individual Distribution Identification across standard reliability/capability distributions."""
    arr, n_missing = parse_numeric_series(
        values, column_label=variable_name, min_valid=5, require_nonzero_variance=True
    )
    candidates = ["normal", "weibull", "lognormal", "gamma", "exponential", "logistic", "loglogistic"]
    rows = []
    for cname in candidates:
        try:
            fit = _fit_single_dist(arr, cname)
            rows.append(
                {
                    "distribution": cname,
                    "ad": fit["ad"],
                    "ks": fit["ks"],
                    "ks_p_value": fit["ks_p_value"],
                    "aic": fit["aic"],
                    "params": fit["params"],
                    "eligible": True,
                    "note": None,
                }
            )
        except ValidationError as exc:
            rows.append(
                {
                    "distribution": cname,
                    "ad": None,
                    "ks": None,
                    "ks_p_value": None,
                    "aic": None,
                    "params": {},
                    "eligible": False,
                    "note": str(exc),
                }
            )

    eligible_rows = [r for r in rows if r["eligible"]]
    eligible_rows.sort(key=lambda r: (r["ad"], r["aic"]))
    ineligible_rows = [r for r in rows if not r["eligible"]]

    boxcox_lambda = None
    if np.all(arr > 0.0):
        _, lmbda = stats.boxcox(arr)
        boxcox_lambda = float(lmbda)

    return {
        "variable": variable_name,
        "n": int(arr.size),
        "n_missing": n_missing,
        "boxcox_optimal_lambda": boxcox_lambda,
        "results": eligible_rows + ineligible_rows,
        "best_distribution": eligible_rows[0]["distribution"] if eligible_rows else None,
    }


def compute_capability_nonnormal(
    values: Sequence[Any],
    variable_name: str,
    distribution: DistName = "weibull",
    lsl: float | None = None,
    usl: float | None = None,
    target: float | None = None,
    boxcox_lambda: float | None = None,
    benchmark_display: str = "ppm",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Compute Nonnormal Process Capability (ISO 22514 / Minitab percentile method) or Box-Cox."""
    if lsl is None and usl is None:
        raise ValidationError("Provide at least one specification limit (LSL or USL).")
    if lsl is not None and usl is not None and usl <= lsl:
        raise ValidationError(f"USL ({usl}) must be strictly greater than LSL ({lsl}).")

    arr, n_missing = parse_numeric_series(
        values, column_label=variable_name, min_valid=5, require_nonzero_variance=True
    )
    n = int(arr.size)

    if distribution == "boxcox":
        if np.any(arr <= 0.0):
            raise ValidationError("Box-Cox transformation requires strictly positive data (> 0).")
        if lsl is not None and lsl <= 0.0:
            raise ValidationError("LSL must be > 0 for Box-Cox transformation.")
        if usl is not None and usl <= 0.0:
            raise ValidationError("USL must be > 0 for Box-Cox transformation.")
        if boxcox_lambda is None:
            trans, lmbda = stats.boxcox(arr)
        else:
            lmbda = float(boxcox_lambda)
            trans = stats.boxcox(arr, lmbda=lmbda)

        def _tx(v: float) -> float:
            return math.log(v) if abs(lmbda) < 1e-9 else (v**lmbda - 1.0) / lmbda

        t_mean = float(np.mean(trans))
        t_std = float(np.std(trans, ddof=1))
        t_lsl = _tx(lsl) if lsl is not None else None
        t_usl = _tx(usl) if usl is not None else None

        pp = (t_usl - t_lsl) / (6.0 * t_std) if (t_lsl is not None and t_usl is not None) else None
        ppl = (t_mean - t_lsl) / (3.0 * t_std) if t_lsl is not None else None
        ppu = (t_usl - t_mean) / (3.0 * t_std) if t_usl is not None else None
        ppk = min(ppl, ppu) if (ppl is not None and ppu is not None) else (ppl if ppl is not None else ppu)

        exp_lt = float(stats.norm.cdf((t_lsl - t_mean) / t_std) * 1e6) if t_lsl is not None else None
        exp_gt = float(stats.norm.sf((t_usl - t_mean) / t_std) * 1e6) if t_usl is not None else None
        exp_tot = (exp_lt + exp_gt) if (exp_lt is not None and exp_gt is not None) else (exp_lt if exp_lt is not None else exp_gt)

        counts, bin_edges, bw = compute_pretty_histogram(trans)
        x_min = min(
            float(bin_edges[0]),
            t_mean - 4.0 * t_std,
            t_lsl if t_lsl is not None else float(bin_edges[0]),
        )
        x_max = max(
            float(bin_edges[-1]),
            t_mean + 4.0 * t_std,
            t_usl if t_usl is not None else float(bin_edges[-1]),
        )
        x_grid = np.linspace(x_min, x_max, 180)
        y_grid = stats.norm.pdf(x_grid, loc=t_mean, scale=t_std) * n * bw

        obs_lt = float(np.sum(arr < lsl) / n * 1e6) if lsl is not None else None
        obs_gt = float(np.sum(arr > usl) / n * 1e6) if usl is not None else None
        obs_tot = (obs_lt + obs_gt) if (obs_lt is not None and obs_gt is not None) else (obs_lt if obs_lt is not None else obs_gt)

        return {
            "variable": variable_name,
            "distribution": f"boxcox (λ={lmbda:.4f})",
            "n": n,
            "n_missing": n_missing,
            "lsl": lsl,
            "target": target,
            "usl": usl,
            "params": {"lambda": float(lmbda), "transformed_mean": t_mean, "transformed_stdev": t_std},
            "transformed_values": np.asarray(trans, dtype=np.float64).tolist(),
            "benchmark_display": benchmark_display,
            "confidence": confidence,
            "ad": _anderson_darling_from_cdf(stats.norm.cdf(np.sort(trans), loc=t_mean, scale=t_std)),
            "overall": {"pp": pp, "ppl": ppl, "ppu": ppu, "ppk": ppk},
            "performance": {
                "observed": {"ppm_lt_lsl": obs_lt, "ppm_gt_usl": obs_gt, "ppm_total": obs_tot},
                "expected_overall": {"ppm_lt_lsl": exp_lt, "ppm_gt_usl": exp_gt, "ppm_total": exp_tot},
            },
            "histogram": {
                "counts": counts.tolist(),
                "bin_edges": bin_edges.tolist(),
                "x_grid": x_grid.tolist(),
                "curve_y": y_grid.tolist(),
            },
        }

    fit = _fit_single_dist(arr, distribution)
    dist = fit["dist_obj"]

    # Minitab Nonnormal Capability percentile method: 0.135%, 50%, 99.865%
    x_00135 = float(dist.ppf(0.001349898))
    x_50 = float(dist.ppf(0.5))
    x_99865 = float(dist.ppf(0.998650102))

    pp = (usl - lsl) / (x_99865 - x_00135) if (lsl is not None and usl is not None and x_99865 > x_00135) else None
    ppl = (x_50 - lsl) / (x_50 - x_00135) if (lsl is not None and x_50 > x_00135) else None
    ppu = (usl - x_50) / (x_99865 - x_50) if (usl is not None and x_99865 > x_50) else None
    if ppl is not None and ppu is not None:
        ppk = min(ppl, ppu)
    else:
        ppk = ppl if ppl is not None else ppu

    exp_lt = float(dist.cdf(lsl) * 1e6) if lsl is not None else None
    exp_gt = float(dist.sf(usl) * 1e6) if usl is not None else None
    exp_tot = (exp_lt + exp_gt) if (exp_lt is not None and exp_gt is not None) else (exp_lt if exp_lt is not None else exp_gt)

    obs_lt = float(np.sum(arr < lsl) / n * 1e6) if lsl is not None else None
    obs_gt = float(np.sum(arr > usl) / n * 1e6) if usl is not None else None
    obs_tot = (obs_lt + obs_gt) if (obs_lt is not None and obs_gt is not None) else (obs_lt if obs_lt is not None else obs_gt)

    counts, bin_edges, bw = compute_pretty_histogram(arr)
    q_low = float(dist.ppf(0.001))
    q_high = float(dist.ppf(0.999))
    x_min = min(
        float(bin_edges[0]),
        q_low if math.isfinite(q_low) else float(bin_edges[0]),
        lsl if lsl is not None else float(bin_edges[0]),
    )
    x_max = max(
        float(bin_edges[-1]),
        q_high if math.isfinite(q_high) else float(bin_edges[-1]),
        usl if usl is not None else float(bin_edges[-1]),
    )
    if distribution not in ("normal", "logistic"):
        x_min = max(1e-9, x_min)
    x_grid = np.linspace(x_min, x_max, 180)
    y_grid = dist.pdf(x_grid) * n * bw

    return {
        "variable": variable_name,
        "distribution": distribution,
        "n": n,
        "n_missing": n_missing,
        "lsl": lsl,
        "target": target,
        "usl": usl,
        "params": fit["params"],
        "benchmark_display": benchmark_display,
        "confidence": confidence,
        "ad": fit["ad"],
        "percentiles": {"p_00135": x_00135, "median": x_50, "p_99865": x_99865},
        "overall": {"pp": pp, "ppl": ppl, "ppu": ppu, "ppk": ppk},
        "performance": {
            "observed": {"ppm_lt_lsl": obs_lt, "ppm_gt_usl": obs_gt, "ppm_total": obs_tot},
            "expected_overall": {"ppm_lt_lsl": exp_lt, "ppm_gt_usl": exp_gt, "ppm_total": exp_tot},
        },
        "histogram": {
            "counts": counts.tolist(),
            "bin_edges": bin_edges.tolist(),
            "x_grid": x_grid.tolist(),
            "curve_y": y_grid.tolist(),
        },
    }
