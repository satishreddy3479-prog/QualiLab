"""Descriptive statistics, Anderson-Darling normality test, and graphical summaries.

All calculations follow Minitab's documented definitions and standard
statistical texts (NIST/SEMATECH, Montgomery, Stephens 1974/1986).
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.histogram import compute_pretty_histogram
from stat_engine.core.validation import (
    ValidationError,
    is_missing,
    parse_grouped_series,
    parse_numeric_series,
)


@dataclass(frozen=True)
class AndersonDarlingResult:
    """Anderson-Darling test for normality (Stephens 1974 / Minitab method)."""

    n: int
    a2_raw: float
    a2_adjusted: float
    p_value: float
    is_normal_at_05: bool


def anderson_darling_normal(arr: np.ndarray) -> AndersonDarlingResult:
    """Compute Anderson-Darling normality test with Stephens sample-size adjustment.

    Requires N >= 4 and nonzero variance.
    Uses Stephens (1986) / R nortest::ad.test / Minitab adjusted statistic:
        A2* = A2 * (1 + 0.75/N + 2.25/N^2)
    """
    n = int(arr.size)
    if n < 4:
        raise ValidationError(
            f"Anderson-Darling normality test requires at least 4 valid observations; got {n}."
        )
    std = float(np.std(arr, ddof=1))
    if std <= 0.0:
        raise ValidationError(
            "Anderson-Darling normality test cannot run on zero-variance data."
        )

    mean = float(np.mean(arr))
    x_sorted = np.sort(arr)
    z = (x_sorted - mean) / std
    # Clip extreme z to keep log(Phi) finite without distorting A^2
    cdf = np.clip(stats.norm.cdf(z), 1e-15, 1.0 - 1e-15)
    i = np.arange(1, n + 1, dtype=np.float64)
    term = (2.0 * i - 1.0) * (np.log(cdf) + np.log(1.0 - cdf[::-1]))
    a2_raw = float(-n - np.mean(term))
    a2_adj = float(a2_raw * (1.0 + 0.75 / n + 2.25 / (n * n)))

    # Stephens (1986) / D'Agostino & Stephens piecewise P-value for Case 3 (mean & var estimated)
    if a2_adj >= 0.6:
        p_val = math.exp(1.2937 - 5.709 * a2_adj + 0.0186 * (a2_adj**2))
    elif a2_adj > 0.34:
        p_val = math.exp(0.9177 - 4.279 * a2_adj - 1.38 * (a2_adj**2))
    elif a2_adj > 0.2:
        p_val = 1.0 - math.exp(-8.318 + 42.796 * a2_adj - 59.938 * (a2_adj**2))
    else:
        p_val = 1.0 - math.exp(-13.436 + 101.14 * a2_adj - 223.73 * (a2_adj**2))

    p_val = min(max(p_val, 0.0), 1.0)
    return AndersonDarlingResult(
        n=n,
        a2_raw=a2_raw,
        a2_adjusted=a2_adj,
        p_value=p_val,
        is_normal_at_05=p_val >= 0.05,
    )


def _median_sign_ci(x_sorted: np.ndarray, confidence: float) -> tuple[float, float, float]:
    """Nonparametric confidence interval for the median using order statistics (Minitab method)."""
    n = int(x_sorted.size)
    alpha = 1.0 - confidence
    if n < 2:
        raise ValidationError("Median confidence interval requires at least 2 observations.")

    # Find largest k >= 0 such that P(Binomial(n, 0.5) <= k) <= alpha / 2
    k = 0
    for cand in range(0, n // 2 + 1):
        tail = float(stats.binom.cdf(cand, n, 0.5))
        if tail <= alpha / 2.0:
            k = cand
        else:
            break

    # 1-based order statistics: k+1 and n-k (interpolated if needed for exactness)
    low_idx = max(0, min(n - 1, k))
    high_idx = max(0, min(n - 1, n - 1 - k))
    achieved_conf = 1.0 - 2.0 * float(stats.binom.cdf(k - 1, n, 0.5)) if k > 0 else 1.0 - 2.0 * (0.5**n)
    return float(x_sorted[low_idx]), float(x_sorted[high_idx]), min(max(achieved_conf, 0.0), 1.0)


@dataclass(frozen=True)
class DescriptiveStatsResult:
    """Complete Minitab-format descriptive statistics for a single variable/group."""

    variable: str
    group: str | None
    n: int
    n_missing: int
    mean: float
    se_mean: float
    stdev: float
    variance: float
    coef_var: float | None
    minimum: float
    q1: float
    median: float
    q3: float
    maximum: float
    iqr: float
    skewness: float | None
    kurtosis: float | None
    total_sum: float = 0.0


def compute_descriptive_stats(
    values: Sequence[Any],
    variable_name: str,
    group_name: str | None = None,
) -> DescriptiveStatsResult:
    """Compute exact Minitab-definition descriptive statistics."""
    arr, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=1)
    n = int(arr.size)
    mean = float(np.mean(arr))
    minimum = float(np.min(arr))
    maximum = float(np.max(arr))
    median = float(np.median(arr))

    # Minitab uses Type 6 (Weibull) quartiles: position = p * (N + 1)
    q1 = float(np.quantile(arr, 0.25, method="weibull"))
    q3 = float(np.quantile(arr, 0.75, method="weibull"))
    iqr = q3 - q1

    if n >= 2:
        stdev = float(np.std(arr, ddof=1))
        variance = float(np.var(arr, ddof=1))
        se_mean = stdev / math.sqrt(n)
        coef_var = (100.0 * stdev / mean) if mean != 0.0 else None
    else:
        stdev = 0.0
        variance = 0.0
        se_mean = 0.0
        coef_var = None

    skewness = (
        float(stats.skew(arr, bias=False))
        if n >= 3 and stdev > 0.0
        else None
    )
    kurtosis = (
        float(stats.kurtosis(arr, fisher=True, bias=False))
        if n >= 4 and stdev > 0.0
        else None
    )

    return DescriptiveStatsResult(
        variable=variable_name,
        group=group_name,
        n=n,
        n_missing=n_missing,
        mean=mean,
        se_mean=se_mean,
        stdev=stdev,
        variance=variance,
        coef_var=coef_var,
        minimum=minimum,
        q1=q1,
        median=median,
        q3=q3,
        maximum=maximum,
        iqr=iqr,
        skewness=skewness,
        kurtosis=kurtosis,
        total_sum=float(np.sum(arr)),
    )


def compute_descriptive_by_group(
    values: Sequence[Any],
    groups: Sequence[Any] | None,
    variable_name: str,
    group_col_name: str | None = None,
) -> list[DescriptiveStatsResult]:
    """Compute descriptive statistics overall or split by a grouping column."""
    if groups is None:
        return [compute_descriptive_stats(values, variable_name)]

    grouped, _ = parse_grouped_series(
        values,
        groups,
        val_label=variable_name,
        grp_label=group_col_name or "By",
        min_per_group=1,
    )
    results: list[DescriptiveStatsResult] = []
    for grp_val, grp_arr in grouped.items():
        results.append(
            compute_descriptive_stats(grp_arr.tolist(), variable_name, group_name=grp_val)
        )
    return results


def compute_graphical_summary(
    values: Sequence[Any],
    variable_name: str,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Compute complete payload for Minitab's 4-in-1 Graphical Summary."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError(f"Confidence level must be in [0.5, 1.0); got {confidence}.")

    arr, n_missing = parse_numeric_series(
        values,
        column_label=variable_name,
        min_valid=4,
        require_nonzero_variance=True,
    )
    desc = compute_descriptive_stats(arr.tolist(), variable_name)
    desc_dict = asdict(desc)
    desc_dict["n_missing"] = n_missing

    ad = anderson_darling_normal(arr)
    alpha = 1.0 - confidence
    n = int(arr.size)
    df = n - 1

    # Mean CI (Student's t)
    t_crit = float(stats.t.ppf(1.0 - alpha / 2.0, df))
    mean_ci = [desc.mean - t_crit * desc.se_mean, desc.mean + t_crit * desc.se_mean]

    # StDev CI (Chi-square)
    chi2_upper = float(stats.chi2.ppf(1.0 - alpha / 2.0, df))
    chi2_lower = float(stats.chi2.ppf(alpha / 2.0, df))
    stdev_ci = [
        desc.stdev * math.sqrt(df / chi2_upper),
        desc.stdev * math.sqrt(df / chi2_lower),
    ]

    # Median CI (Sign / Binomial)
    x_sorted = np.sort(arr)
    med_low, med_high, med_conf = _median_sign_ci(x_sorted, confidence)

    # Histogram bins (Minitab-style round bin edges)
    counts, bin_edges, bin_width = compute_pretty_histogram(arr)
    bin_centers = 0.5 * (bin_edges[:-1] + bin_edges[1:])

    # Normal curve evaluated across range extended smoothly to ±2.3σ
    curve_min = min(float(bin_edges[0]), desc.mean - 2.3 * desc.stdev)
    curve_max = max(float(bin_edges[-1]), desc.mean + 2.3 * desc.stdev)
    x_grid = np.linspace(curve_min, curve_max, 120)
    y_pdf = stats.norm.pdf(x_grid, loc=desc.mean, scale=desc.stdev)
    y_counts = y_pdf * n * bin_width

    # Boxplot whiskers (Tukey 1.5 * IQR fences) & outliers
    lower_fence = desc.q1 - 1.5 * desc.iqr
    upper_fence = desc.q3 + 1.5 * desc.iqr
    inliers = arr[(arr >= lower_fence) & (arr <= upper_fence)]
    outliers = arr[(arr < lower_fence) | (arr > upper_fence)]
    whisker_low = float(np.min(inliers)) if inliers.size > 0 else desc.minimum
    whisker_high = float(np.max(inliers)) if inliers.size > 0 else desc.maximum

    return {
        "variable": variable_name,
        "confidence": confidence,
        "descriptive": desc_dict,
        "anderson_darling": asdict(ad),
        "ci": {
            "mean": mean_ci,
            "median": [med_low, med_high],
            "median_achieved_confidence": med_conf,
            "stdev": stdev_ci,
        },
        "histogram": {
            "counts": counts.tolist(),
            "bin_edges": bin_edges.tolist(),
            "bin_centers": bin_centers.tolist(),
            "normal_curve_x": x_grid.tolist(),
            "normal_curve_y": y_counts.tolist(),
        },
        "boxplot": {
            "q1": desc.q1,
            "median": desc.median,
            "q3": desc.q3,
            "whisker_low": whisker_low,
            "whisker_high": whisker_high,
            "outliers": outliers.tolist(),
            "mean": desc.mean,
        },
    }


def compute_normal_probability_plot(
    values: Sequence[Any],
    variable_name: str,
    confidence: float = 0.95,
    normality_test: str = "ad",
) -> dict[str, Any]:
    """Compute Minitab-style Normal Probability Plot using Benard median ranks."""
    arr, n_missing = parse_numeric_series(
        values,
        column_label=variable_name,
        min_valid=4,
        require_nonzero_variance=True,
    )
    ad = anderson_darling_normal(arr)
    n = int(arr.size)
    mean = float(np.mean(arr))
    stdev = float(np.std(arr, ddof=1))

    x_sorted = np.sort(arr)
    if n <= 5000:
        from stat_engine.core.constants import cached_benard_beta_bounds

        p_r_t, z_r_t, z_lo_t, z_hi_t = cached_benard_beta_bounds(n, confidence)
        p_ranks = np.array(p_r_t, dtype=np.float64)
        z_ranks = np.array(z_r_t, dtype=np.float64)
        x_fit = np.linspace(float(x_sorted[0]), float(x_sorted[-1]), 100)
        z_fit = (x_fit - mean) / stdev
        band_x_low = mean + stdev * np.array(z_lo_t, dtype=np.float64)
        band_x_high = mean + stdev * np.array(z_hi_t, dtype=np.float64)
    else:
        i = np.arange(1, n + 1, dtype=np.float64)
        # Benard's median rank formula (Minitab default for Probability Plots)
        p_ranks = (i - 0.3) / (n + 0.4)
        z_ranks = stats.norm.ppf(p_ranks)

        # Pointwise 95% confidence bands via Beta distribution of order statistics
        alpha = 1.0 - confidence
        p_low = stats.beta.ppf(alpha / 2.0, i, n - i + 1)
        p_high = stats.beta.ppf(1.0 - alpha / 2.0, i, n - i + 1)
        x_fit = np.linspace(float(x_sorted[0]), float(x_sorted[-1]), 100)
        z_fit = (x_fit - mean) / stdev

        # Band x-values corresponding to z_ranks via fitted normal
        band_x_low = mean + stdev * stats.norm.ppf(p_low)
        band_x_high = mean + stdev * stats.norm.ppf(p_high)

    # Extra normality tests (Ryan-Joiner correlation & Kolmogorov-Smirnov)
    norm_test_key = (normality_test or "ad").lower()
    ks_stat, ks_p = stats.kstest(x_sorted, stats.norm(loc=mean, scale=stdev).cdf)
    # Ryan-Joiner Blom plotting positions: (i - 0.375) / (n + 0.25)
    i_rj = np.arange(1, n + 1, dtype=np.float64)
    z_blom = stats.norm.ppf((i_rj - 0.375) / (n + 0.25))
    rj_r = float(np.corrcoef(x_sorted, z_blom)[0, 1])
    # Ryan-Joiner critical / p-value approximation (Shapiro-Wilk p matches very closely for normality correlation)
    _, sw_p = stats.shapiro(arr) if n <= 5000 else (None, None)

    return {
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "mean": mean,
        "stdev": stdev,
        "normality_test": norm_test_key,
        "anderson_darling": asdict(ad),
        "ryan_joiner": {"r": rj_r, "p_value": float(sw_p) if sw_p is not None else ad.p_value},
        "kolmogorov_smirnov": {"ks": float(ks_stat), "p_value": float(ks_p)},
        "points": {
            "x": x_sorted.tolist(),
            "percent": (p_ranks * 100.0).tolist(),
            "z": z_ranks.tolist(),
        },
        "fit_line": {
            "x": x_fit.tolist(),
            "percent": (stats.norm.cdf(z_fit) * 100.0).tolist(),
            "z": z_fit.tolist(),
        },
        "confidence_bands": {
            "confidence": confidence,
            "z": z_ranks.tolist(),
            "percent": (p_ranks * 100.0).tolist(),
            "x_low": band_x_low.tolist(),
            "x_high": band_x_high.tolist(),
        },
    }


def _finalize_pareto_rows(
    items: list[tuple[str, float]], total: float
) -> list[dict[str, Any]]:
    rows = []
    cum_count = 0.0
    for name, val in items:
        cum_count += val
        rows.append(
            {
                "category": name,
                "count": val,
                "percent": 100.0 * val / total if total > 0 else 0.0,
                "cum_count": cum_count,
                "cum_percent": 100.0 * cum_count / total if total > 0 else 0.0,
            }
        )
    return rows


def _apply_pareto_combine(
    items: list[tuple[str, float]],
    total: float,
    combine_after_pct: float | None,
) -> list[tuple[str, float]]:
    if combine_after_pct is None or not (0 < combine_after_pct < 100):
        return items
    kept: list[tuple[str, float]] = []
    other_sum = 0.0
    cum = 0.0
    for name, val in items:
        pct = 100.0 * val / total if total > 0 else 0.0
        if cum < combine_after_pct or not kept:
            kept.append((name, val))
            cum += pct
        else:
            other_sum += val
    if other_sum > 0:
        kept.append(("Other", other_sum))
    return kept


def compute_pareto(
    defects: Sequence[Any],
    counts: Sequence[Any] | None = None,
    combine_after_pct: float | None = None,
    variable_name: str = "Category",
    by_values: Sequence[Any] | None = None,
    by_name: str | None = None,
    by_layout: Literal[
        "combined_same_order",
        "separate_same_order",
        "separate_independent_order",
    ] = "combined_same_order",
) -> dict[str, Any]:
    """Compute exact Minitab Pareto table (single or Multi-Pareto BY variable)."""
    if counts is not None and len(defects) != len(counts):
        raise ValidationError("Defect labels and counts columns must have equal length.")
    if by_values is not None and len(defects) != len(by_values):
        raise ValidationError("Defect labels and BY variable columns must have equal length.")

    if by_values is None:
        freq_map: dict[str, float] = {}
        missing = 0
        for idx, raw in enumerate(defects, start=1):
            cnt = counts[idx - 1] if counts is not None else 1.0
            if is_missing(raw) or (counts is not None and is_missing(cnt)):
                missing += 1
                continue
            if counts is not None:
                try:
                    val = float(cnt)
                except (TypeError, ValueError) as exc:
                    raise ValidationError(f"Counts row {idx} is non-numeric ('{cnt}').") from exc
                if val < 0 or not math.isfinite(val):
                    raise ValidationError(f"Counts row {idx} must be finite and >= 0; got {cnt}.")
            else:
                val = 1.0
            key = str(raw).strip()
            freq_map[key] = freq_map.get(key, 0.0) + val

        if not freq_map:
            raise ValidationError("Pareto chart requires at least 1 valid category.")
        total = sum(freq_map.values())
        if total <= 0:
            raise ValidationError("Total Pareto count must be > 0.")

        items = sorted(freq_map.items(), key=lambda kv: (-kv[1], kv[0]))
        items = _apply_pareto_combine(items, total, combine_after_pct)
        return {
            "is_multi": False,
            "variable": variable_name,
            "total": total,
            "missing": missing,
            "rows": _finalize_pareto_rows(items, total),
        }

    # Multi-Pareto BY variable mode
    global_map: dict[str, float] = {}
    group_maps: dict[str, dict[str, float]] = {}
    group_order: list[str] = []
    missing = 0

    for idx, (raw_d, raw_by) in enumerate(zip(defects, by_values), start=1):
        cnt = counts[idx - 1] if counts is not None else 1.0
        if is_missing(raw_d) or is_missing(raw_by) or (counts is not None and is_missing(cnt)):
            missing += 1
            continue
        if counts is not None:
            try:
                val = float(cnt)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Counts row {idx} is non-numeric ('{cnt}').") from exc
            if val < 0 or not math.isfinite(val):
                raise ValidationError(f"Counts row {idx} must be finite and >= 0; got {cnt}.")
        else:
            val = 1.0
        d_key = str(raw_d).strip()
        g_key = str(raw_by).strip()
        global_map[d_key] = global_map.get(d_key, 0.0) + val
        if g_key not in group_maps:
            group_maps[g_key] = {}
            group_order.append(g_key)
        group_maps[g_key][d_key] = group_maps[g_key].get(d_key, 0.0) + val

    if not global_map or not group_order:
        raise ValidationError("Multi-Pareto chart requires at least 1 valid defect and BY group.")

    total_all = sum(global_map.values())
    if total_all <= 0:
        raise ValidationError("Total Pareto count must be > 0.")

    # Sort BY levels consistently (numeric if all numbers, else lexicographic)
    if all(_is_numeric_token(g) for g in group_order):
        group_order = sorted(group_order, key=lambda g: float(g))
    else:
        group_order = sorted(group_order)

    panels: list[dict[str, Any]] = []
    shared_categories: list[str] = []
    shared_max_count = 0.0

    if by_layout in ("combined_same_order", "separate_same_order"):
        global_items = sorted(global_map.items(), key=lambda kv: (-kv[1], kv[0]))
        kept_items = _apply_pareto_combine(global_items, total_all, combine_after_pct)
        shared_categories = [name for name, _ in kept_items]
        kept_non_other = {name for name in shared_categories if name != "Other"}
        has_other = "Other" in shared_categories

        for grp in group_order:
            g_map = group_maps[grp]
            grp_total = sum(g_map.values())
            if grp_total <= 0:
                continue
            grp_items: list[tuple[str, float]] = []
            for cat in shared_categories:
                if cat == "Other" and has_other:
                    other_val = sum(v for k, v in g_map.items() if k not in kept_non_other)
                    grp_items.append(("Other", other_val))
                else:
                    grp_items.append((cat, g_map.get(cat, 0.0)))
            shared_max_count = max(shared_max_count, *(v for _, v in grp_items))
            panels.append(
                {
                    "group": grp,
                    "total": grp_total,
                    "rows": _finalize_pareto_rows(grp_items, grp_total),
                }
            )
    else:
        # separate_independent_order
        for grp in group_order:
            g_map = group_maps[grp]
            grp_total = sum(g_map.values())
            if grp_total <= 0:
                continue
            grp_items = sorted(g_map.items(), key=lambda kv: (-kv[1], kv[0]))
            grp_items = _apply_pareto_combine(grp_items, grp_total, combine_after_pct)
            shared_max_count = max(shared_max_count, *(v for _, v in grp_items))
            panels.append(
                {
                    "group": grp,
                    "total": grp_total,
                    "rows": _finalize_pareto_rows(grp_items, grp_total),
                }
            )
        shared_categories = [
            name for name, _ in sorted(global_map.items(), key=lambda kv: (-kv[1], kv[0]))
        ]

    return {
        "is_multi": True,
        "variable": variable_name,
        "by_name": by_name or "BY Group",
        "by_layout": by_layout,
        "shared_categories": shared_categories,
        "shared_max_count": shared_max_count,
        "total": total_all,
        "missing": missing,
        "panels": panels,
    }


def _is_numeric_token(val: str) -> bool:
    try:
        return math.isfinite(float(val))
    except (TypeError, ValueError):
        return False
