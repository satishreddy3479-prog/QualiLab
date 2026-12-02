"""Hypothesis tests and One-Way ANOVA matching Minitab output tables."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.histogram import build_grouped_plot_data, build_single_sample_plot_data
from stat_engine.core.validation import (
    ValidationError,
    parse_grouped_series,
    parse_numeric_series,
    parse_paired_series,
    resolve_two_sample_inputs,
)

Alternative = Literal["two-sided", "less", "greater"]


def _validate_alt_conf(alternative: Alternative, confidence: float) -> None:
    if alternative not in ("two-sided", "less", "greater"):
        raise ValidationError(f"Invalid alternative '{alternative}'.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError(f"Confidence must be in [0.5, 1.0); got {confidence}.")


def one_sample_t(
    values: Sequence[Any],
    variable_name: str,
    hypothesized_mean: float = 0.0,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    include_plots: bool = False,
) -> dict[str, Any]:
    """Minitab 1-Sample t test and confidence interval."""
    _validate_alt_conf(alternative, confidence)
    arr, n_missing = parse_numeric_series(
        values, column_label=variable_name, min_valid=2, require_nonzero_variance=True
    )
    n = int(arr.size)
    df = n - 1
    mean = float(np.mean(arr))
    stdev = float(np.std(arr, ddof=1))
    se_mean = stdev / math.sqrt(n)
    t_val = (mean - hypothesized_mean) / se_mean

    if alternative == "two-sided":
        p_val = float(2.0 * stats.t.sf(abs(t_val), df))
        t_crit = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, df))
        ci_low = mean - t_crit * se_mean
        ci_high = mean + t_crit * se_mean
    elif alternative == "greater":
        p_val = float(stats.t.sf(t_val, df))
        t_crit = float(stats.t.ppf(confidence, df))
        ci_low = mean - t_crit * se_mean
        ci_high = None
    else:
        p_val = float(stats.t.cdf(t_val, df))
        t_crit = float(stats.t.ppf(confidence, df))
        ci_low = None
        ci_high = mean + t_crit * se_mean

    res_t: dict[str, Any] = {
        "test": "1-Sample t",
        "variable": variable_name,
        "hypothesized_mean": hypothesized_mean,
        "alternative": alternative,
        "confidence": confidence,
        "descriptive": {
            "n": n,
            "n_missing": n_missing,
            "mean": mean,
            "stdev": stdev,
            "se_mean": se_mean,
            "ci_low": ci_low,
            "ci_high": ci_high,
        },
        "t_value": float(t_val),
        "df": df,
        "p_value": p_val,
    }
    if include_plots:
        res_t["plot_data"] = build_single_sample_plot_data(
            arr, variable_name, reference_value=hypothesized_mean
        )
    return res_t


def one_sample_t_summary(
    n: int,
    mean: float,
    stdev: float,
    variable_name: str = "Summary Data",
    hypothesized_mean: float = 0.0,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab 1-Sample t test from summarized statistics (N, Mean, StDev)."""
    _validate_alt_conf(alternative, confidence)
    if n < 2:
        raise ValidationError(f"1-Sample t requires sample size N >= 2; got {n}.")
    if stdev <= 0 or not math.isfinite(stdev):
        raise ValidationError(f"1-Sample t requires StDev > 0; got {stdev}.")
    if not math.isfinite(mean):
        raise ValidationError("Sample mean must be finite.")
    df = n - 1
    se_mean = stdev / math.sqrt(n)
    t_val = (mean - hypothesized_mean) / se_mean
    if alternative == "two-sided":
        p_val = float(2.0 * stats.t.sf(abs(t_val), df))
        t_crit = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, df))
        ci_low, ci_high = mean - t_crit * se_mean, mean + t_crit * se_mean
    elif alternative == "greater":
        p_val = float(stats.t.sf(t_val, df))
        t_crit = float(stats.t.ppf(confidence, df))
        ci_low, ci_high = mean - t_crit * se_mean, None
    else:
        p_val = float(stats.t.cdf(t_val, df))
        t_crit = float(stats.t.ppf(confidence, df))
        ci_low, ci_high = None, mean + t_crit * se_mean

    return {
        "test": "1-Sample t",
        "variable": variable_name,
        "hypothesized_mean": hypothesized_mean,
        "alternative": alternative,
        "confidence": confidence,
        "descriptive": {
            "n": n,
            "n_missing": 0,
            "mean": float(mean),
            "stdev": float(stdev),
            "se_mean": se_mean,
            "ci_low": ci_low,
            "ci_high": ci_high,
        },
        "t_value": float(t_val),
        "df": df,
        "p_value": p_val,
    }


def two_sample_t(
    sample1: Sequence[Any],
    sample2: Sequence[Any],
    label1: str = "Sample 1",
    label2: str = "Sample 2",
    hypothesized_diff: float = 0.0,
    assume_equal_var: bool = False,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    stacked: bool = False,
    include_plots: bool = False,
) -> dict[str, Any]:
    """Minitab 2-Sample t test (Welch default, or Pooled equal-variance)."""
    _validate_alt_conf(alternative, confidence)
    if stacked:
        groups, m_rows = parse_grouped_series(
            sample1, sample2, val_label=label1, grp_label=label2, min_per_group=2
        )
        if len(groups) != 2:
            raise ValidationError(
                f"Stacked 2-Sample t requires exactly 2 distinct groups in '{label2}' (found {len(groups)})."
            )
        items = list(groups.items())
        (g1, a1), (g2, a2) = items[0], items[1]
        m1, m2, label1, label2 = m_rows, 0, str(g1), str(g2)
    else:
        a1, m1, label1, a2, m2, label2 = resolve_two_sample_inputs(
            sample1, sample2, label1=label1, label2=label2, min_valid=2
        )

    n1, n2 = int(a1.size), int(a2.size)
    mean1, mean2 = float(np.mean(a1)), float(np.mean(a2))
    sd1, sd2 = float(np.std(a1, ddof=1)), float(np.std(a2, ddof=1))
    if sd1 == 0.0 and sd2 == 0.0:
        raise ValidationError("Both samples have zero variance.")

    se1, se2 = sd1 / math.sqrt(n1), sd2 / math.sqrt(n2)
    diff = mean1 - mean2

    if assume_equal_var:
        df = float(n1 + n2 - 2)
        s_pooled = math.sqrt(((n1 - 1) * sd1**2 + (n2 - 1) * sd2**2) / df)
        se_diff = s_pooled * math.sqrt(1.0 / n1 + 1.0 / n2)
    else:
        v1 = (sd1**2) / n1
        v2 = (sd2**2) / n2
        se_diff = math.sqrt(v1 + v2)
        df = ((v1 + v2) ** 2) / ((v1**2) / (n1 - 1) + (v2**2) / (n2 - 1))
        s_pooled = None

    if se_diff <= 0.0:
        raise ValidationError("Standard error of difference is zero.")

    t_val = (diff - hypothesized_diff) / se_diff
    if alternative == "two-sided":
        p_val = float(2.0 * stats.t.sf(abs(t_val), df))
        t_crit = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, df))
        ci_low, ci_high = diff - t_crit * se_diff, diff + t_crit * se_diff
    elif alternative == "greater":
        p_val = float(stats.t.sf(t_val, df))
        t_crit = float(stats.t.ppf(confidence, df))
        ci_low, ci_high = diff - t_crit * se_diff, None
    else:
        p_val = float(stats.t.cdf(t_val, df))
        t_crit = float(stats.t.ppf(confidence, df))
        ci_low, ci_high = None, diff + t_crit * se_diff

    res_2t: dict[str, Any] = {
        "test": "2-Sample t",
        "equal_variance_assumed": assume_equal_var,
        "pooled_stdev": s_pooled,
        "hypothesized_diff": hypothesized_diff,
        "alternative": alternative,
        "confidence": confidence,
        "samples": [
            {"label": label1, "n": n1, "n_missing": m1, "mean": mean1, "stdev": sd1, "se_mean": se1},
            {"label": label2, "n": n2, "n_missing": m2, "mean": mean2, "stdev": sd2, "se_mean": se2},
        ],
        "difference": diff,
        "se_difference": se_diff,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "t_value": float(t_val),
        "df": float(df),
        "p_value": p_val,
    }
    if include_plots:
        res_2t["plot_data"] = build_grouped_plot_data([(label1, a1), (label2, a2)])
    return res_2t


def two_sample_t_summary(
    n1: int,
    mean1: float,
    sd1: float,
    n2: int,
    mean2: float,
    sd2: float,
    label1: str = "Sample 1",
    label2: str = "Sample 2",
    hypothesized_diff: float = 0.0,
    assume_equal_var: bool = False,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab 2-Sample t test from summarized statistics (N, Mean, StDev per sample)."""
    _validate_alt_conf(alternative, confidence)
    if n1 < 2 or n2 < 2:
        raise ValidationError("Both samples require N >= 2.")
    if sd1 < 0 or sd2 < 0 or (sd1 == 0 and sd2 == 0):
        raise ValidationError("Standard deviations must be non-negative and not both zero.")
    se1, se2 = sd1 / math.sqrt(n1), sd2 / math.sqrt(n2)
    diff = mean1 - mean2
    if assume_equal_var:
        df = float(n1 + n2 - 2)
        s_pooled = math.sqrt(((n1 - 1) * sd1**2 + (n2 - 1) * sd2**2) / df)
        se_diff = s_pooled * math.sqrt(1.0 / n1 + 1.0 / n2)
    else:
        v1 = (sd1**2) / n1
        v2 = (sd2**2) / n2
        se_diff = math.sqrt(v1 + v2)
        df = ((v1 + v2) ** 2) / ((v1**2) / (n1 - 1) + (v2**2) / (n2 - 1))
        s_pooled = None
    if se_diff <= 0.0:
        raise ValidationError("Standard error of difference is zero.")
    t_val = (diff - hypothesized_diff) / se_diff
    if alternative == "two-sided":
        p_val = float(2.0 * stats.t.sf(abs(t_val), df))
        t_crit = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, df))
        ci_low, ci_high = diff - t_crit * se_diff, diff + t_crit * se_diff
    elif alternative == "greater":
        p_val = float(stats.t.sf(t_val, df))
        t_crit = float(stats.t.ppf(confidence, df))
        ci_low, ci_high = diff - t_crit * se_diff, None
    else:
        p_val = float(stats.t.cdf(t_val, df))
        t_crit = float(stats.t.ppf(confidence, df))
        ci_low, ci_high = None, diff + t_crit * se_diff

    return {
        "test": "2-Sample t",
        "equal_variance_assumed": assume_equal_var,
        "pooled_stdev": s_pooled,
        "hypothesized_diff": hypothesized_diff,
        "alternative": alternative,
        "confidence": confidence,
        "samples": [
            {"label": label1, "n": n1, "n_missing": 0, "mean": float(mean1), "stdev": float(sd1), "se_mean": se1},
            {"label": label2, "n": n2, "n_missing": 0, "mean": float(mean2), "stdev": float(sd2), "se_mean": se2},
        ],
        "difference": diff,
        "se_difference": se_diff,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "t_value": float(t_val),
        "df": float(df),
        "p_value": p_val,
    }


def paired_t(
    sample1: Sequence[Any],
    sample2: Sequence[Any],
    label1: str = "Sample 1",
    label2: str = "Sample 2",
    hypothesized_diff: float = 0.0,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    include_plots: bool = False,
) -> dict[str, Any]:
    """Minitab Paired t test."""
    _validate_alt_conf(alternative, confidence)
    a1, a2, missing_pairs = parse_paired_series(
        sample1, sample2, x_label=label1, y_label=label2, min_valid=2
    )
    diffs = a1 - a2
    if float(np.ptp(diffs)) == 0.0:
        raise ValidationError("All paired differences are identical (zero variance).")
    res = one_sample_t(
        diffs.tolist(),
        variable_name=f"{label1} - {label2}",
        hypothesized_mean=hypothesized_diff,
        alternative=alternative,
        confidence=confidence,
        include_plots=include_plots,
    )
    res["test"] = "Paired t"
    res["n_missing_pairs"] = missing_pairs
    res["sample_summaries"] = [
        {"label": label1, "n": int(a1.size), "mean": float(np.mean(a1)), "stdev": float(np.std(a1, ddof=1)), "se_mean": float(np.std(a1, ddof=1) / math.sqrt(a1.size))},
        {"label": label2, "n": int(a2.size), "mean": float(np.mean(a2)), "stdev": float(np.std(a2, ddof=1)), "se_mean": float(np.std(a2, ddof=1) / math.sqrt(a2.size))},
    ]
    return res


def one_way_anova(
    response: Sequence[Any],
    factor: Sequence[Any],
    response_name: str = "Response",
    factor_name: str = "Factor",
    confidence: float = 0.95,
    assume_equal_var: bool = True,
    comparisons: Sequence[str] | None = None,
    control_level: str | None = None,
    ci_type: Literal["two-sided", "lower", "upper"] = "two-sided",
    include_plots: bool = False,
) -> dict[str, Any]:
    """Minitab One-Way ANOVA (Equal-Var or Welch) with Tukey/Fisher/Dunnett/Games-Howell/Hsu & diagnostics."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError(f"Confidence must be in [0.5, 1.0); got {confidence}.")

    grouped, n_missing = parse_grouped_series(
        response, factor, val_label=response_name, grp_label=factor_name, min_per_group=2
    )
    if len(grouped) < 2:
        raise ValidationError("One-Way ANOVA requires at least 2 factor levels.")

    labels = list(grouped.keys())
    arrays = [grouped[k] for k in labels]
    k = len(arrays)
    ns = [int(a.size) for a in arrays]
    n_total = sum(ns)

    all_vals = np.concatenate(arrays)
    grand_mean = float(np.mean(all_vals))

    # Sums of squares on data shifted by a central value: with large offsets (e.g. 1e12 + 0.4)
    # the means otherwise lose most of their significant digits (NIST SmLs07-09).
    shift = float(np.median(all_vals))
    sh = [a - shift for a in arrays]
    sh_grand = float(np.mean(np.concatenate(sh)))
    ss_factor = float(sum(n_i * (float(np.mean(a)) - sh_grand) ** 2 for n_i, a in zip(ns, sh)))
    ss_error = float(sum(float(np.sum((a - np.mean(a)) ** 2)) for a in sh))
    ss_total = ss_factor + ss_error

    df_factor = k - 1
    df_error = n_total - k
    df_total = n_total - 1
    if df_error <= 0:
        raise ValidationError("Insufficient residual degrees of freedom for ANOVA.")

    ms_factor = ss_factor / df_factor
    ms_error = ss_error / df_error
    if ms_error <= 0.0:
        raise ValidationError("Within-group error variance is 0; cannot compute F-statistic.")

    f_val = ms_factor / ms_error
    p_val = float(stats.f.sf(f_val, df_factor, df_error))
    s_pooled = math.sqrt(ms_error)

    # Welch's ANOVA when assume_equal_var is False
    welch_info: dict[str, Any] | None = None
    if not assume_equal_var:
        vars_g = [float(np.var(a, ddof=1)) for a in arrays]
        if any(v <= 0.0 for v in vars_g):
            raise ValidationError("At least one factor level has zero variance; cannot run Welch's ANOVA.")
        w_i = np.array([n_i / v_i for n_i, v_i in zip(ns, vars_g)], dtype=np.float64)
        means_g = np.array([float(np.mean(a)) for a in arrays], dtype=np.float64)
        w_sum = float(np.sum(w_i))
        x_w = float(np.sum(w_i * means_g) / w_sum)
        lam_num = float(np.sum(((1.0 - w_i / w_sum) ** 2) / (np.array(ns, dtype=np.float64) - 1.0)))
        denom_term = 1.0 + (2.0 * (k - 2) / (k**2 - 1.0)) * lam_num
        f_welch = (float(np.sum(w_i * (means_g - x_w) ** 2)) / (k - 1)) / denom_term
        df2_welch = (k**2 - 1.0) / (3.0 * lam_num) if lam_num > 0 else float(df_error)
        p_welch = float(stats.f.sf(f_welch, df_factor, df2_welch))
        welch_info = {"f_value": float(f_welch), "df1": df_factor, "df2": float(df2_welch), "p_value": p_welch}

    r_sq = (ss_factor / ss_total) * 100.0 if ss_total > 0 else 0.0
    r_sq_adj = (1.0 - (ms_error / (ss_total / df_total))) * 100.0 if ss_total > 0 else 0.0

    # PRESS for One-Way ANOVA: residual e_ij = y_ij - mean_i, leverage h_ij = 1 / n_i
    press = float(
        sum(
            float(np.sum(((a - np.mean(a)) / (1.0 - 1.0 / a.size)) ** 2))
            for a in arrays
        )
    )
    r_sq_pred = max(0.0, (1.0 - press / ss_total) * 100.0) if ss_total > 0 else 0.0

    t_crit = float(stats.t.ppf(confidence if ci_type != "two-sided" else 1.0 - (1.0 - confidence) / 2.0, df_error))
    means_table = []
    for lbl, a in zip(labels, arrays):
        m = float(np.mean(a))
        sd = float(np.std(a, ddof=1))
        se_lvl = (sd / math.sqrt(a.size)) if not assume_equal_var else (s_pooled / math.sqrt(a.size))
        t_lvl = float(stats.t.ppf(confidence if ci_type != "two-sided" else 1.0 - (1.0 - confidence) / 2.0, max(1, int(a.size) - 1))) if not assume_equal_var else t_crit
        means_table.append(
            {
                "level": lbl,
                "n": int(a.size),
                "mean": m,
                "stdev": sd,
                "ci_low": None if ci_type == "upper" else m - t_lvl * se_lvl,
                "ci_high": None if ci_type == "lower" else m + t_lvl * se_lvl,
            }
        )

    req_comps = [c.lower() for c in (comparisons or ["tukey"])]
    comp_results: dict[str, list[dict[str, Any]]] = {}

    # Tukey HSD
    pairwise = []
    if "tukey" in req_comps or not comparisons:
        tukey_res = stats.tukey_hsd(*arrays)
        ci_tukey = tukey_res.confidence_interval(confidence_level=confidence)
        for i in range(k):
            for j in range(i + 1, k):
                diff_ij = float(np.mean(arrays[j]) - np.mean(arrays[i]))
                p_ij = float(tukey_res.pvalue[j, i])
                low_ij = float(ci_tukey.low[j, i])
                high_ij = float(ci_tukey.high[j, i])
                se_ij = s_pooled * math.sqrt(0.5 * (1.0 / ns[i] + 1.0 / ns[j]))
                t_ij = diff_ij / se_ij
                pairwise.append({
                    "comparison": f"{labels[j]} - {labels[i]}",
                    "diff": diff_ij,
                    "se_diff": se_ij,
                    "ci_low": low_ij,
                    "ci_high": high_ij,
                    "t_value": t_ij,
                    "adjusted_p": p_ij,
                })
        comp_results["tukey"] = pairwise

    # Fisher's LSD
    if "fisher" in req_comps:
        fisher_rows = []
        t_fisher = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, df_error))
        for i in range(k):
            for j in range(i + 1, k):
                diff_ij = float(np.mean(arrays[j]) - np.mean(arrays[i]))
                se_ij = s_pooled * math.sqrt(1.0 / ns[i] + 1.0 / ns[j])
                t_ij = diff_ij / se_ij
                p_ij = float(2.0 * stats.t.sf(abs(t_ij), df_error))
                fisher_rows.append({
                    "comparison": f"{labels[j]} - {labels[i]}",
                    "diff": diff_ij,
                    "se_diff": se_ij,
                    "ci_low": diff_ij - t_fisher * se_ij,
                    "ci_high": diff_ij + t_fisher * se_ij,
                    "t_value": t_ij,
                    "adjusted_p": p_ij,
                })
        comp_results["fisher"] = fisher_rows

    # Dunnett vs Control Level
    if "dunnett" in req_comps:
        ctrl_idx = labels.index(control_level) if (control_level and control_level in labels) else 0
        ctrl_arr = arrays[ctrl_idx]
        treat_idxs = [idx for idx in range(k) if idx != ctrl_idx]
        dun_res = stats.dunnett(*[arrays[idx] for idx in treat_idxs], control=ctrl_arr)
        t_dun = float(stats.t.ppf(1.0 - (1.0 - confidence) / (2.0 * max(1, len(treat_idxs))), df_error))
        dun_rows = []
        for pos, idx in enumerate(treat_idxs):
            diff_ic = float(np.mean(arrays[idx]) - np.mean(ctrl_arr))
            se_ic = s_pooled * math.sqrt(1.0 / ns[idx] + 1.0 / ns[ctrl_idx])
            dun_rows.append({
                "comparison": f"{labels[idx]} - {labels[ctrl_idx]} (Control)",
                "diff": diff_ic,
                "se_diff": se_ic,
                "ci_low": diff_ic - t_dun * se_ic,
                "ci_high": diff_ic + t_dun * se_ic,
                "t_value": diff_ic / se_ic,
                "adjusted_p": float(dun_res.pvalue[pos]),
            })
        comp_results["dunnett"] = dun_rows

    # Games-Howell (Unequal Variances)
    if "games_howell" in req_comps:
        gh_rows = []
        for i in range(k):
            for j in range(i + 1, k):
                vi = float(np.var(arrays[i], ddof=1)) / ns[i]
                vj = float(np.var(arrays[j], ddof=1)) / ns[j]
                diff_ij = float(np.mean(arrays[j]) - np.mean(arrays[i]))
                se_gh = math.sqrt(0.5 * (vi + vj))
                df_ij = ((vi + vj) ** 2) / ((vi**2) / (ns[i] - 1) + (vj**2) / (ns[j] - 1)) if (vi + vj) > 0 else float(df_error)
                q_val = abs(diff_ij) / se_gh if se_gh > 0 else 0.0
                p_ij = float(stats.studentized_range.sf(q_val, k, df_ij))
                q_crit = float(stats.studentized_range.ppf(confidence, k, df_ij))
                gh_rows.append({
                    "comparison": f"{labels[j]} - {labels[i]}",
                    "diff": diff_ij,
                    "se_diff": se_gh * math.sqrt(2.0),
                    "ci_low": diff_ij - q_crit * se_gh,
                    "ci_high": diff_ij + q_crit * se_gh,
                    "t_value": q_val / math.sqrt(2.0),
                    "adjusted_p": p_ij,
                })
        comp_results["games_howell"] = gh_rows

    # Hsu's MCB (vs Best/Largest mean)
    if "hsu" in req_comps:
        means_list = [float(np.mean(a)) for a in arrays]
        hsu_rows = []
        t_hsu = float(stats.t.ppf(1.0 - (1.0 - confidence) / max(1, k - 1), df_error))
        for i in range(k):
            best_other = max(means_list[j] for j in range(k) if j != i)
            j_best = max((j for j in range(k) if j != i), key=lambda idx: means_list[idx])
            diff_ib = means_list[i] - best_other
            se_ib = s_pooled * math.sqrt(1.0 / ns[i] + 1.0 / ns[j_best])
            p_ib = float(2.0 * stats.t.sf(abs(diff_ib) / se_ib, df_error))
            hsu_rows.append({
                "comparison": f"{labels[i]} - Best ({labels[j_best]})",
                "diff": diff_ib,
                "se_diff": se_ib,
                "ci_low": diff_ib - t_hsu * se_ib,
                "ci_high": diff_ib + t_hsu * se_ib,
                "t_value": diff_ib / se_ib,
                "adjusted_p": min(1.0, p_ib * (k - 1)),
            })
        comp_results["hsu"] = hsu_rows

    # Row-aligned diagnostics (Fits, Residuals, Standardized Residuals) matching response sequence
    lvl_means = {lbl: float(np.mean(a)) for lbl, a in zip(labels, arrays)}
    lvl_ns = {lbl: int(a.size) for lbl, a in zip(labels, arrays)}
    from stat_engine.core.validation import is_missing
    diag_fits: list[float | None] = []
    diag_res: list[float | None] = []
    diag_sres: list[float | None] = []
    for rv, fv in zip(response, factor):
        if is_missing(rv) or is_missing(fv):
            diag_fits.append(None)
            diag_res.append(None)
            diag_sres.append(None)
            continue
        fk = str(fv).strip()
        fit_v = lvl_means.get(fk)
        if fit_v is None:
            diag_fits.append(None)
            diag_res.append(None)
            diag_sres.append(None)
            continue
        res_v = float(rv) - fit_v
        h_v = 1.0 / lvl_ns[fk]
        sres_v = res_v / (s_pooled * math.sqrt(max(1e-12, 1.0 - h_v)))
        diag_fits.append(fit_v)
        diag_res.append(res_v)
        diag_sres.append(sres_v)

    out_anova: dict[str, Any] = {
        "test": "One-Way ANOVA" if assume_equal_var else "One-Way ANOVA (Welch)",
        "response": response_name,
        "factor": factor_name,
        "confidence": confidence,
        "assume_equal_var": assume_equal_var,
        "n_missing": n_missing,
        "welch_anova": welch_info,
        "anova_table": [
            {"source": factor_name, "df": df_factor, "ss": ss_factor, "ms": ms_factor, "f_value": f_val, "p_value": p_val},
            {"source": "Error", "df": df_error, "ss": ss_error, "ms": ms_error, "f_value": None, "p_value": None},
            {"source": "Total", "df": df_total, "ss": ss_total, "ms": None, "f_value": None, "p_value": None},
        ],
        "model_summary": {
            "s": s_pooled,
            "r_sq": r_sq,
            "r_sq_adj": r_sq_adj,
            "r_sq_pred": r_sq_pred,
        },
        "means": means_table,
        "tukey_pairwise": pairwise,
        "comparisons": comp_results,
        "diagnostics": {
            "fitted": diag_fits,
            "residuals": diag_res,
            "std_residuals": diag_sres,
        },
    }
    if include_plots:
        out_anova["plot_data"] = build_grouped_plot_data(list(zip(labels, arrays)))
    return out_anova
