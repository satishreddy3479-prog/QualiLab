"""Basic Statistics extras matching Minitab Stat > Basic Statistics submenu."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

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

    return {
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


def poisson_rate_1sample(
    occurrences: int,
    length_of_observation: float,
    hypothesized_rate: float = 1.0,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab 1-Sample Poisson Rate exact test and exact Chi-Square CI."""
    if occurrences < 0 or length_of_observation <= 0 or hypothesized_rate <= 0:
        raise ValidationError("Occurrences must be >= 0, observation length > 0, and hypothesized rate > 0.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    rate = occurrences / length_of_observation
    alpha = 1.0 - confidence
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
        "test": "1-Sample Poisson Rate (Exact)",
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
) -> dict[str, Any]:
    """Minitab 2-Sample Poisson Rate exact conditional binomial test (Lehmann)."""
    if occ1 < 0 or occ2 < 0 or len1 <= 0 or len2 <= 0:
        raise ValidationError("Occurrences must be >= 0 and observation lengths > 0.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    r1 = occ1 / len1
    r2 = occ2 / len2
    diff = r1 - r2
    se_diff = math.sqrt(r1 / len1 + r2 / len2)
    z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
    ci_low, ci_high = diff - z_crit * se_diff, diff + z_crit * se_diff

    total_occ = occ1 + occ2
    if total_occ == 0:
        p_val = 1.0
    else:
        p0 = len1 / (len1 + len2)
        p_val = float(stats.binomtest(occ1, total_occ, p=p0, alternative=alternative).pvalue)

    return {
        "test": "2-Sample Poisson Rate (Exact)",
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
) -> dict[str, Any]:
    """Minitab 1-Variance Chi-Square test (normal assumption) + CI."""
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
    ci_low = s * math.sqrt(df / float(stats.chi2.ppf(1.0 - alpha / 2.0, df)))
    ci_high = s * math.sqrt(df / float(stats.chi2.ppf(alpha / 2.0, df)))

    if alternative == "less":
        p_val = float(stats.chi2.cdf(chi2_stat, df))
    elif alternative == "greater":
        p_val = float(stats.chi2.sf(chi2_stat, df))
    else:
        p_val = min(1.0, 2.0 * min(float(stats.chi2.cdf(chi2_stat, df)), float(stats.chi2.sf(chi2_stat, df))))

    return {
        "test": "1-Variance (Chi-Square)",
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "stdev": s,
        "variance": var,
        "hypothesized_stdev": hypothesized_stdev,
        "confidence": confidence,
        "ci_stdev_low": ci_low,
        "ci_stdev_high": ci_high,
        "chi2_stat": float(chi2_stat),
        "df": df,
        "p_value": p_val,
    }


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
) -> dict[str, Any]:
    """Minitab 2-Variances test (Bonett + Levene + Classical F-test)."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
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
    f_low = float(stats.f.ppf(alpha / 2.0, n1 - 1, n2 - 1))
    f_high = float(stats.f.ppf(1.0 - alpha / 2.0, n1 - 1, n2 - 1))
    ci_sd_low = ratio_sd / math.sqrt(f_high)
    ci_sd_high = ratio_sd / math.sqrt(f_low)

    p_f = min(1.0, 2.0 * min(float(stats.f.cdf(ratio_var, n1 - 1, n2 - 1)), float(stats.f.sf(ratio_var, n1 - 1, n2 - 1))))
    lev_stat, p_lev = stats.levene(a1, a2, center="median")

    # Bonett (2006) distribution-free test & CI for StDev1 / StDev2
    z_crit = float(stats.norm.ppf(1.0 - alpha / 2.0))
    se_b1_test = _bonett_se_log_var(a1, 0.0)
    se_b2_test = _bonett_se_log_var(a2, 0.0)
    se_diff_test = math.sqrt(se_b1_test**2 + se_b2_test**2)
    z_bonett = math.log(ratio_var) / se_diff_test if se_diff_test > 0.0 else 0.0
    p_bonett = float(2.0 * stats.norm.sf(abs(z_bonett)))

    se_b1_ci = _bonett_se_log_var(a1, z_crit)
    se_b2_ci = _bonett_se_log_var(a2, z_crit)
    half_log_var = z_crit * math.sqrt(se_b1_ci**2 + se_b2_ci**2)
    bonett_ci_low = ratio_sd * math.exp(-0.5 * half_log_var)
    bonett_ci_high = ratio_sd * math.exp(0.5 * half_log_var)

    return {
        "test": "2-Variances",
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
        "bonett_ci_low": float(bonett_ci_low),
        "bonett_ci_high": float(bonett_ci_high),
        "f_stat": ratio_var,
        "f_p_value": p_f,
        "levene_stat": float(lev_stat),
        "levene_p_value": float(p_lev),
    }


def correlation_analysis(
    columns: Sequence[Sequence[Any]],
    labels: Sequence[str],
    method: Literal["pearson", "spearman"] = "pearson",
) -> dict[str, Any]:
    """Pairwise correlation matrix with exact P-values."""
    if len(columns) < 2:
        raise ValidationError("Select at least 2 numeric columns for Correlation.")
    n_raw = len(columns[0])
    if any(len(c) != n_raw for c in columns):
        raise ValidationError("All columns must have equal length.")

    # Listwise complete numeric matrix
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
        raise ValidationError(f"Correlation requires at least 3 complete rows; found {n}.")

    mat = np.asarray(rows, dtype=np.float64)
    k = len(labels)
    pairs = []
    for i in range(k):
        for j in range(i + 1, k):
            if np.ptp(mat[:, i]) == 0 or np.ptp(mat[:, j]) == 0:
                raise ValidationError(f"Column '{labels[i]}' or '{labels[j]}' has zero variance.")
            if method == "pearson":
                r_val, p_val = stats.pearsonr(mat[:, i], mat[:, j])
            else:
                r_val, p_val = stats.spearmanr(mat[:, i], mat[:, j])
            pairs.append(
                {
                    "var1": labels[i],
                    "var2": labels[j],
                    "r": float(r_val),
                    "p_value": float(p_val),
                }
            )

    return {
        "method": method,
        "n": n,
        "n_missing": n_missing,
        "labels": list(labels),
        "pairs": pairs,
    }


def grubbs_outlier_test(
    values: Sequence[Any],
    variable_name: str,
    alpha: float = 0.05,
) -> dict[str, Any]:
    """Minitab Grubbs' Outlier Test (two-sided, exact t-distribution critical value & P-value)."""
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")
    arr, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=3, require_nonzero_variance=True)
    n = int(arr.size)
    mean = float(np.mean(arr))
    stdev = float(np.std(arr, ddof=1))

    abs_devs = np.abs(arr - mean)
    max_idx = int(np.argmax(abs_devs))
    outlier_val = float(arr[max_idx])
    g_stat = float(abs_devs[max_idx] / stdev)

    # Exact Grubbs two-sided critical value and conservative/exact P-value
    t_crit = float(stats.t.ppf(1.0 - alpha / (2.0 * n), n - 2))
    g_crit = ((n - 1) / math.sqrt(n)) * math.sqrt((t_crit**2) / (n - 2 + t_crit**2))

    # Invert G to t^2: G^2 * n / (n-1)^2 = t^2 / (n - 2 + t^2)
    q = (g_stat**2) * n / ((n - 1) ** 2)
    if q >= 1.0:
        p_val = 0.0
    else:
        t_val = math.sqrt((n - 2) * q / (1.0 - q))
        p_val = min(1.0, 2.0 * n * float(stats.t.sf(t_val, n - 2)))

    return {
        "test": "Grubbs' Outlier Test",
        "variable": variable_name,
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
