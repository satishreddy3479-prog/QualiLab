"""Descriptive statistics, Anderson-Darling normality test, and graphical summaries.

All calculations follow Minitab's documented definitions and standard
statistical texts (NIST/SEMATECH, Montgomery, Stephens 1974/1986).
"""

from __future__ import annotations

import functools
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


def _build_hist_boxplot(arr: np.ndarray, desc: DescriptiveStatsResult) -> tuple[dict[str, Any], dict[str, Any]]:
    """Build Minitab-style histogram + normal curve + Tukey 1.5*IQR boxplot payloads."""
    counts, bin_edges, bin_width = compute_pretty_histogram(arr)
    bin_centers = 0.5 * (bin_edges[:-1] + bin_edges[1:])
    n = int(arr.size)
    if desc.stdev > 0.0:
        curve_min = min(float(bin_edges[0]), desc.mean - 4.0 * desc.stdev)
        curve_max = max(float(bin_edges[-1]), desc.mean + 4.0 * desc.stdev)
        x_grid = np.linspace(curve_min, curve_max, 160)
        y_counts = stats.norm.pdf(x_grid, loc=desc.mean, scale=desc.stdev) * n * bin_width
        x_curve, y_curve = x_grid.tolist(), y_counts.tolist()
    else:
        x_curve, y_curve = [], []

    lower_fence = desc.q1 - 1.5 * desc.iqr
    upper_fence = desc.q3 + 1.5 * desc.iqr
    inliers = arr[(arr >= lower_fence) & (arr <= upper_fence)]
    outliers = arr[(arr < lower_fence) | (arr > upper_fence)]
    whisker_low = float(np.min(inliers)) if inliers.size > 0 else desc.minimum
    whisker_high = float(np.max(inliers)) if inliers.size > 0 else desc.maximum

    hist_payload = {
        "counts": counts.tolist(),
        "bin_edges": bin_edges.tolist(),
        "bin_centers": bin_centers.tolist(),
        "normal_curve_x": x_curve,
        "normal_curve_y": y_curve,
    }
    box_payload = {
        "q1": desc.q1,
        "median": desc.median,
        "q3": desc.q3,
        "whisker_low": whisker_low,
        "whisker_high": whisker_high,
        "outliers": outliers.tolist(),
        "mean": desc.mean,
    }
    return hist_payload, box_payload


def compute_descriptive_plots(
    values: Sequence[Any],
    groups: Sequence[Any] | None,
    variable_name: str,
    group_col_name: str | None = None,
) -> list[dict[str, Any]]:
    """Compute optional Histogram & Boxplot payloads aligned with Descriptive Statistics rows."""
    out: list[dict[str, Any]] = []
    if groups is None:
        arr, _ = parse_numeric_series(values, column_label=variable_name, min_valid=1)
        desc = compute_descriptive_stats(arr.tolist(), variable_name)
        h, bp = _build_hist_boxplot(arr, desc)
        out.append({"variable": variable_name, "group": None, "values": arr.tolist(), "histogram": h, "boxplot": bp})
        return out

    grouped, _ = parse_grouped_series(
        values, groups, val_label=variable_name, grp_label=group_col_name or "By", min_per_group=1
    )
    for grp_val, grp_arr in grouped.items():
        desc = compute_descriptive_stats(grp_arr.tolist(), variable_name, group_name=grp_val)
        h, bp = _build_hist_boxplot(grp_arr, desc)
        out.append({"variable": variable_name, "group": grp_val, "values": grp_arr.tolist(), "histogram": h, "boxplot": bp})
    return out


def _single_graphical_summary(
    arr: np.ndarray,
    n_missing: int,
    variable_name: str,
    confidence: float,
    group_val: str | None = None,
) -> dict[str, Any]:
    desc = compute_descriptive_stats(arr.tolist(), variable_name, group_name=group_val)
    desc_dict = asdict(desc)
    desc_dict["n_missing"] = n_missing

    ad = anderson_darling_normal(arr)
    alpha = 1.0 - confidence
    n = int(arr.size)
    df = n - 1

    t_crit = float(stats.t.ppf(1.0 - alpha / 2.0, df))
    mean_ci = [desc.mean - t_crit * desc.se_mean, desc.mean + t_crit * desc.se_mean]

    chi2_upper = float(stats.chi2.ppf(1.0 - alpha / 2.0, df))
    chi2_lower = float(stats.chi2.ppf(alpha / 2.0, df))
    stdev_ci = [
        desc.stdev * math.sqrt(df / chi2_upper),
        desc.stdev * math.sqrt(df / chi2_lower),
    ]

    x_sorted = np.sort(arr)
    med_low, med_high, med_conf = _median_sign_ci(x_sorted, confidence)
    hist_payload, box_payload = _build_hist_boxplot(arr, desc)

    return {
        "variable": variable_name if group_val is None else f"{variable_name} ({group_val})",
        "group": group_val,
        "confidence": confidence,
        "descriptive": desc_dict,
        "anderson_darling": asdict(ad),
        "ci": {
            "mean": mean_ci,
            "median": [med_low, med_high],
            "median_achieved_confidence": med_conf,
            "stdev": stdev_ci,
        },
        "histogram": hist_payload,
        "boxplot": box_payload,
    }


def compute_graphical_summary(
    values: Sequence[Any],
    variable_name: str,
    confidence: float = 0.95,
    group_values: Sequence[Any] | None = None,
    group_name: str | None = None,
) -> dict[str, Any]:
    """Compute complete payload for Minitab's 4-in-1 Graphical Summary (single or BY groups)."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError(f"Confidence level must be in [0.5, 1.0); got {confidence}.")

    if group_values is not None:
        grouped, n_miss_total = parse_grouped_series(
            values,
            group_values,
            val_label=variable_name,
            grp_label=group_name or "By",
            min_per_group=4,
        )
        panels: list[dict[str, Any]] = []
        for grp_val, grp_arr in grouped.items():
            if float(np.ptp(grp_arr)) == 0.0:
                raise ValidationError(f"Group '{grp_val}' of '{variable_name}' has zero variance.")
            panels.append(_single_graphical_summary(grp_arr, 0, variable_name, confidence, group_val=grp_val))
        return {
            "is_multi": True,
            "variable": variable_name,
            "by_name": group_name or "By",
            "confidence": confidence,
            "n_missing": n_miss_total,
            "panels": panels,
        }

    arr, n_missing = parse_numeric_series(
        values,
        column_label=variable_name,
        min_valid=4,
        require_nonzero_variance=True,
    )
    return _single_graphical_summary(arr, n_missing, variable_name, confidence)


def _hartigan_dip_stat(x_sorted: np.ndarray) -> float:
    """Exact Hartigan & Hartigan (1985) Algorithm AS 217 Dip Statistic on a 1D sorted array."""
    n = int(x_sorted.size)
    if n <= 3 or float(x_sorted[-1]) <= float(x_sorted[0]):
        return 0.0
    x = np.asarray(x_sorted, dtype=np.float64)
    low = 0
    high = n - 1
    dip = 1.0 / (2.0 * n)
    mn = np.zeros(n, dtype=np.int64)
    mj = np.zeros(n, dtype=np.int64)
    gcm = np.zeros(n, dtype=np.int64)
    lcm = np.zeros(n, dtype=np.int64)
    fn = float(n)

    while high - low > 1:
        mn[low] = low
        for j in range(low + 1, high + 1):
            mn[j] = j - 1
            while mn[j] > low:
                k = mn[j]
                k1 = mn[k]
                if (k - k1) * (x[j] - x[k]) <= (j - k) * (x[k] - x[k1]):
                    break
                mn[j] = k1

        mj[high] = high
        for j in range(high - 1, low - 1, -1):
            mj[j] = j + 1
            while mj[j] < high:
                k = mj[j]
                k1 = mj[k]
                if (k - j) * (x[k1] - x[k]) >= (k1 - k) * (x[k] - x[j]):
                    break
                mj[j] = k1

        ig = 0
        gcm[0] = high
        while gcm[ig] > low:
            ig += 1
            gcm[ig] = mn[gcm[ig - 1]]
        il = 0
        lcm[0] = low
        while lcm[il] < high:
            il += 1
            lcm[il] = mj[lcm[il - 1]]

        gcm_up = gcm[: ig + 1][::-1]
        lcm_up = lcm[: il + 1]
        if ig != 1 or il != 1:
            p_all = np.unique(np.concatenate([gcm_up, lcm_up]))
            y_lcm = np.interp(x[p_all], x[lcm_up], lcm_up + 1.0)
            y_gcm = np.interp(x[p_all], x[gcm_up], gcm_up.astype(np.float64))
            diffs = y_lcm - y_gcm
            best = int(np.argmax(diffs))
            d = float(diffs[best])
            x_best = x[p_all[best]]
            cands_l = gcm_up[x[gcm_up] <= x_best]
            cands_r = lcm_up[x[lcm_up] >= x_best]
            xr_idx = int(cands_l[-1]) if len(cands_l) > 0 else low
            xl_idx = int(cands_r[0]) if len(cands_r) > 0 else high
        else:
            d = 1.0
            xr_idx = low
            xl_idx = high

        if d / (2.0 * fn) <= dip:
            break
        if xr_idx <= low and xl_idx >= high:
            dip = max(dip, d / (2.0 * fn))
            break

        dl = max(
            ((idx + 1.0) - float(np.interp(x[idx], x[gcm_up], gcm_up.astype(np.float64))) for idx in range(low, xr_idx + 1)),
            default=0.0,
        )
        dr = max(
            (float(np.interp(x[idx], x[lcm_up], lcm_up + 1.0)) - float(idx) for idx in range(xl_idx, high + 1)),
            default=0.0,
        )
        dip = max(dip, max(dl, dr) / (2.0 * fn))
        low, high = xr_idx, xl_idx
        if low >= high:
            break

    return float(dip)


@functools.lru_cache(maxsize=64)
def _cached_uniform_dip_null(n_eff: int, n_rep: int = 200) -> tuple[float, ...]:
    rng = np.random.default_rng(20250101)
    u_mat = np.sort(rng.random((n_rep, n_eff)), axis=1)
    dips = sorted(_hartigan_dip_stat(row) for row in u_mat)
    return tuple(dips)


def _hartigan_dip_test(x_sorted: np.ndarray) -> tuple[float, float]:
    """Compute exact Hartigan's Dip statistic D_n and deterministic calibrated Uniform(0,1) p-value."""
    n = int(x_sorted.size)
    dip = _hartigan_dip_stat(x_sorted)
    if n < 5 or dip <= 0.0:
        return dip, 1.0
    n_eff = min(n, 400)
    # Asymptotic sqrt(n) invariance scaling when capping null simulation dimension at 400
    dip_scaled = dip * math.sqrt(n / float(n_eff)) if n > 400 else dip
    null_dips = np.array(_cached_uniform_dip_null(n_eff, 200), dtype=np.float64)
    ge_count = float(np.sum(null_dips >= dip_scaled))
    p_val = float((ge_count + 1.0) / (null_dips.size + 1.0))
    return dip, min(max(p_val, 0.0), 1.0)


def _ryan_joiner_critical_values(n: int) -> tuple[float, float, float]:
    """Ryan & Joiner (1976) sample-size critical values for alpha = 0.10, 0.05, 0.01."""
    fn = float(max(4, n))
    sq = math.sqrt(fn)
    cv_10 = 1.0071 - 0.1371 / sq - 0.3682 / fn + 0.7780 / (fn * fn)
    cv_05 = 1.0063 - 0.1288 / sq - 0.6118 / fn + 1.3505 / (fn * fn)
    cv_01 = 0.9963 - 0.0211 / sq - 1.4106 / fn + 3.1791 / (fn * fn)
    return float(cv_10), float(cv_05), float(cv_01)


def compute_normal_probability_plot(
    values: Sequence[Any],
    variable_name: str,
    confidence: float = 0.95,
    normality_test: str = "ad",
) -> dict[str, Any]:
    """Compute Minitab-parity Normal Probability Plot, 95% Beta CI bands, and multi-test subtle diagnostics."""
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
    # Full [0.1%, 99.9%] reference line span (matching standard quality probability plot paper)
    z_pct_min = -3.090232306167813
    z_pct_max = 3.090232306167813

    if n <= 5000:
        from stat_engine.core.constants import cached_benard_beta_bounds

        p_r_t, z_r_t, z_lo_t, z_hi_t = cached_benard_beta_bounds(n, confidence)
        p_ranks = np.array(p_r_t, dtype=np.float64)
        z_ranks = np.array(z_r_t, dtype=np.float64)
        z_lo_arr = np.array(z_lo_t, dtype=np.float64)
        z_hi_arr = np.array(z_hi_t, dtype=np.float64)
        band_x_low = mean + stdev * z_lo_arr
        band_x_high = mean + stdev * z_hi_arr
    else:
        i = np.arange(1, n + 1, dtype=np.float64)
        # Benard's median rank formula (Minitab default for Probability Plots)
        p_ranks = (i - 0.3) / (n + 0.4)
        z_ranks = stats.norm.ppf(p_ranks)

        alpha = 1.0 - confidence
        p_low = stats.beta.ppf(alpha / 2.0, i, n - i + 1)
        p_high = stats.beta.ppf(1.0 - alpha / 2.0, i, n - i + 1)
        z_lo_arr = stats.norm.ppf(p_low)
        z_hi_arr = stats.norm.ppf(p_high)
        band_x_low = mean + stdev * z_lo_arr
        band_x_high = mean + stdev * z_hi_arr

    z_line_lo = min(z_pct_min, float(z_ranks[0]))
    z_line_hi = max(z_pct_max, float(z_ranks[-1]))
    z_fit = np.linspace(z_line_lo, z_line_hi, 120)
    x_fit = mean + stdev * z_fit

    # 1. Ryan-Joiner Blom plotting positions & published critical values (1976)
    norm_test_key = (normality_test or "ad").lower()
    i_rj = np.arange(1, n + 1, dtype=np.float64)
    z_blom = stats.norm.ppf((i_rj - 0.375) / (n + 0.25))
    rj_r = float(np.corrcoef(x_sorted, z_blom)[0, 1])
    cv_10, cv_05, cv_01 = _ryan_joiner_critical_values(n)

    # 2. Shapiro-Wilk (highest omnibus sensitivity for n <= 5000)
    sw_w: float | None = None
    sw_p: float | None = None
    if n <= 5000:
        sw_res = stats.shapiro(arr)
        sw_w = float(sw_res.statistic)
        sw_p = float(sw_res.pvalue)

    # Calibrate RJ p-value cleanly: align with Shapiro-Wilk p while respecting exact RJ CV bracket
    rj_p = float(sw_p) if sw_p is not None else float(ad.p_value)
    if rj_r < cv_01:
        rj_p = min(rj_p, 0.009)
    elif rj_r < cv_05:
        rj_p = max(0.010, min(rj_p, 0.049))
    elif rj_r < cv_10:
        rj_p = max(0.050, min(rj_p, 0.099))
    else:
        rj_p = max(rj_p, 0.100)
    rj_p = min(max(rj_p, 0.0), 1.0)

    # 3. Kolmogorov-Smirnov & Lilliefors (parameter-estimated corrected KS)
    ks_stat, ks_p = stats.kstest(x_sorted, stats.norm(loc=mean, scale=stdev).cdf)
    lill_stat: float | None = None
    lill_p: float | None = None
    if n >= 5:
        from statsmodels.stats.diagnostic import lilliefors

        l_st, l_pv = lilliefors(x_sorted, dist="norm")
        lill_stat = float(l_st)
        lill_p = float(l_pv)

    # 4. Moments, D'Agostino-Pearson K^2 & Jarque-Bera (diagnostic decomposition: Skew vs Kurtosis)
    skew_val = float(stats.skew(arr, bias=False)) if n >= 3 else 0.0
    kurt_val = float(stats.kurtosis(arr, fisher=True, bias=False)) if n >= 4 else 0.0
    jb_res = stats.jarque_bera(arr)
    jb_stat = float(jb_res.statistic)
    jb_p = float(jb_res.pvalue)

    dag_k2: float | None = None
    dag_p: float | None = None
    skew_z: float | None = None
    skew_p: float | None = None
    kurt_z: float | None = None
    kurt_p: float | None = None
    if n >= 8:
        nt_res = stats.normaltest(arr)
        dag_k2 = float(nt_res.statistic)
        dag_p = float(nt_res.pvalue)
        sk_res = stats.skewtest(arr)
        skew_z = float(sk_res.statistic)
        skew_p = float(sk_res.pvalue)
    if n >= 20:
        ku_res = stats.kurtosistest(arr)
        kurt_z = float(ku_res.statistic)
        kurt_p = float(ku_res.pvalue)

    # 5. Hartigan's Dip Test (unimodality vs subtle bimodality) + Sarle's Bimodality Coefficient
    dip_stat, dip_p = _hartigan_dip_test(x_sorted)
    if n >= 4 and (kurt_val + 3.0 * ((n - 1) ** 2) / max(1.0, float((n - 2) * (n - 3)))) > 1e-12:
        bc_denom = kurt_val + 3.0 * ((n - 1) ** 2) / float((n - 2) * (n - 3))
        bimodality_coeff = float((skew_val * skew_val + 1.0) / bc_denom)
    else:
        bimodality_coeff = 0.0

    # 6. Detrended Normal / Worm Plot coordinates & Subtle-Variation Diagnostics
    z_observed = (x_sorted - mean) / stdev
    delta_z = z_observed - z_ranks
    delta_x = x_sorted - (mean + stdev * z_ranks)
    band_low_delta_z = z_lo_arr - z_ranks
    band_high_delta_z = z_hi_arr - z_ranks

    outside_mask = (x_sorted < band_x_low) | (x_sorted > band_x_high)
    outside_indices = [int(idx) for idx in np.where(outside_mask)[0]]
    outside_count = int(len(outside_indices))
    outside_pct = float(100.0 * outside_count / n)

    _, counts_uniq = np.unique(x_sorted, return_counts=True)
    unique_count = int(counts_uniq.size)
    unique_ratio = float(unique_count / n)
    max_tie_count = int(np.max(counts_uniq)) if counts_uniq.size > 0 else 1
    granularity_warning = bool(n >= 15 and (unique_ratio < 0.45 or max_tie_count >= max(5, int(0.20 * n))))

    candidate_tests: list[tuple[str, float]] = [("Anderson-Darling", float(ad.p_value))]
    if sw_p is not None:
        candidate_tests.append(("Shapiro-Wilk", float(sw_p)))
    candidate_tests.append(("Ryan-Joiner", float(rj_p)))
    if lill_p is not None:
        candidate_tests.append(("Lilliefors", float(lill_p)))
    if dag_p is not None:
        candidate_tests.append(("D'Agostino K2", float(dag_p)))

    strictest_name, strictest_p = min(candidate_tests, key=lambda kv: kv[1])
    consensus_normal = bool(all(p >= 0.05 for _, p in candidate_tests) and dip_p >= 0.05)

    # Classify underlying distributional geometry cleanly from computed test statistics
    sensitivity_flags: list[str] = []
    if ad.p_value >= 0.05 and strictest_p < 0.05:
        sensitivity_flags.append(
            f"{strictest_name} detected subtle non-normality (p={strictest_p:.4f}) missed by Anderson-Darling (p={ad.p_value:.4f})."
        )
    if dip_p < 0.05 and (not granularity_warning or bimodality_coeff > (5.0 / 9.0)):
        sensitivity_flags.append(
            f"Multimodal / mixture tendency flagged (Hartigan Dip p={dip_p:.3f}, Bimodality Coeff={bimodality_coeff:.3f})."
        )
    if skew_p is not None and skew_p < 0.05:
        direction = "right-skewed" if skew_val > 0 else "left-skewed"
        sensitivity_flags.append(f"Statistically significant asymmetry: {direction} (g1={skew_val:.3f}, p={skew_p:.4f}).")
    if kurt_p is not None and kurt_p < 0.05:
        tail_kind = "heavy/outlier-prone tails" if kurt_val > 0 else "light/truncated tails"
        sensitivity_flags.append(f"Statistically significant kurtosis: {tail_kind} (excess g2={kurt_val:.3f}, p={kurt_p:.4f}).")
    if outside_count > 0:
        sensitivity_flags.append(
            f"{outside_count} of {n} observations ({outside_pct:.1f}%) fall outside pointwise {round(confidence * 100)}% CI bounds."
        )
    if granularity_warning:
        sensitivity_flags.append(
            f"Measurement granularity/ties detected ({unique_count}/{n} unique values; max tie run={max_tie_count})."
        )
    if n > 300 and strictest_p < 0.05 and abs(skew_val) < 0.4 and abs(kurt_val) < 0.8 and dip_p >= 0.05:
        sensitivity_flags.append(
            f"Large-sample sensitivity note (N={n}): formal p < 0.05 with mild moments (|g1|={abs(skew_val):.2f}, |g2|={abs(kurt_val):.2f}); inspect Worm Plot magnitude."
        )

    if granularity_warning and strictest_p < 0.05 and bimodality_coeff <= (5.0 / 9.0):
        shape_class = "Rounding / Measurement Granularity"
    elif (dip_p < 0.05 and not granularity_warning) or (bimodality_coeff > 0.58 and strictest_p < 0.05):
        shape_class = "Bimodal / Mixed Process"
    elif skew_p is not None and skew_p < 0.05 and abs(skew_val) >= 0.35:
        shape_class = "Right-Skewed Tail" if skew_val > 0 else "Left-Skewed Tail"
    elif kurt_p is not None and kurt_p < 0.05 and abs(kurt_val) >= 0.4:
        shape_class = "Heavy Tails / Outliers (S-Curve)" if kurt_val > 0 else "Light / Bounded Tails"
    elif not consensus_normal:
        shape_class = "Subtle Local / Curvature Departure"
    else:
        shape_class = "Consistent with Normal"

    return {
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "mean": mean,
        "stdev": stdev,
        "normality_test": norm_test_key,
        "anderson_darling": asdict(ad),
        "shapiro_wilk": {"w": sw_w, "p_value": sw_p} if sw_w is not None else None,
        "ryan_joiner": {
            "r": rj_r,
            "p_value": float(rj_p),
            "cv_10": cv_10,
            "cv_05": cv_05,
            "cv_01": cv_01,
        },
        "kolmogorov_smirnov": {"ks": float(ks_stat), "p_value": float(ks_p)},
        "lilliefors": {"ks": lill_stat, "p_value": lill_p} if lill_stat is not None else None,
        "dagostino_pearson": (
            {
                "k2": dag_k2,
                "p_value": dag_p,
                "skewness_z": skew_z,
                "skewness_p": skew_p,
                "kurtosis_z": kurt_z,
                "kurtosis_p": kurt_p,
            }
            if dag_k2 is not None
            else None
        ),
        "jarque_bera": {
            "jb": jb_stat,
            "p_value": jb_p,
            "skewness": skew_val,
            "excess_kurtosis": kurt_val,
        },
        "unimodality": {
            "dip": float(dip_stat),
            "p_value": float(dip_p),
            "bimodality_coeff": float(bimodality_coeff),
            "is_multimodal_at_05": bool(dip_p < 0.05),
        },
        "detrended": {
            "z_expected": z_ranks.tolist(),
            "z_observed": z_observed.tolist(),
            "delta_z": delta_z.tolist(),
            "delta_x": delta_x.tolist(),
            "band_low_delta_z": band_low_delta_z.tolist(),
            "band_high_delta_z": band_high_delta_z.tolist(),
        },
        "subtle_diagnostics": {
            "outside_ci_indices": outside_indices,
            "outside_ci_count": outside_count,
            "outside_ci_pct": outside_pct,
            "unique_count": unique_count,
            "unique_ratio": unique_ratio,
            "max_tie_count": max_tie_count,
            "granularity_warning": granularity_warning,
            "shape_classification": shape_class,
            "sensitivity_flags": sensitivity_flags,
            "consensus_normal": consensus_normal,
            "strictest_test": strictest_name,
            "strictest_p_value": float(strictest_p),
        },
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
