"""Run Chart, Tolerance Intervals, Acceptance Sampling, Rare Event & Laney Charts."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import integrate, stats

from stat_engine.minitab_constants import d2
from stat_engine.core.histogram import compute_pretty_histogram
from stat_engine.core.validation import (
    ValidationError,
    consecutive_moving_ranges,
    is_missing,
    parse_numeric_rows,
    parse_numeric_series,
)


def run_chart(
    values: Sequence[Any],
    variable_name: str,
    subgroup_size: int = 1,
) -> dict[str, Any]:
    """Minitab-exact Run Chart (Median + Clustering, Mixture, Trend, Oscillation P-values)."""
    if subgroup_size < 1:
        raise ValidationError("Subgroup size must be >= 1.")
    arr, rows, n_missing = parse_numeric_rows(values, column_label=variable_name, min_valid=6)

    if subgroup_size > 1:
        # Subgroups by row position: a blank cell shrinks its own subgroup, never shifts later rows
        n_blocks = (int(rows[-1]) + subgroup_size) // subgroup_size
        blocks: list[list[float]] = [[] for _ in range(n_blocks)]
        for v, r in zip(arr.tolist(), rows.tolist()):
            blocks[int(r) // subgroup_size].append(v)
        plotted = np.array([float(np.median(b)) for b in blocks if b], dtype=np.float64)
        if plotted.size < 6:
            raise ValidationError("Need at least 6 subgroups for Run Chart tests.")
    else:
        plotted = arr

    k_pts = int(plotted.size)
    med = float(np.median(plotted))

    # Runs about the median (excluding points strictly equal to median)
    signs = [1 if v > med else -1 for v in plotted if v != med]
    n_pos = sum(1 for s in signs if s == 1)
    n_neg = sum(1 for s in signs if s == -1)
    m_runs_obs = n_pos + n_neg
    if n_pos == 0 or n_neg == 0:
        runs_about = 1
        exp_runs_about = 1.0
        p_clustering = 1.0
        p_mixture = 1.0
        longest_run_about = m_runs_obs
    else:
        runs_about = 1 + sum(1 for i in range(1, m_runs_obs) if signs[i] != signs[i - 1])
        # Longest run length
        longest_run_about = 1
        cur = 1
        for i in range(1, m_runs_obs):
            if signs[i] == signs[i - 1]:
                cur += 1
                longest_run_about = max(longest_run_about, cur)
            else:
                cur = 1
        n_total = m_runs_obs
        exp_runs_about = 1.0 + 2.0 * n_pos * n_neg / n_total
        var_runs_about = (2.0 * n_pos * n_neg * (2.0 * n_pos * n_neg - n_total)) / (
            (n_total**2) * (n_total - 1)
        )
        sd_about = math.sqrt(max(var_runs_about, 1e-12))
        z_cluster = (runs_about - exp_runs_about) / sd_about
        p_clustering = float(stats.norm.cdf(z_cluster))
        p_mixture = float(stats.norm.sf(z_cluster))

    # Runs up or down (trends / oscillation, excluding consecutive ties)
    ud_signs = []
    for i in range(1, k_pts):
        if plotted[i] > plotted[i - 1]:
            ud_signs.append(1)
        elif plotted[i] < plotted[i - 1]:
            ud_signs.append(-1)
    if len(ud_signs) < 2:
        runs_ud = 1
        exp_ud = 1.0
        p_trends = 1.0
        p_oscillation = 1.0
        longest_ud = len(ud_signs)
    else:
        runs_ud = 1 + sum(1 for i in range(1, len(ud_signs)) if ud_signs[i] != ud_signs[i - 1])
        longest_ud = 1
        cur = 1
        for i in range(1, len(ud_signs)):
            if ud_signs[i] == ud_signs[i - 1]:
                cur += 1
                longest_ud = max(longest_ud, cur)
            else:
                cur = 1
        n_eff = len(ud_signs) + 1
        exp_ud = (2.0 * n_eff - 1.0) / 3.0
        var_ud = (16.0 * n_eff - 29.0) / 90.0
        sd_ud = math.sqrt(max(var_ud, 1e-12))
        z_ud = (runs_ud - exp_ud) / sd_ud
        p_trends = float(stats.norm.cdf(z_ud))
        p_oscillation = float(stats.norm.sf(z_ud))

    return {
        "chart": "Run Chart",
        "variable": variable_name,
        "n_points": k_pts,
        "n_missing": n_missing,
        "median": med,
        "points": list(range(1, k_pts + 1)),
        "values": plotted.tolist(),
        "tests": {
            "runs_about_median": runs_about,
            "expected_runs_about_median": exp_runs_about,
            "longest_run_about_median": longest_run_about,
            "p_clustering": p_clustering,
            "p_mixture": p_mixture,
            "runs_up_or_down": runs_ud,
            "expected_runs_up_or_down": exp_ud,
            "longest_run_up_or_down": longest_ud,
            "p_trends": p_trends,
            "p_oscillation": p_oscillation,
        },
    }


def _exact_normal_two_sided_k(n: int, p_cov: float, conf: float) -> float:
    """Exact two-sided Normal tolerance factor k via Odeh-Owen integration."""
    df = n - 1
    alpha = 1.0 - conf
    z_p = float(stats.norm.ppf((1.0 + p_cov) / 2.0))
    # High-accuracy Howe initial guess, refined via root-finding on exact coverage integral
    r = math.sqrt(1.0 + 1.0 / n) * z_p
    chi2_crit = float(stats.chi2.ppf(alpha, df))

    def _conf_achieved(k: float) -> float:
        def integrand(z: float) -> float:
            # P(chi2_df >= df * R(z)^2 / k^2) where P(N(z/sqrt(n), 1) in [-k*s, k*s])
            # Standard exact formula: integrate_0^inf phi(z) * P(chi2_df >= df * r_z^2 / k^2) dz
            # Find r_z such that Phi(z/sqrt(n) + r_z) - Phi(z/sqrt(n) - r_z) = p_cov
            # Using fast bisection for r_z at given z
            lo, hi = 0.0, z_p + 6.0
            m_mean = z / math.sqrt(n)
            for _ in range(32):
                mid = 0.5 * (lo + hi)
                cov = stats.norm.cdf(m_mean + mid) - stats.norm.cdf(m_mean - mid)
                if cov < p_cov:
                    lo = mid
                else:
                    hi = mid
            r_z = 0.5 * (lo + hi)
            chi_thresh = df * (r_z**2) / (k**2)
            return float(stats.norm.pdf(z) * stats.chi2.sf(chi_thresh, df))

        val, _ = integrate.quad(integrand, -6.0, 6.0, epsabs=1e-7, epsrel=1e-6, limit=60)
        return val

    # Bisection around Howe estimate
    k_howe = r * math.sqrt(df / chi2_crit)
    lo, hi = k_howe * 0.85, k_howe * 1.25
    while _conf_achieved(lo) >= conf:
        lo *= 0.85
    while _conf_achieved(hi) < conf:
        hi *= 1.2
    for _ in range(28):
        mid = 0.5 * (lo + hi)
        if _conf_achieved(mid) < conf:
            lo = mid
        else:
            hi = mid
    return 0.5 * (lo + hi)


def tolerance_interval(
    values: Sequence[Any],
    variable_name: str,
    percent_in_population: float = 95.0,
    confidence: float = 0.95,
    side: Literal["two-sided", "lower", "upper"] = "two-sided",
) -> dict[str, Any]:
    """Minitab Normal (exact k-factor) & Nonparametric Tolerance Intervals."""
    if not (50.0 <= percent_in_population < 100.0):
        raise ValidationError("Percent in population must be in [50, 100).")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    arr, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=2, require_nonzero_variance=True)
    n = int(arr.size)
    p_cov = percent_in_population / 100.0
    mean = float(np.mean(arr))
    stdev = float(np.std(arr, ddof=1))

    if side == "two-sided":
        k_factor = _exact_normal_two_sided_k(n, p_cov, confidence)
        norm_low = mean - k_factor * stdev
        norm_high = mean + k_factor * stdev
    else:
        # Exact 1-sided tolerance factor via noncentral t: k = t_{conf, df, ncp=z_p*sqrt(n)} / sqrt(n)
        z_p = float(stats.norm.ppf(p_cov))
        ncp = z_p * math.sqrt(n)
        k_factor = float(stats.nct.ppf(confidence, n - 1, ncp)) / math.sqrt(n)
        norm_low = (mean - k_factor * stdev) if side == "lower" else None
        norm_high = (mean + k_factor * stdev) if side == "upper" else None

    # Nonparametric tolerance interval (order statistics)
    x_sorted = np.sort(arr)
    if side == "two-sided":
        # Choose symmetric indices (r, n - r + 1) maximizing coverage >= p_cov with confidence >= conf
        achieved_conf = 1.0 - float(stats.binom.cdf(n - 1, n, p_cov)) if n >= 2 else 0.0
        # P(at least 1 order diff >= p_cov) = 1 - P(Binom(n, p_cov) <= n - 2)? Actually P(X_(1)..X_(n) covers p) = 1 - n*p^(n-1) + (n-1)*p^n = I_{1-p}(2, n-1)
        # Exact: P(F(X_(s)) - F(X_(r)) >= p) = P(Binomial(n, p) <= s - r - 1)
        best_r = 0
        best_conf = 0.0
        for r in range(1, n // 2 + 1):
            s = n - r + 1
            c_val = float(stats.binom.cdf(s - r - 1, n, p_cov))
            if c_val >= confidence:
                best_r = r
                best_conf = c_val
        if best_r == 0:
            np_low, np_high = float(x_sorted[0]), float(x_sorted[-1])
            achieved_conf = float(stats.binom.cdf(n - 2, n, p_cov))
        else:
            np_low, np_high = float(x_sorted[best_r - 1]), float(x_sorted[n - best_r])
            achieved_conf = best_conf
    else:
        achieved_conf = 1.0 - (p_cov**n)
        np_low = float(x_sorted[0]) if side == "lower" else None
        np_high = float(x_sorted[-1]) if side == "upper" else None

    counts_h, bin_edges_h, _ = compute_pretty_histogram(arr)
    x_curve = np.linspace(float(bin_edges_h[0]), float(bin_edges_h[-1]), 80)
    bw = float(bin_edges_h[1] - bin_edges_h[0]) if bin_edges_h.size > 1 else 1.0
    y_curve = n * bw * stats.norm.pdf(x_curve, loc=mean, scale=stdev)

    return {
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "mean": mean,
        "stdev": stdev,
        "percent_in_population": percent_in_population,
        "confidence": confidence,
        "side": side,
        "normal_k_factor": k_factor,
        "normal_interval": [norm_low, norm_high],
        "nonparametric_interval": [np_low, np_high],
        "nonparametric_achieved_confidence": min(max(achieved_conf, 0.0), 1.0),
        "histogram": {
            "bin_edges": bin_edges_h.tolist(),
            "counts": counts_h.tolist(),
            "normal_curve_x": x_curve.tolist(),
            "normal_curve_y": y_curve.tolist(),
        },
    }


def acceptance_sampling_attributes(
    lot_size: int,
    sample_size: int,
    acceptance_number: int,
    aql_pct: float = 1.0,
    rql_pct: float = 5.0,
) -> dict[str, Any]:
    """Minitab Acceptance Sampling by Attributes (OC, AOQ, ATI curves via Binomial/Hypergeometric)."""
    if lot_size < 2 or sample_size < 1 or sample_size > lot_size:
        raise ValidationError("Require 1 <= sample_size <= lot_size and lot_size >= 2.")
    if acceptance_number < 0 or acceptance_number >= sample_size:
        raise ValidationError("Acceptance number c must satisfy 0 <= c < sample_size.")
    if not (0.0 < aql_pct < rql_pct < 100.0):
        raise ValidationError("Require 0 < AQL% < RQL% < 100.")

    def _eval(p_frac: float) -> tuple[float, float, float]:
        pa = float(stats.binom.cdf(acceptance_number, sample_size, p_frac))
        aoq = pa * p_frac * (lot_size - sample_size) / lot_size
        ati = sample_size + (1.0 - pa) * (lot_size - sample_size)
        return pa, aoq * 100.0, ati

    pa_aql, aoq_aql, ati_aql = _eval(aql_pct / 100.0)
    pa_rql, aoq_rql, ati_rql = _eval(rql_pct / 100.0)

    p_grid = np.linspace(0.0, min(0.5, max(0.15, (rql_pct / 100.0) * 2.0)), 60)
    oc_curve = []
    for pf in p_grid:
        pa, aoq, ati = _eval(float(pf))
        oc_curve.append({"pct_defective": float(pf * 100.0), "pa": pa, "aoq_pct": aoq, "ati": ati})

    aoql_pct = max(pt["aoq_pct"] for pt in oc_curve)

    return {
        "lot_size": lot_size,
        "sample_size": sample_size,
        "acceptance_number": acceptance_number,
        "aql_pct": aql_pct,
        "rql_pct": rql_pct,
        "producers_risk_alpha": 1.0 - pa_aql,
        "consumers_risk_beta": pa_rql,
        "pa_at_aql": pa_aql,
        "pa_at_rql": pa_rql,
        "aoql_pct": aoql_pct,
        "ati_at_aql": ati_aql,
        "ati_at_rql": ati_rql,
        "aoq_at_aql": aoq_aql,
        "aoq_at_rql": aoq_rql,
        "oc_curve": oc_curve,
    }


def rare_event_chart(
    values: Sequence[Any],
    variable_name: str,
    chart_kind: Literal["G", "T"] = "G",
    historical_param: float | None = None,
) -> dict[str, Any]:
    """Rare Event Charts: G Chart (Geometric opportunities) & T Chart (Exponential time-between)."""
    arr, rows, n_missing = parse_numeric_rows(values, column_label=variable_name, min_valid=2)
    if historical_param is not None and historical_param <= 0.0:
        raise ValidationError("Historical parameter must be > 0.")
    if chart_kind == "G":
        if np.any(arr < 0) or not np.all(np.isclose(arr, np.round(arr), atol=1e-9)):
            raise ValidationError("G Chart requires non-negative integer counts between rare events.")
        g_bar = float(historical_param) if historical_param is not None else float(np.mean(arr))
        if g_bar <= 0.0:
            raise ValidationError("Mean count in G Chart must be > 0.")
        p_hat = 1.0 / (g_bar + 1.0)
        cl = float(stats.geom.ppf(0.5, p_hat) - 1)
        ucl = float(stats.geom.ppf(0.99865, p_hat) - 1)
        lcl = float(max(0, stats.geom.ppf(0.00135, p_hat) - 1))
        vals = arr.tolist()
    else:
        if np.any(arr <= 0):
            raise ValidationError("T Chart requires strictly positive times (> 0) between events.")
        y = arr ** (1.0 / 3.6)
        y_bar = float(historical_param ** (1.0 / 3.6)) if historical_param is not None else float(np.mean(y))
        mr = consecutive_moving_ranges(y, rows, 2)
        mr = mr[~np.isnan(mr)]
        if mr.size == 0:
            raise ValidationError("No moving ranges can be formed: adjacent rows are missing.")
        sig_y = float(np.mean(mr)) / d2(2)
        if sig_y <= 0.0:
            raise ValidationError("Transformed moving range is 0 in T Chart.")
        cl = y_bar**3.6
        ucl = (y_bar + 3.0 * sig_y) ** 3.6
        lcl = max(0.0, y_bar - 3.0 * sig_y) ** 3.6
        vals = arr.tolist()

    violations = [
        {"index": i, "point": i + 1, "tests": [1], "descriptions": ["Outside rare-event control limits"]}
        for i, v in enumerate(vals)
        if v > ucl or v < lcl
    ]
    return {
        "chart_type": f"{chart_kind} (Rare Event)",
        "variable": variable_name,
        "n": int(arr.size),
        "n_missing": n_missing,
        "points": list(range(1, int(arr.size) + 1)),
        "values": vals,
        "cl": cl,
        "ucl": ucl,
        "lcl": lcl,
        "violations": violations,
    }


def laney_attribute_chart(
    counts: Sequence[Any],
    variable_name: str,
    chart_kind: Literal["Laney-P", "Laney-U"],
    sample_size: int | None = None,
    sample_sizes_col: Sequence[Any] | None = None,
    historical_param: float | None = None,
    enabled_tests: Sequence[int] = (1, 2, 3, 4),
    nelson_k: dict[int, float] | None = None,
) -> dict[str, Any]:
    """Laney P' and Laney U' control charts accounting for over/under-dispersion (Laney 2002)."""
    if sample_sizes_col is not None:
        if len(counts) != len(sample_sizes_col):
            raise ValidationError("Counts and sample sizes columns must have equal length.")
        c_list, n_list = [], []
        n_missing = 0
        for rc, rn in zip(counts, sample_sizes_col):
            if is_missing(rc) or is_missing(rn):
                n_missing += 1
                continue
            c_list.append(float(rc))
            n_list.append(float(rn))
        c_arr = np.asarray(c_list, dtype=np.float64)
        n_arr = np.asarray(n_list, dtype=np.float64)
    else:
        if sample_size is None or sample_size < 1:
            raise ValidationError("Provide sample_size >= 1 or a subgroup size column.")
        c_arr, n_missing = parse_numeric_series(counts, column_label=variable_name, min_valid=3)
        n_arr = np.full(c_arr.size, float(sample_size), dtype=np.float64)

    if c_arr.size < 3:
        raise ValidationError("Laney chart requires at least 3 valid subgroups.")
    if np.any(c_arr < 0) or np.any(n_arr <= 0):
        raise ValidationError("Counts must be >= 0 and sample sizes > 0.")

    if chart_kind == "Laney-P":
        if np.any(c_arr > n_arr):
            raise ValidationError("Defectives cannot exceed sample size.")
        center = float(historical_param) if historical_param is not None else float(np.sum(c_arr) / np.sum(n_arr))
        if center <= 0.0 or center >= 1.0:
            raise ValidationError("Average proportion must be strictly in (0, 1).")
        plotted = c_arr / n_arr
        sig_i = np.sqrt(center * (1.0 - center) / n_arr)
    else:
        center = float(historical_param) if historical_param is not None else float(np.sum(c_arr) / np.sum(n_arr))
        if center <= 0.0:
            raise ValidationError("Average defects per unit must be > 0.")
        plotted = c_arr / n_arr
        sig_i = np.sqrt(center / n_arr)

    z_i = (plotted - center) / sig_i
    sigma_z = float(np.mean(np.abs(np.diff(z_i)))) / d2(2)
    if sigma_z <= 0.0:
        raise ValidationError("Estimated dispersion sigma_z is 0.")

    ucl = [
        min(1.0, center + 3.0 * float(s) * sigma_z) if chart_kind == "Laney-P" else center + 3.0 * float(s) * sigma_z
        for s in sig_i
    ]
    lcl = [max(0.0, center - 3.0 * float(s) * sigma_z) for s in sig_i]

    from stat_engine.spc.charts import evaluate_nelson_rules

    eff_sigmas = [float(s) * sigma_z for s in sig_i]
    attr_tests = [int(t) for t in enabled_tests if int(t) in (1, 2, 3, 4)]
    violations = evaluate_nelson_rules(plotted.tolist(), center, eff_sigmas, attr_tests, nelson_k=nelson_k)

    return {
        "chart_type": chart_kind,
        "variable": variable_name,
        "n_points": int(plotted.size),
        "n_missing": n_missing,
        "sigma_z": sigma_z,
        "points": list(range(1, int(plotted.size) + 1)),
        "values": plotted.tolist(),
        "cl": center,
        "ucl": ucl,
        "lcl": lcl,
        "violations": violations,
    }
