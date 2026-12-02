"""Basic Statistics extras matching Minitab Stat > Basic Statistics submenu."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.histogram import build_single_sample_plot_data
from stat_engine.core.validation import (
    ValidationError,
    is_missing,
    parse_numeric_series,
    resolve_two_sample_inputs,
)

Alternative = Literal["two-sided", "less", "greater"]


def one_sample_z(
    values: Sequence[Any],
    variable_name: str,
    known_sigma: float,
    hypothesized_mean: float = 0.0,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    include_plots: bool = False,
) -> dict[str, Any]:
    """Minitab 1-Sample Z test with known population standard deviation."""
    if known_sigma <= 0.0:
        raise ValidationError("Known standard deviation sigma must be > 0.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    arr, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=1)
    n = int(arr.size)
    mean = float(np.mean(arr))
    se_mean = known_sigma / math.sqrt(n)
    z_val = (mean - hypothesized_mean) / se_mean

    if alternative == "two-sided":
        p_val = float(2.0 * stats.norm.sf(abs(z_val)))
        z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
        ci_low, ci_high = mean - z_crit * se_mean, mean + z_crit * se_mean
    elif alternative == "greater":
        p_val = float(stats.norm.sf(z_val))
        z_crit = float(stats.norm.ppf(confidence))
        ci_low, ci_high = mean - z_crit * se_mean, None
    else:
        p_val = float(stats.norm.cdf(z_val))
        z_crit = float(stats.norm.ppf(confidence))
        ci_low, ci_high = None, mean + z_crit * se_mean

    res: dict[str, Any] = {
        "test": "1-Sample Z",
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "known_sigma": known_sigma,
        "hypothesized_mean": hypothesized_mean,
        "alternative": alternative,
        "confidence": confidence,
        "mean": mean,
        "se_mean": se_mean,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "z_value": float(z_val),
        "p_value": p_val,
    }
    if include_plots:
        res["plot_data"] = build_single_sample_plot_data(
            arr, variable_name, reference_value=hypothesized_mean
        )
    return res


def poisson_rate_1sample(
    occurrences: int,
    length_of_observation: float,
    hypothesized_rate: float = 1.0,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    method: Literal["exact", "normal"] = "exact",
) -> dict[str, Any]:
    """Minitab 1-Sample Poisson Rate exact or normal-approx test and CI."""
    if occurrences < 0 or length_of_observation <= 0 or hypothesized_rate <= 0:
        raise ValidationError("Occurrences must be >= 0, observation length > 0, and hypothesized rate > 0.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    rate = occurrences / length_of_observation
    alpha = 1.0 - confidence

    if method == "normal":
        se_r = math.sqrt(rate / length_of_observation)
        if alternative == "greater":
            z_crit = float(stats.norm.ppf(confidence))
            ci_low: float | None = max(0.0, rate - z_crit * se_r)
            ci_high: float | None = None
        elif alternative == "less":
            z_crit = float(stats.norm.ppf(confidence))
            ci_low = 0.0
            ci_high = rate + z_crit * se_r
        else:
            z_crit = float(stats.norm.ppf(1.0 - alpha / 2.0))
            ci_low = max(0.0, rate - z_crit * se_r)
            ci_high = rate + z_crit * se_r
        se_h0 = math.sqrt(hypothesized_rate / length_of_observation)
        z_stat = (rate - hypothesized_rate) / se_h0
        if alternative == "less":
            p_val = float(stats.norm.cdf(z_stat))
        elif alternative == "greater":
            p_val = float(stats.norm.sf(z_stat))
        else:
            p_val = float(2.0 * stats.norm.sf(abs(z_stat)))
    else:
        if alternative == "greater":
            ci_low = (
                0.5 * float(stats.chi2.ppf(alpha, 2 * occurrences)) / length_of_observation
                if occurrences > 0
                else 0.0
            )
            ci_high = None
        elif alternative == "less":
            ci_low = 0.0
            ci_high = 0.5 * float(stats.chi2.ppf(1.0 - alpha, 2 * (occurrences + 1))) / length_of_observation
        else:
            ci_low = (
                0.5 * float(stats.chi2.ppf(alpha / 2.0, 2 * occurrences)) / length_of_observation
                if occurrences > 0
                else 0.0
            )
            ci_high = (
                0.5 * float(stats.chi2.ppf(1.0 - alpha / 2.0, 2 * (occurrences + 1))) / length_of_observation
            )

        expected = hypothesized_rate * length_of_observation
        # Exact Poisson test against expected = hypothesized_rate * T
        if alternative == "less":
            p_val = float(stats.poisson.cdf(occurrences, expected))
        elif alternative == "greater":
            p_val = float(stats.poisson.sf(occurrences - 1, expected))
        else:
            # Exact two-sided central / mid-minlike approach (2 * min tail, capped at 1)
            p_low = float(stats.poisson.cdf(occurrences, expected))
            p_high = float(stats.poisson.sf(occurrences - 1, expected))
            p_val = min(1.0, 2.0 * min(p_low, p_high))

    return {
        "test": "1-Sample Poisson Rate (Normal Approx)" if method == "normal" else "1-Sample Poisson Rate (Exact)",
        "method": method,
        "occurrences": occurrences,
        "n_obs": length_of_observation,
        "sample_rate": rate,
        "hypothesized_rate": hypothesized_rate,
        "alternative": alternative,
        "confidence": confidence,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "p_value": p_val,
    }


def poisson_rate_2sample(
    occ1: int,
    len1: float,
    occ2: int,
    len2: float,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    method: Literal["exact", "normal"] = "exact",
) -> dict[str, Any]:
    """Minitab 2-Sample Poisson Rate exact conditional binomial or normal-approx test."""
    if occ1 < 0 or occ2 < 0 or len1 <= 0 or len2 <= 0:
        raise ValidationError("Occurrences must be >= 0 and observation lengths > 0.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    r1 = occ1 / len1
    r2 = occ2 / len2
    diff = r1 - r2
    se_diff = math.sqrt(r1 / len1 + r2 / len2)
    alpha = 1.0 - confidence
    if alternative == "greater":
        z_crit = float(stats.norm.ppf(confidence))
        ci_low: float | None = diff - z_crit * se_diff
        ci_high: float | None = None
    elif alternative == "less":
        z_crit = float(stats.norm.ppf(confidence))
        ci_low = None
        ci_high = diff + z_crit * se_diff
    else:
        z_crit = float(stats.norm.ppf(1.0 - alpha / 2.0))
        ci_low, ci_high = diff - z_crit * se_diff, diff + z_crit * se_diff

    total_occ = occ1 + occ2
    if method == "normal":
        r_pool = total_occ / (len1 + len2)
        se_pool = math.sqrt(r_pool * (1.0 / len1 + 1.0 / len2))
        if se_pool <= 0.0:
            p_val = 1.0
        else:
            z_stat = diff / se_pool
            if alternative == "less":
                p_val = float(stats.norm.cdf(z_stat))
            elif alternative == "greater":
                p_val = float(stats.norm.sf(z_stat))
            else:
                p_val = float(2.0 * stats.norm.sf(abs(z_stat)))
    else:
        if total_occ == 0:
            p_val = 1.0
        else:
            p0 = len1 / (len1 + len2)
            p_val = float(stats.binomtest(occ1, total_occ, p=p0, alternative=alternative).pvalue)

    return {
        "test": "2-Sample Poisson Rate (Normal Approx)" if method == "normal" else "2-Sample Poisson Rate (Exact)",
        "method": method,
        "alternative": alternative,
        "sample1": {"occurrences": occ1, "length": len1, "rate": r1},
        "sample2": {"occurrences": occ2, "length": len2, "rate": r2},
        "difference": diff,
        "confidence": confidence,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "p_value": p_val,
    }


def variance_test_1sample(
    values: Sequence[Any],
    variable_name: str,
    hypothesized_stdev: float,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    include_plots: bool = False,
) -> dict[str, Any]:
    """Minitab 1-Variance Chi-Square (Normal) and Bonett (Any Continuous) tests & CIs."""
    if hypothesized_stdev <= 0.0:
        raise ValidationError("Hypothesized standard deviation must be > 0.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    arr, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=2, require_nonzero_variance=True)
    n = int(arr.size)
    df = n - 1
    s = float(np.std(arr, ddof=1))
    var = s * s
    chi2_stat = df * var / (hypothesized_stdev**2)

    alpha = 1.0 - confidence
    if alternative == "greater":
        ci_low: float | None = s * math.sqrt(df / float(stats.chi2.ppf(1.0 - alpha, df)))
        ci_high: float | None = None
        p_val = float(stats.chi2.sf(chi2_stat, df))
    elif alternative == "less":
        ci_low = 0.0
        ci_high = s * math.sqrt(df / float(stats.chi2.ppf(alpha, df)))
        p_val = float(stats.chi2.cdf(chi2_stat, df))
    else:
        ci_low = s * math.sqrt(df / float(stats.chi2.ppf(1.0 - alpha / 2.0, df)))
        ci_high = s * math.sqrt(df / float(stats.chi2.ppf(alpha / 2.0, df)))
        p_val = min(1.0, 2.0 * min(float(stats.chi2.cdf(chi2_stat, df)), float(stats.chi2.sf(chi2_stat, df))))

    # Bonett (2006) distribution-free test & CI for 1-Sample Standard Deviation
    se_bonett_test = _bonett_se_log_var(arr, 0.0)
    log_ratio = math.log(var / (hypothesized_stdev**2))
    z_bonett = log_ratio / se_bonett_test if se_bonett_test > 0.0 else 0.0
    if alternative == "greater":
        z_crit_b = float(stats.norm.ppf(confidence))
        se_b_ci = _bonett_se_log_var(arr, z_crit_b)
        bonett_ci_low: float | None = s * math.exp(-0.5 * z_crit_b * se_b_ci)
        bonett_ci_high: float | None = None
        p_bonett = float(stats.norm.sf(z_bonett))
    elif alternative == "less":
        z_crit_b = float(stats.norm.ppf(confidence))
        se_b_ci = _bonett_se_log_var(arr, z_crit_b)
        bonett_ci_low = 0.0
        bonett_ci_high = s * math.exp(0.5 * z_crit_b * se_b_ci)
        p_bonett = float(stats.norm.cdf(z_bonett))
    else:
        z_crit_b = float(stats.norm.ppf(1.0 - alpha / 2.0))
        se_b_ci = _bonett_se_log_var(arr, z_crit_b)
        bonett_ci_low = s * math.exp(-0.5 * z_crit_b * se_b_ci)
        bonett_ci_high = s * math.exp(0.5 * z_crit_b * se_b_ci)
        p_bonett = float(2.0 * stats.norm.sf(abs(z_bonett)))

    res: dict[str, Any] = {
        "test": "1-Variance (Bonett & Chi-Square)",
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "stdev": s,
        "variance": var,
        "hypothesized_stdev": hypothesized_stdev,
        "alternative": alternative,
        "confidence": confidence,
        "ci_stdev_low": ci_low,
        "ci_stdev_high": ci_high,
        "chi2_stat": float(chi2_stat),
        "df": df,
        "p_value": p_val,
        "bonett_stat": float(z_bonett),
        "bonett_p_value": p_bonett,
        "bonett_ci_low": float(bonett_ci_low) if bonett_ci_low is not None else None,
        "bonett_ci_high": float(bonett_ci_high) if bonett_ci_high is not None else None,
    }
    if include_plots:
        res["plot_data"] = build_single_sample_plot_data(arr, variable_name)
    return res


def _bonett_se_log_var(arr: np.ndarray, z_adj: float) -> float:
    """Bonett (2006) / Minitab distribution-free SE(ln(s^2)) using trimmed-mean kurtosis."""
    n = int(arr.size)
    if n > 4:
        trim_prop = min(0.25, 1.0 / (2.0 * math.sqrt(n - 4)))
        m_trim = float(stats.trim_mean(arr, trim_prop))
    else:
        m_trim = float(np.median(arr))
    ss_mean = float(np.sum((arr - float(np.mean(arr))) ** 2))
    if ss_mean <= 0.0:
        return 1.0 / math.sqrt(max(1, n - 1))
    gamma4 = (n * float(np.sum((arr - m_trim) ** 4))) / (ss_mean ** 2)
    c_adj = n / max(1.0, n - z_adj)
    inner = c_adj * (gamma4 - (n - 3) / n) / max(1, n - 1)
    # Fallback floor keeps SE strictly positive even on extreme discrete bimodal samples
    se_sq = max(inner, 2.0 / max(1, n - 1) * 0.25)
    return math.sqrt(se_sq)


def variance_test_2sample(
    sample1: Sequence[Any],
    sample2: Sequence[Any],
    label1: str = "Sample 1",
    label2: str = "Sample 2",
    confidence: float = 0.95,
    alternative: Alternative = "two-sided",
    stacked: bool = False,
) -> dict[str, Any]:
    """Minitab 2-Variances test (Bonett + Levene + Classical F-test)."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    if stacked:
        from stat_engine.core.validation import parse_grouped_series
        groups, m_rows = parse_grouped_series(
            sample1, sample2, val_label=label1, grp_label=label2, min_per_group=2
        )
        if len(groups) != 2:
            raise ValidationError(f"Stacked 2-Variances requires exactly 2 distinct groups in '{label2}' (found {len(groups)}).")
        items = list(groups.items())
        (g1, a1), (g2, a2) = items[0], items[1]
        for g_name, arr_g in ((g1, a1), (g2, a2)):
            if float(np.std(arr_g, ddof=1)) == 0.0:
                raise ValidationError(f"Group '{g_name}' has zero variance.")
        label1, label2, m1, m2 = str(g1), str(g2), m_rows, 0
    else:
        a1, m1, label1, a2, m2, label2 = resolve_two_sample_inputs(
            sample1,
            sample2,
            label1=label1,
            label2=label2,
            min_valid=2,
            require_nonzero_variance=True,
        )
    n1, n2 = int(a1.size), int(a2.size)
    s1, s2 = float(np.std(a1, ddof=1)), float(np.std(a2, ddof=1))
    ratio_sd = s1 / s2
    ratio_var = (s1**2) / (s2**2)

    alpha = 1.0 - confidence
    if alternative == "greater":
        ci_sd_low: float | None = ratio_sd / math.sqrt(float(stats.f.ppf(1.0 - alpha, n1 - 1, n2 - 1)))
        ci_sd_high: float | None = None
        p_f = float(stats.f.sf(ratio_var, n1 - 1, n2 - 1))
    elif alternative == "less":
        ci_sd_low = 0.0
        ci_sd_high = ratio_sd / math.sqrt(float(stats.f.ppf(alpha, n1 - 1, n2 - 1)))
        p_f = float(stats.f.cdf(ratio_var, n1 - 1, n2 - 1))
    else:
        f_low = float(stats.f.ppf(alpha / 2.0, n1 - 1, n2 - 1))
        f_high = float(stats.f.ppf(1.0 - alpha / 2.0, n1 - 1, n2 - 1))
        ci_sd_low = ratio_sd / math.sqrt(f_high)
        ci_sd_high = ratio_sd / math.sqrt(f_low)
        p_f = min(1.0, 2.0 * min(float(stats.f.cdf(ratio_var, n1 - 1, n2 - 1)), float(stats.f.sf(ratio_var, n1 - 1, n2 - 1))))

    lev_stat, p_lev = stats.levene(a1, a2, center="median")

    # Bonett (2006) distribution-free test & CI for StDev1 / StDev2
    se_b1_test = _bonett_se_log_var(a1, 0.0)
    se_b2_test = _bonett_se_log_var(a2, 0.0)
    se_diff_test = math.sqrt(se_b1_test**2 + se_b2_test**2)
    z_bonett = math.log(ratio_var) / se_diff_test if se_diff_test > 0.0 else 0.0
    if alternative == "greater":
        z_crit = float(stats.norm.ppf(confidence))
        p_bonett = float(stats.norm.sf(z_bonett))
        half_log = z_crit * math.sqrt(_bonett_se_log_var(a1, z_crit) ** 2 + _bonett_se_log_var(a2, z_crit) ** 2)
        bonett_ci_low: float | None = ratio_sd * math.exp(-0.5 * half_log)
        bonett_ci_high: float | None = None
    elif alternative == "less":
        z_crit = float(stats.norm.ppf(confidence))
        p_bonett = float(stats.norm.cdf(z_bonett))
        half_log = z_crit * math.sqrt(_bonett_se_log_var(a1, z_crit) ** 2 + _bonett_se_log_var(a2, z_crit) ** 2)
        bonett_ci_low = 0.0
        bonett_ci_high = ratio_sd * math.exp(0.5 * half_log)
    else:
        z_crit = float(stats.norm.ppf(1.0 - alpha / 2.0))
        p_bonett = float(2.0 * stats.norm.sf(abs(z_bonett)))
        half_log = z_crit * math.sqrt(_bonett_se_log_var(a1, z_crit) ** 2 + _bonett_se_log_var(a2, z_crit) ** 2)
        bonett_ci_low = ratio_sd * math.exp(-0.5 * half_log)
        bonett_ci_high = ratio_sd * math.exp(0.5 * half_log)

    return {
        "test": "2-Variances",
        "alternative": alternative,
        "samples": [
            {"label": label1, "n": n1, "n_missing": m1, "stdev": s1, "variance": s1**2},
            {"label": label2, "n": n2, "n_missing": m2, "stdev": s2, "variance": s2**2},
        ],
        "ratio_stdev": ratio_sd,
        "ratio_variance": ratio_var,
        "confidence": confidence,
        "ci_ratio_stdev_low": ci_sd_low,
        "ci_ratio_stdev_high": ci_sd_high,
        "bonett_stat": float(z_bonett),
        "bonett_p_value": p_bonett,
        "bonett_ci_low": float(bonett_ci_low) if bonett_ci_low is not None else None,
        "bonett_ci_high": float(bonett_ci_high) if bonett_ci_high is not None else None,
        "f_stat": ratio_var,
        "f_p_value": p_f,
        "levene_stat": float(lev_stat),
        "levene_p_value": float(p_lev),
    }


def correlation_analysis(
    columns: Sequence[Sequence[Any]],
    labels: Sequence[str],
    method: Literal["pearson", "spearman", "covariance"] = "pearson",
    missing_mode: Literal["listwise", "pairwise"] = "listwise",
) -> dict[str, Any]:
    """Pairwise correlation or covariance matrix with exact P-values."""
    if len(columns) < 2:
        raise ValidationError("Select at least 2 numeric columns for Correlation / Covariance.")
    n_raw = len(columns[0])
    if any(len(c) != n_raw for c in columns):
        raise ValidationError("All columns must have equal length.")

    k = len(labels)
    pairs = []
    corr_mat = np.eye(k, dtype=np.float64)
    p_mat = np.zeros((k, k), dtype=np.float64)
    cov_mat = np.zeros((k, k), dtype=np.float64)
    n_mat = np.zeros((k, k), dtype=int)

    if missing_mode == "pairwise" and method != "covariance":
        # Parse each column independently then pair non-missing indices per (i, j)
        parsed_cols: list[list[float | None]] = []
        for idx_c, col in enumerate(columns):
            col_nums: list[float | None] = []
            for r_idx, v in enumerate(col):
                if is_missing(v):
                    col_nums.append(None)
                else:
                    try:
                        fv = float(v)
                    except (TypeError, ValueError) as exc:
                        raise ValidationError(f"Column '{labels[idx_c]}' row {r_idx + 1} is non-numeric.") from exc
                    if not math.isfinite(fv):
                        raise ValidationError(f"Column '{labels[idx_c]}' row {r_idx + 1} is non-finite.")
                    col_nums.append(fv)
            parsed_cols.append(col_nums)
        for i in range(k):
            vals_i = [x for x in parsed_cols[i] if x is not None]
            n_mat[i, i] = len(vals_i)
            cov_mat[i, i] = float(np.var(vals_i, ddof=1)) if len(vals_i) >= 2 else 0.0
        for i in range(k):
            for j in range(i + 1, k):
                pts = [(a, b) for a, b in zip(parsed_cols[i], parsed_cols[j]) if a is not None and b is not None]
                if len(pts) < 3:
                    raise ValidationError(f"Pair ({labels[i]}, {labels[j]}) requires at least 3 complete pairs; found {len(pts)}.")
                ai = np.array([pt[0] for pt in pts], dtype=np.float64)
                aj = np.array([pt[1] for pt in pts], dtype=np.float64)
                if np.ptp(ai) == 0 or np.ptp(aj) == 0:
                    raise ValidationError(f"Column '{labels[i]}' or '{labels[j]}' has zero variance.")
                r_val, p_val = stats.pearsonr(ai, aj) if method == "pearson" else stats.spearmanr(ai, aj)
                cov_ij = float(np.cov(ai, aj, ddof=1)[0, 1])
                corr_mat[i, j] = corr_mat[j, i] = float(r_val)
                p_mat[i, j] = p_mat[j, i] = float(p_val)
                cov_mat[i, j] = cov_mat[j, i] = cov_ij
                n_mat[i, j] = n_mat[j, i] = len(pts)
                pairs.append(
                    {
                        "var1": labels[i],
                        "var2": labels[j],
                        "n": len(pts),
                        "r": cov_ij if method == "covariance" else float(r_val),
                        "pearson_r": float(r_val),
                        "covariance": cov_ij,
                        "p_value": float(p_val),
                    }
                )
        n = int(min(int(n_mat[i, j]) for i in range(k) for j in range(i + 1, k)))
        n_missing = max(0, int(n_raw) - n)
    else:
        rows: list[list[float]] = []
        n_missing = 0
        for r in range(n_raw):
            raw_row = [c[r] for c in columns]
            if any(is_missing(v) for v in raw_row):
                n_missing += 1
                continue
            try:
                nums = [float(v) for v in raw_row]
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Row {r+1} contains non-numeric value.") from exc
            if not all(math.isfinite(x) for x in nums):
                raise ValidationError(f"Row {r+1} contains non-finite value.")
            rows.append(nums)

        n = len(rows)
        if n < 3:
            raise ValidationError(f"Correlation / Covariance requires at least 3 complete rows; found {n}.")

        mat = np.asarray(rows, dtype=np.float64)
        cov_mat = np.cov(mat, rowvar=False, ddof=1)
        n_mat[:, :] = n
        for i in range(k):
            for j in range(i + 1, k):
                if np.ptp(mat[:, i]) == 0 or np.ptp(mat[:, j]) == 0:
                    raise ValidationError(f"Column '{labels[i]}' or '{labels[j]}' has zero variance.")
                if method == "spearman":
                    r_val, p_val = stats.spearmanr(mat[:, i], mat[:, j])
                else:
                    r_val, p_val = stats.pearsonr(mat[:, i], mat[:, j])
                cov_ij = float(cov_mat[i, j])
                corr_mat[i, j] = corr_mat[j, i] = float(r_val)
                p_mat[i, j] = p_mat[j, i] = float(p_val)
                pairs.append(
                    {
                        "var1": labels[i],
                        "var2": labels[j],
                        "n": n,
                        "r": cov_ij if method == "covariance" else float(r_val),
                        "pearson_r": float(r_val),
                        "covariance": cov_ij,
                        "p_value": float(p_val),
                    }
                )

    return {
        "method": method,
        "missing_mode": missing_mode,
        "n": n,
        "n_missing": n_missing,
        "labels": list(labels),
        "pairs": pairs,
        "matrix": cov_mat.tolist() if method == "covariance" else corr_mat.tolist(),
        "cov_matrix": cov_mat.tolist(),
        "p_matrix": p_mat.tolist(),
        "n_matrix": n_mat.tolist(),
    }


def grubbs_outlier_test(
    values: Sequence[Any],
    variable_name: str,
    alpha: float = 0.05,
    alternative: Literal["two-sided", "min", "max"] = "two-sided",
) -> dict[str, Any]:
    """Minitab Grubbs' Outlier Test (two-sided, min-only, or max-only)."""
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")
    arr, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=3, require_nonzero_variance=True)
    n = int(arr.size)
    mean = float(np.mean(arr))
    stdev = float(np.std(arr, ddof=1))

    if alternative == "min":
        max_idx = int(np.argmin(arr))
        outlier_val = float(arr[max_idx])
        g_stat = float((mean - outlier_val) / stdev)
        t_crit = float(stats.t.ppf(1.0 - alpha / float(n), n - 2))
        n_sides = 1.0
    elif alternative == "max":
        max_idx = int(np.argmax(arr))
        outlier_val = float(arr[max_idx])
        g_stat = float((outlier_val - mean) / stdev)
        t_crit = float(stats.t.ppf(1.0 - alpha / float(n), n - 2))
        n_sides = 1.0
    else:
        abs_devs = np.abs(arr - mean)
        max_idx = int(np.argmax(abs_devs))
        outlier_val = float(arr[max_idx])
        g_stat = float(abs_devs[max_idx] / stdev)
        t_crit = float(stats.t.ppf(1.0 - alpha / (2.0 * n), n - 2))
        n_sides = 2.0

    g_crit = ((n - 1) / math.sqrt(n)) * math.sqrt((t_crit**2) / (n - 2 + t_crit**2))

    # Invert G to t^2: G^2 * n / (n-1)^2 = t^2 / (n - 2 + t^2)
    if g_stat <= 0.0:
        p_val = 1.0
    else:
        q = (g_stat**2) * n / ((n - 1) ** 2)
        if q >= 1.0:
            p_val = 0.0
        else:
            t_val = math.sqrt((n - 2) * q / (1.0 - q))
            p_val = min(1.0, n_sides * n * float(stats.t.sf(t_val, n - 2)))

    return {
        "test": "Grubbs' Outlier Test",
        "variable": variable_name,
        "alternative": alternative,
        "n": n,
        "n_missing": n_missing,
        "mean": mean,
        "stdev": stdev,
        "minimum": float(np.min(arr)),
        "maximum": float(np.max(arr)),
        "alpha": alpha,
        "suspected_row": max_idx + 1,
        "suspected_value": outlier_val,
        "g_stat": g_stat,
        "g_critical": g_crit,
        "p_value": p_val,
        "is_outlier": p_val < alpha,
    }


def poisson_goodness_of_fit(
    values: Sequence[Any],
    variable_name: str,
) -> dict[str, Any]:
    """Minitab Chi-Square Goodness-of-Fit test for Poisson count data."""
    arr, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=5)
    if np.any(arr < 0) or not np.all(np.isclose(arr, np.round(arr), atol=1e-9)):
        raise ValidationError("Poisson Goodness-of-Fit requires non-negative integer counts.")
    counts = np.round(arr).astype(int)
    n = int(counts.size)
    lam = float(np.mean(counts))
    if lam <= 0.0:
        raise ValidationError("Mean count must be > 0 for Poisson Goodness-of-Fit.")

    max_k = int(np.max(counts))
    # Group tail bins so expected counts are >= 1 (or >= 5 where possible)
    raw_rows = []
    for k in range(max_k + 1):
        obs_k = int(np.sum(counts == k))
        exp_k = n * float(stats.poisson.pmf(k, lam))
        raw_rows.append({"k": str(k), "obs": obs_k, "exp": exp_k})
    tail_exp = n * float(stats.poisson.sf(max_k, lam))
    if tail_exp > 1e-6:
        raw_rows[-1]["k"] = f">={max_k}"
        raw_rows[-1]["exp"] += tail_exp

    # Combine low-expected bins (< 2.0) from tail inward
    bins = list(raw_rows)
    while len(bins) > 2 and bins[-1]["exp"] < 2.0:
        last = bins.pop()
        bins[-1]["obs"] += last["obs"]
        bins[-1]["exp"] += last["exp"]
        bins[-1]["k"] = f">={bins[-1]['k'].replace('>=', '')}"

    if len(bins) < 3:
        raise ValidationError("Insufficient distinct count bins (need >= 3 bins after grouping) for Poisson Chi-Square test.")

    chi2_stat = sum(((b["obs"] - b["exp"]) ** 2) / b["exp"] for b in bins if b["exp"] > 0)
    df = len(bins) - 2  # 1 estimated parameter (lambda)
    p_val = float(stats.chi2.sf(chi2_stat, df))

    return {
        "test": "Poisson Goodness-of-Fit",
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "mean_lambda": lam,
        "chi2_stat": float(chi2_stat),
        "df": df,
        "p_value": p_val,
        "bins": bins,
    }
