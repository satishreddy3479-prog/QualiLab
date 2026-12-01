"""Normal Process Capability & Capability Sixpack (Minitab-exact definitions)."""

from __future__ import annotations

import math
from typing import Any, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.histogram import compute_pretty_histogram
from stat_engine.core.validation import ValidationError, parse_numeric_series
from stat_engine.descriptive.stats import anderson_darling_normal, compute_normal_probability_plot
from stat_engine.minitab_constants import c4
from stat_engine.spc.charts import compute_imr_chart, compute_subgroup_chart


def _apply_boxcox_capability(
    arr: np.ndarray,
    lsl: float | None,
    usl: float | None,
    target: float | None,
    boxcox_mode: str,
    boxcox_lambda: float | None,
) -> tuple[np.ndarray, float | None, float | None, float | None, dict[str, Any]]:
    if np.any(arr <= 0.0):
        raise ValidationError("Box-Cox transformation requires strictly positive data (> 0).")
    if lsl is not None and lsl <= 0.0:
        raise ValidationError("LSL must be > 0 for Box-Cox transformation.")
    if usl is not None and usl <= 0.0:
        raise ValidationError("USL must be > 0 for Box-Cox transformation.")
    if target is not None and target <= 0.0:
        raise ValidationError("Target must be > 0 for Box-Cox transformation.")

    mode = (boxcox_mode or "optimal").lower()
    if mode == "lambda_0":
        lmbda = 0.0
        trans = np.log(arr)
    elif mode == "lambda_0.5":
        lmbda = 0.5
        trans = stats.boxcox(arr, lmbda=0.5)
    elif mode == "custom" and boxcox_lambda is not None:
        lmbda = float(boxcox_lambda)
        trans = stats.boxcox(arr, lmbda=lmbda)
    else:
        trans, lmbda_raw = stats.boxcox(arr)
        lmbda = float(lmbda_raw)

    def _tx(v: float) -> float:
        return math.log(v) if abs(lmbda) < 1e-9 else (v**lmbda - 1.0) / lmbda

    return (
        np.asarray(trans, dtype=np.float64),
        _tx(lsl) if lsl is not None else None,
        _tx(usl) if usl is not None else None,
        _tx(target) if target is not None else None,
        {"method": "Box-Cox", "lambda": lmbda, "mode": mode},
    )


def _apply_johnson_transform(
    arr: np.ndarray,
    lsl: float | None,
    usl: float | None,
    target: float | None,
) -> tuple[np.ndarray, float | None, float | None, float | None, dict[str, Any]]:
    """Select best Johnson family (SB, SU, SL) by Anderson-Darling fit and return standard normal z."""
    candidates: list[tuple[str, np.ndarray, Any, float]] = []

    def _safe_eval(family: str, fn: Any, params: dict[str, Any]) -> None:
        try:
            z_arr = np.asarray(fn(arr), dtype=np.float64)
            if not np.all(np.isfinite(z_arr)) or float(np.std(z_arr, ddof=1)) <= 0.0:
                return
            ad = anderson_darling_normal(z_arr)
            candidates.append((family, z_arr, (fn, params), float(ad.a2_adjusted)))
        except Exception:
            return

    # 1. Johnson SU (unbounded)
    try:
        a_su, b_su, loc_su, scale_su = stats.johnsonsu.fit(arr)
        _safe_eval(
            "Johnson SU",
            lambda v: a_su + b_su * np.arcsinh((np.asarray(v, dtype=np.float64) - loc_su) / scale_su),
            {"gamma": float(a_su), "eta": float(b_su), "epsilon": float(loc_su), "lambda": float(scale_su)},
        )
    except Exception:
        pass

    # 2. Johnson SB (bounded)
    try:
        a_sb, b_sb, loc_sb, scale_sb = stats.johnsonsb.fit(arr)
        eps = 1e-9 * max(scale_sb, 1.0)
        def _sb_fn(v: Any) -> np.ndarray:
            u = np.clip((np.asarray(v, dtype=np.float64) - loc_sb) / scale_sb, eps, 1.0 - eps)
            return a_sb + b_sb * np.log(u / (1.0 - u))
        _safe_eval(
            "Johnson SB",
            _sb_fn,
            {"gamma": float(a_sb), "eta": float(b_sb), "epsilon": float(loc_sb), "lambda": float(scale_sb)},
        )
    except Exception:
        pass

    # 3. Johnson SL (shifted lognormal)
    try:
        s_sl, loc_sl, scale_sl = stats.lognorm.fit(arr)
        if np.all(arr > loc_sl):
            def _sl_fn(v: Any) -> np.ndarray:
                diff = np.asarray(v, dtype=np.float64) - loc_sl
                if np.any(diff <= 0.0):
                    raise ValidationError("Specification or data value falls below Johnson SL threshold.")
                return (np.log(diff / scale_sl)) / s_sl
            _safe_eval(
                "Johnson SL",
                _sl_fn,
                {"theta": float(loc_sl), "scale": float(scale_sl), "sigma": float(s_sl)},
            )
    except Exception:
        pass

    if not candidates:
        raise ValidationError("Unable to fit a valid Johnson transformation to this dataset.")

    candidates.sort(key=lambda item: item[3])
    best_family, z_best, (tx_fn, tx_params), best_ad = candidates[0]
    t_lsl = float(tx_fn(lsl)) if lsl is not None else None
    t_usl = float(tx_fn(usl)) if usl is not None else None
    t_target = float(tx_fn(target)) if target is not None else None
    return (
        z_best,
        t_lsl,
        t_usl,
        t_target,
        {"method": "Johnson", "family": best_family, "ad_adjusted": best_ad, "params": tx_params},
    )


def _index_ci(val: float | None, n_obs: int, df: int, confidence: float, ci_type: str, is_ratio: bool) -> tuple[float | None, float | None]:
    if val is None or val <= 0.0 or df < 1:
        return None, None
    alpha = 1.0 - confidence
    if is_ratio:
        if ci_type == "lower":
            lo = val * math.sqrt(float(stats.chi2.ppf(alpha, df)) / df)
            return lo, None
        if ci_type == "upper":
            hi = val * math.sqrt(float(stats.chi2.ppf(1.0 - alpha, df)) / df)
            return None, hi
        lo = val * math.sqrt(float(stats.chi2.ppf(alpha / 2.0, df)) / df)
        hi = val * math.sqrt(float(stats.chi2.ppf(1.0 - alpha / 2.0, df)) / df)
        return lo, hi
    # Bissell / Zhang-Stenback approximation for Cpk / Ppk
    z_a = float(stats.norm.ppf(confidence if ci_type != "two-sided" else 1.0 - alpha / 2.0))
    se = math.sqrt(1.0 / (9.0 * max(1, n_obs)) + (val**2) / (2.0 * df))
    if ci_type == "lower":
        return val - z_a * se, None
    if ci_type == "upper":
        return None, val + z_a * se
    return val - z_a * se, val + z_a * se


def compute_capability_normal(
    values: Sequence[Any],
    variable_name: str,
    lsl: float | None = None,
    usl: float | None = None,
    target: float | None = None,
    subgroup_size: int = 1,
    subgroup_col: Sequence[Any] | None = None,
    transform: str = "none",
    boxcox_mode: str = "optimal",
    boxcox_lambda: float | None = None,
    estimate_method: str = "default",
    use_unbiasing: bool = True,
    confidence: float = 0.95,
    ci_type: str = "two-sided",
    historical_mean: float | None = None,
    historical_stdev: float | None = None,
    benchmark_display: str = "ppm",
    enabled_tests: Sequence[int] = (1, 2, 3, 4, 5, 6, 7, 8),
    unbias_overall: bool = False,
) -> dict[str, Any]:
    """Compute Normal Process Capability indices (Cp, Cpk, Pp, Ppk, Cpm), CIs, and PPM."""
    if lsl is None and usl is None:
        raise ValidationError("Provide at least one specification limit (LSL or USL).")
    if lsl is not None and usl is not None and usl <= lsl:
        raise ValidationError(f"USL ({usl}) must be strictly greater than LSL ({lsl}).")
    if subgroup_size < 1:
        raise ValidationError("Subgroup size must be >= 1.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError(f"Confidence must be in [0.5, 1.0); got {confidence}.")

    arr, n_missing = parse_numeric_series(
        values,
        column_label=variable_name,
        min_valid=4,
        require_nonzero_variance=True,
    )

    tx_kind = (transform or "none").lower()
    transform_info: dict[str, Any] | None = None
    transformed_values: list[float] | None = None
    calc_lsl, calc_usl, calc_target = lsl, usl, target
    calc_arr = arr
    calc_values: Sequence[Any] = values

    if tx_kind == "boxcox":
        calc_arr, calc_lsl, calc_usl, calc_target, transform_info = _apply_boxcox_capability(
            arr, lsl, usl, target, boxcox_mode, boxcox_lambda
        )
        transformed_values = calc_arr.tolist()
        # Preserve missing positions if subgroup_col is used
        if subgroup_col is not None:
            from stat_engine.core.validation import is_missing
            tx_iter = iter(transformed_values)
            calc_values = [None if is_missing(v) else next(tx_iter) for v in values]
        else:
            calc_values = transformed_values
    elif tx_kind == "johnson":
        calc_arr, calc_lsl, calc_usl, calc_target, transform_info = _apply_johnson_transform(
            arr, lsl, usl, target
        )
        transformed_values = calc_arr.tolist()
        if subgroup_col is not None:
            from stat_engine.core.validation import is_missing
            tx_iter = iter(transformed_values)
            calc_values = [None if is_missing(v) else next(tx_iter) for v in values]
        else:
            calc_values = transformed_values

    n = int(calc_arr.size)
    mean = float(historical_mean) if historical_mean is not None else float(np.mean(calc_arr))
    # Overall sigma is sample SD (ddof=1) by default; unbias_overall applies c4(N) when explicitly requested.
    sigma_overall_raw = float(np.std(calc_arr, ddof=1))
    sigma_overall = (sigma_overall_raw / c4(n)) if (unbias_overall and n >= 2) else sigma_overall_raw

    est_m = (estimate_method or "default").lower()
    if subgroup_col is not None or subgroup_size >= 2:
        # Minitab default for capability with subgroups: pooled standard deviation (with c4 unbiasing).
        # The chart drawn is Xbar-R for subgroups up to 8, Xbar-S above; it does not change sigma.
        sg_est = est_m if est_m in ("rbar", "sbar", "pooled") else "pooled"
        chart_k = "Xbar-S" if (sg_est == "sbar" or (subgroup_col is None and subgroup_size > 8)) else "Xbar-R"
        spc = compute_subgroup_chart(
            calc_values,
            variable_name,
            chart_kind=chart_k,
            subgroup_size=None if subgroup_col is not None else subgroup_size,
            subgroup_col=subgroup_col,
            enabled_tests=enabled_tests,
            estimate_method=sg_est,
            use_unbiasing=use_unbiasing,
            historical_mean=historical_mean,
            historical_sigma=historical_stdev,
        )
        sigma_within = float(spc["sigma_within"])
        df_within = max(1, int(spc["total_n"]) - int(spc["n_subgroups"]))
    else:
        imr_est = "avg_mr" if est_m not in ("avg_mr", "med_mr", "mssd") else est_m
        spc = compute_imr_chart(
            calc_values,
            variable_name,
            enabled_tests=enabled_tests,
            estimate_method=imr_est,
            use_unbiasing=use_unbiasing,
            historical_mean=historical_mean,
            historical_sigma=historical_stdev,
        )
        sigma_within = float(spc["sigma_within"])
        df_within = max(1, int((n - 1) * 0.62))

    if historical_stdev is not None:
        if historical_stdev <= 0.0:
            raise ValidationError("Historical standard deviation must be > 0.")
        sigma_within = float(historical_stdev)
        sigma_overall = float(historical_stdev)

    def _indices(sig: float) -> dict[str, float | None]:
        p_ratio = (calc_usl - calc_lsl) / (6.0 * sig) if (calc_lsl is not None and calc_usl is not None) else None
        p_low = (mean - calc_lsl) / (3.0 * sig) if calc_lsl is not None else None
        p_high = (calc_usl - mean) / (3.0 * sig) if calc_usl is not None else None
        if p_low is not None and p_high is not None:
            pk = min(p_low, p_high)
        elif p_low is not None:
            pk = p_low
        else:
            pk = p_high
        return {"p_ratio": p_ratio, "p_low": p_low, "p_high": p_high, "pk": pk}

    w_idx = _indices(sigma_within)
    o_idx = _indices(sigma_overall)

    cpm = None
    if calc_target is not None and calc_lsl is not None and calc_usl is not None:
        denom = 6.0 * math.sqrt(sigma_overall**2 + (mean - calc_target) ** 2)
        cpm = (calc_usl - calc_lsl) / denom if denom > 0 else None

    def _expected_ppm(sig: float) -> dict[str, float | None]:
        ppm_lsl = float(stats.norm.cdf((calc_lsl - mean) / sig) * 1e6) if calc_lsl is not None else None
        ppm_usl = float(stats.norm.sf((calc_usl - mean) / sig) * 1e6) if calc_usl is not None else None
        if ppm_lsl is not None and ppm_usl is not None:
            ppm_tot = ppm_lsl + ppm_usl
        else:
            ppm_tot = ppm_lsl if ppm_lsl is not None else ppm_usl
        return {"ppm_lt_lsl": ppm_lsl, "ppm_gt_usl": ppm_usl, "ppm_total": ppm_tot}

    obs_lt_lsl = float(np.sum(calc_arr < calc_lsl) / n * 1e6) if calc_lsl is not None else None
    obs_gt_usl = float(np.sum(calc_arr > calc_usl) / n * 1e6) if calc_usl is not None else None
    if obs_lt_lsl is not None and obs_gt_usl is not None:
        obs_tot = obs_lt_lsl + obs_gt_usl
    else:
        obs_tot = obs_lt_lsl if obs_lt_lsl is not None else obs_gt_usl

    # Histogram & Within/Overall curves extending smoothly across full ±4σ tails
    counts, bin_edges, bin_width = compute_pretty_histogram(calc_arr)
    bin_centers = 0.5 * (bin_edges[:-1] + bin_edges[1:])
    tail_sigma = max(sigma_overall, sigma_within)
    x_min = min(
        float(bin_edges[0]),
        mean - 4.0 * tail_sigma,
        calc_lsl if calc_lsl is not None else float(bin_edges[0]),
    )
    x_max = max(
        float(bin_edges[-1]),
        mean + 4.0 * tail_sigma,
        calc_usl if calc_usl is not None else float(bin_edges[-1]),
    )
    x_grid = np.linspace(x_min, x_max, 180)
    within_curve = stats.norm.pdf(x_grid, loc=mean, scale=sigma_within) * n * bin_width
    overall_curve = stats.norm.pdf(x_grid, loc=mean, scale=sigma_overall) * n * bin_width

    ad = anderson_darling_normal(calc_arr)
    exp_w = _expected_ppm(sigma_within)
    exp_o = _expected_ppm(sigma_overall)
    zb_w = float(stats.norm.ppf(1.0 - max(1e-12, min(0.999999, (exp_w["ppm_total"] or 0.0) / 1e6)))) if exp_w["ppm_total"] is not None else None
    zb_o = float(stats.norm.ppf(1.0 - max(1e-12, min(0.999999, (exp_o["ppm_total"] or 0.0) / 1e6)))) if exp_o["ppm_total"] is not None else None

    return {
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "lsl": calc_lsl,
        "target": calc_target,
        "usl": calc_usl,
        "raw_lsl": lsl,
        "raw_target": target,
        "raw_usl": usl,
        "mean": mean,
        "sigma_within": sigma_within,
        "sigma_overall": sigma_overall,
        "estimate_method": estimate_method,
        "benchmark_display": benchmark_display,
        "transform_info": transform_info,
        "transformed_values": transformed_values,
        "potential_within": {
            "cp": w_idx["p_ratio"],
            "cpl": w_idx["p_low"],
            "cpu": w_idx["p_high"],
            "cpk": w_idx["pk"],
        },
        "overall": {
            "pp": o_idx["p_ratio"],
            "ppl": o_idx["p_low"],
            "ppu": o_idx["p_high"],
            "ppk": o_idx["pk"],
            "cpm": cpm,
        },
        "capability_ci": {
            "confidence": confidence,
            "ci_type": ci_type,
            "cp": _index_ci(w_idx["p_ratio"], n, df_within, confidence, ci_type, True),
            "cpk": _index_ci(w_idx["pk"], n, df_within, confidence, ci_type, False),
            "pp": _index_ci(o_idx["p_ratio"], n, max(1, n - 1), confidence, ci_type, True),
            "ppk": _index_ci(o_idx["pk"], n, max(1, n - 1), confidence, ci_type, False),
        },
        "z_bench": {"within": zb_w, "overall": zb_o},
        "performance": {
            "observed": {
                "ppm_lt_lsl": obs_lt_lsl,
                "ppm_gt_usl": obs_gt_usl,
                "ppm_total": obs_tot,
            },
            "expected_within": exp_w,
            "expected_overall": exp_o,
        },
        "anderson_darling": {
            "a2_adjusted": ad.a2_adjusted,
            "p_value": ad.p_value,
        },
        "histogram": {
            "counts": counts.tolist(),
            "bin_edges": bin_edges.tolist(),
            "bin_centers": bin_centers.tolist(),
            "x_grid": x_grid.tolist(),
            "within_curve_y": within_curve.tolist(),
            "overall_curve_y": overall_curve.tolist(),
        },
        "spc": spc,
    }


def compute_capability_sixpack_normal(
    values: Sequence[Any],
    variable_name: str,
    lsl: float | None = None,
    usl: float | None = None,
    target: float | None = None,
    subgroup_size: int = 1,
    subgroup_col: Sequence[Any] | None = None,
    transform: str = "none",
    boxcox_mode: str = "optimal",
    boxcox_lambda: float | None = None,
    estimate_method: str = "default",
    use_unbiasing: bool = True,
    confidence: float = 0.95,
    ci_type: str = "two-sided",
    historical_mean: float | None = None,
    historical_stdev: float | None = None,
    enabled_tests: Sequence[int] = (1, 2, 3, 4, 5, 6, 7, 8),
    unbias_overall: bool = False,
) -> dict[str, Any]:
    """Compute all 6 panels for Minitab's Normal Capability Sixpack."""
    cap = compute_capability_normal(
        values=values,
        variable_name=variable_name,
        lsl=lsl,
        usl=usl,
        target=target,
        subgroup_size=subgroup_size,
        subgroup_col=subgroup_col,
        transform=transform,
        boxcox_mode=boxcox_mode,
        boxcox_lambda=boxcox_lambda,
        estimate_method=estimate_method,
        use_unbiasing=use_unbiasing,
        confidence=confidence,
        ci_type=ci_type,
        historical_mean=historical_mean,
        historical_stdev=historical_stdev,
        enabled_tests=enabled_tests,
        unbias_overall=unbias_overall,
    )
    prob_vals = cap["transformed_values"] if cap.get("transformed_values") is not None else values
    prob_plot = compute_normal_probability_plot(prob_vals, variable_name, confidence=confidence)
    arr, _ = parse_numeric_series(prob_vals, column_label=variable_name, min_valid=4)

    # Panel 3: Last 25 subgroups (or last 25 observations if subgroup_size == 1)
    if cap["spc"]["chart_type"] == "I-MR":
        last_vals = arr[-25:].tolist()
        start_idx = max(1, int(arr.size) - 24)
        last_subgroups = {
            "mode": "observations",
            "indices": list(range(start_idx, start_idx + len(last_vals))),
            "values": last_vals,
            "mean": cap["mean"],
        }
    else:
        xbars = cap["spc"]["xbar"]["values"]
        n_sg = len(xbars)
        start_sg = max(1, n_sg - 24)
        last_xbars = xbars[-25:]
        last_subgroups = {
            "mode": "subgroups",
            "indices": list(range(start_sg, start_sg + len(last_xbars))),
            "values": last_xbars,
            "mean": cap["mean"],
        }

    return {
        "capability": cap,
        "normal_probability": prob_plot,
        "last_25": last_subgroups,
    }
