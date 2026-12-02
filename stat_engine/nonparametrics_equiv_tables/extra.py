"""Deterministic Nonparametrics, Tables, and TOST Equivalence modules."""

from __future__ import annotations

import math
from collections import Counter
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.histogram import build_single_sample_plot_data
from stat_engine.core.validation import (
    ValidationError,
    is_missing,
    parse_numeric_series,
    parse_paired_series,
    resolve_two_sample_inputs,
)


def _can_parse_float(val: Any) -> bool:
    if isinstance(val, bool):
        return False
    try:
        float(val)
        return True
    except (TypeError, ValueError):
        return False

Alternative = Literal["two-sided", "less", "greater"]


def _decision(p_val: float, alpha: float) -> str:
    return "Reject H0" if p_val < alpha else "Fail to reject H0"


def sign_test_1sample(
    values: Sequence[Any],
    variable_name: str,
    hypothesized_median: float = 0.0,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    include_plots: bool = False,
) -> dict[str, Any]:
    """Minitab 1-Sample Sign Test against hypothesized median."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    arr, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=2)
    n_total = int(arr.size)
    n_below = int(np.sum(arr < hypothesized_median))
    n_equal = int(np.sum(arr == hypothesized_median))
    n_above = int(np.sum(arr > hypothesized_median))
    n_eff = n_below + n_above
    if n_eff == 0:
        raise ValidationError("All valid observations equal the hypothesized median; sign test is undefined.")

    res = stats.binomtest(n_above, n_eff, p=0.5, alternative=alternative)
    p_val = float(res.pvalue)
    alpha = 1.0 - confidence

    # Nonparametric order-statistic CI for median
    sorted_vals = np.sort(arr)
    target_tail = (1.0 - confidence) if alternative != "two-sided" else (1.0 - confidence) / 2.0
    # Find largest k (1-indexed) such that P(Binomial(n, 0.5) <= k-1) <= target_tail
    k = 1
    while k < n_total // 2 and float(stats.binom.cdf(k, n_total, 0.5)) <= target_tail:
        k += 1
    raw_lo = float(sorted_vals[max(0, k - 1)])
    raw_hi = float(sorted_vals[min(n_total - 1, n_total - k)])
    if alternative == "greater":
        ci_low: float | None = raw_lo
        ci_high: float | None = None
        achieved_conf = 1.0 - float(stats.binom.cdf(max(0, k - 1), n_total, 0.5)) if n_total >= 2 else confidence
    elif alternative == "less":
        ci_low = None
        ci_high = raw_hi
        achieved_conf = 1.0 - float(stats.binom.cdf(max(0, k - 1), n_total, 0.5)) if n_total >= 2 else confidence
    else:
        ci_low = raw_lo
        ci_high = raw_hi
        achieved_conf = 1.0 - 2.0 * float(stats.binom.cdf(max(0, k - 1), n_total, 0.5)) if n_total >= 2 else confidence

    sample_median = float(np.median(arr))
    alt_symbol = {"two-sided": "!=", "less": "<", "greater": ">"}[alternative]

    res_dict: dict[str, Any] = {
        "test": "1-Sample Sign Test",
        "variable": variable_name,
        "n": n_total,
        "n_missing": n_missing,
        "hypothesized_median": float(hypothesized_median),
        "sample_median": sample_median,
        "n_below": n_below,
        "n_equal": n_equal,
        "n_above": n_above,
        "alternative": alternative,
        "alpha": alpha,
        "confidence": confidence,
        "achieved_confidence": float(max(0.0, min(1.0, achieved_conf))),
        "ci_low": ci_low,
        "ci_high": ci_high,
        "p_value": p_val,
        "h0": f"Median({variable_name}) = {hypothesized_median:g}",
        "h1": f"Median({variable_name}) {alt_symbol} {hypothesized_median:g}",
        "decision": _decision(p_val, alpha),
        "practical_interpretation": (
            f"Median estimate = {sample_median:.4g} vs hypothesized {hypothesized_median:g}; "
            f"{n_above} above, {n_below} below, {n_equal} equal (p = {p_val:.4f})."
        ),
    }
    if include_plots:
        res_dict["plot_data"] = build_single_sample_plot_data(
            arr, variable_name, reference_value=hypothesized_median
        )
    return res_dict


def moods_median_test(
    samples: Sequence[Sequence[Any]] | None = None,
    labels: Sequence[str] | None = None,
    alpha: float = 0.05,
    response: Sequence[Any] | None = None,
    factor: Sequence[Any] | None = None,
    response_name: str = "Response",
    factor_name: str = "Factor",
) -> dict[str, Any]:
    """Minitab Mood's Median Test across >= 2 independent groups (separate columns OR stacked)."""
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")

    parsed_groups: list[np.ndarray] = []
    group_labels: list[str] = []
    missing_counts: list[int] = []

    if response is not None and factor is not None and len(response) > 0:
        from stat_engine.core.validation import parse_grouped_series
        grouped, miss_all = parse_grouped_series(
            response, factor, val_label=response_name, grp_label=factor_name, min_per_group=2
        )
        if len(grouped) < 2:
            raise ValidationError("Mood's Median Test requires at least 2 distinct factor levels.")
        for k_idx, (lbl, arr) in enumerate(grouped.items()):
            parsed_groups.append(arr)
            group_labels.append(str(lbl))
            missing_counts.append(miss_all if k_idx == 0 else 0)
    else:
        if not samples or len(samples) < 2:
            raise ValidationError("Mood's Median Test requires at least 2 groups.")
        for idx, col in enumerate(samples):
            lbl = labels[idx] if labels and idx < len(labels) else f"Group {idx + 1}"
            arr, n_miss = parse_numeric_series(col, column_label=lbl, min_valid=2)
            parsed_groups.append(arr)
            group_labels.append(lbl)
            missing_counts.append(n_miss)

    try:
        stat_val, p_val, grand_median, table = stats.median_test(*parsed_groups, ties="below")
    except ValueError as exc:
        raise ValidationError(
            "Mood's Median Test cannot be computed (all observations lie on the same side of the overall median)."
        ) from exc
    if not (math.isfinite(float(stat_val)) and math.isfinite(float(p_val))):
        raise ValidationError("Mood's Median Test produced non-finite test statistics.")
    above_counts = table[0]
    le_counts = table[1]

    group_rows: list[dict[str, Any]] = []
    for i, arr in enumerate(parsed_groups):
        n_g = int(arr.size)
        q1 = float(np.quantile(arr, 0.25, method="weibull"))
        q3 = float(np.quantile(arr, 0.75, method="weibull"))
        s_arr = np.sort(arr)
        tail_target = alpha / 2.0
        k_ci = 1
        while k_ci < n_g // 2 and float(stats.binom.cdf(k_ci, n_g, 0.5)) <= tail_target:
            k_ci += 1
        group_rows.append(
            {
                "label": group_labels[i],
                "n": n_g,
                "n_missing": missing_counts[i],
                "median": float(np.median(arr)),
                "iqr": q3 - q1,
                "ci_low": float(s_arr[max(0, k_ci - 1)]),
                "ci_high": float(s_arr[min(n_g - 1, n_g - k_ci)]),
                "n_le_overall": int(le_counts[i]),
                "n_gt_overall": int(above_counts[i]),
            }
        )

    df = len(parsed_groups) - 1
    return {
        "test": "Mood's Median Test",
        "overall_median": float(grand_median),
        "chi_square": float(stat_val),
        "df": df,
        "p_value": float(p_val),
        "alpha": alpha,
        "groups": group_rows,
        "h0": "All population medians are equal",
        "h1": "At least one population median differs",
        "decision": _decision(float(p_val), alpha),
        "practical_interpretation": (
            f"Overall median = {float(grand_median):.4g}; Chi-Square = {float(stat_val):.4f} "
            f"(df = {df}, p = {float(p_val):.4f})."
        ),
    }


def friedman_test(
    columns: Sequence[Sequence[Any]] | None = None,
    treatment_labels: Sequence[str] | None = None,
    alpha: float = 0.05,
    response: Sequence[Any] | None = None,
    treatment: Sequence[Any] | None = None,
    block: Sequence[Any] | None = None,
    response_name: str = "Response",
    treatment_name: str = "Treatment",
    block_name: str = "Block",
) -> dict[str, Any]:
    """Minitab Friedman Test for randomized complete blocks (stacked Response/Treatment/Block OR wide columns)."""
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")

    if response is not None and treatment is not None and block is not None and len(response) > 0:
        if not (len(response) == len(treatment) == len(block)):
            raise ValidationError(
                f"Stacked Friedman requires equal column lengths for '{response_name}', '{treatment_name}', and '{block_name}'."
            )
        trt_levels: list[str] = []
        blk_levels: list[str] = []
        cell_map: dict[tuple[str, str], float] = {}
        missing_rows = 0
        for r_idx, (rv, tv, bv) in enumerate(zip(response, treatment, block), start=1):
            if is_missing(rv) or is_missing(tv) or is_missing(bv):
                missing_rows += 1
                continue
            if isinstance(rv, bool):
                raise ValidationError(f"Column '{response_name}' row {r_idx} contains boolean value.")
            try:
                fv = float(rv)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Column '{response_name}' row {r_idx} contains non-numeric value '{rv}'.") from exc
            if not math.isfinite(fv):
                raise ValidationError(f"Column '{response_name}' row {r_idx} is not finite.")
            tk, bk = str(tv).strip(), str(bv).strip()
            if tk not in trt_levels:
                trt_levels.append(tk)
            if bk not in blk_levels:
                blk_levels.append(bk)
            if (bk, tk) in cell_map:
                raise ValidationError(
                    f"Friedman Test requires exactly one observation per (Block, Treatment) cell; duplicate entry for ({bk}, {tk})."
                )
            cell_map[(bk, tk)] = fv

        k = len(trt_levels)
        if k < 3:
            raise ValidationError(f"Friedman Test requires at least 3 treatment levels; found {k}.")
        if len(blk_levels) < 2:
            raise ValidationError(f"Friedman Test requires at least 2 blocks; found {len(blk_levels)}.")

        clean_rows = []
        missing_blocks = 0
        for bk in blk_levels:
            if any((bk, tk) not in cell_map for tk in trt_levels):
                raise ValidationError(
                    f"Randomized complete block design is incomplete: block '{bk}' is missing one or more treatments."
                )
            clean_rows.append([cell_map[(bk, tk)] for tk in trt_levels])
        labels = trt_levels
    else:
        if not columns or len(columns) < 3:
            raise ValidationError("Friedman Test requires at least 3 treatment columns (or stacked Response/Treatment/Block).")
        k = len(columns)
        row_len = len(columns[0])
        if any(len(c) != row_len for c in columns):
            raise ValidationError("All treatment columns must have equal row counts (complete blocks).")

        labels = [
            treatment_labels[i] if treatment_labels and i < len(treatment_labels) else f"Treatment {i + 1}"
            for i in range(k)
        ]

        clean_rows = []
        missing_blocks = 0
        for r in range(row_len):
            raw_row = [columns[c][r] for c in range(k)]
            if any(is_missing(v) for v in raw_row):
                missing_blocks += 1
                continue
            parsed_row: list[float] = []
            for c_idx, v in enumerate(raw_row):
                if isinstance(v, bool):
                    raise ValidationError(f"Column '{labels[c_idx]}' row {r + 1} contains boolean value.")
                try:
                    fv = float(v)
                except (TypeError, ValueError) as exc:
                    raise ValidationError(
                        f"Column '{labels[c_idx]}' row {r + 1} contains non-numeric value '{v}'."
                    ) from exc
                if not math.isfinite(fv):
                    raise ValidationError(f"Column '{labels[c_idx]}' row {r + 1} is not finite.")
                parsed_row.append(fv)
            clean_rows.append(parsed_row)

    n_blocks = len(clean_rows)
    if n_blocks < 2:
        raise ValidationError(f"Friedman Test requires at least 2 complete blocks; found {n_blocks}.")

    matrix = np.asarray(clean_rows, dtype=np.float64)  # shape (n_blocks, k)
    stat_val, p_val = stats.friedmanchisquare(*[matrix[:, i] for i in range(k)])
    if math.isnan(stat_val) or math.isnan(p_val):
        raise ValidationError("Friedman statistic is undefined (all treatments identical within every block).")

    # Ranks within each block
    ranks = np.apply_along_axis(stats.rankdata, 1, matrix)
    sum_ranks = np.sum(ranks, axis=0)
    grand_median = float(np.median(matrix))
    kendall_w = float(stat_val / (n_blocks * (k - 1)))

    treatments = []
    for i in range(k):
        treatments.append(
            {
                "label": labels[i],
                "n": n_blocks,
                "median": float(np.median(matrix[:, i])),
                "sum_of_ranks": float(sum_ranks[i]),
                "mean_rank": float(sum_ranks[i] / n_blocks),
            }
        )

    return {
        "test": "Friedman Test",
        "n_blocks": n_blocks,
        "n_missing_blocks": missing_blocks,
        "k_treatments": k,
        "grand_median": grand_median,
        "chi_square": float(stat_val),
        "df": k - 1,
        "p_value": float(p_val),
        "kendalls_w": kendall_w,
        "alpha": alpha,
        "treatments": treatments,
        "h0": "All treatment effects are identical",
        "h1": "At least one treatment effect differs",
        "decision": _decision(float(p_val), alpha),
        "practical_interpretation": (
            f"S = {float(stat_val):.4f} (df = {k - 1}, p = {float(p_val):.4f}, Kendall's W = {kendall_w:.3f})."
        ),
    }


def runs_test(
    values: Sequence[Any],
    variable_name: str,
    cutoff: float | None = None,
    alpha: float = 0.05,
) -> dict[str, Any]:
    """Minitab Runs Test for randomness above/below K (default K = sample mean)."""
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")
    arr, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=4)
    k_val = float(np.mean(arr)) if cutoff is None else float(cutoff)

    above = arr > k_val
    n_above = int(np.sum(above))
    n_below = int(arr.size - n_above)
    if n_above == 0 or n_below == 0:
        raise ValidationError(
            f"All {arr.size} observations fall on one side of cutoff K = {k_val:.4g}; runs test requires both."
        )

    observed_runs = 1 + int(np.sum(above[1:] != above[:-1]))
    n = int(arr.size)
    expected_runs = 1.0 + (2.0 * n_above * n_below) / n
    denom = n * n * (n - 1)
    var_runs = (2.0 * n_above * n_below * (2.0 * n_above * n_below - n)) / denom
    if var_runs <= 0.0:
        raise ValidationError("Runs variance is zero; cannot compute Z statistic.")
    sd_runs = math.sqrt(var_runs)
    z_stat = (observed_runs - expected_runs) / sd_runs
    p_val = float(2.0 * stats.norm.sf(abs(z_stat)))

    return {
        "test": "Runs Test",
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "cutoff_k": k_val,
        "cutoff_source": "Sample Mean" if cutoff is None else "User Specified",
        "observed_runs": observed_runs,
        "expected_runs": float(expected_runs),
        "n_above": n_above,
        "n_below_or_equal": n_below,
        "z_statistic": float(z_stat),
        "p_value": p_val,
        "alpha": alpha,
        "h0": "The sequence was generated in a random order",
        "h1": "The sequence is non-random (clustering, trend, or oscillation)",
        "decision": _decision(p_val, alpha),
        "practical_interpretation": (
            f"Observed runs = {observed_runs} vs expected {expected_runs:.2f} around K = {k_val:.4g} "
            f"(Z = {z_stat:.4f}, p = {p_val:.4f})."
        ),
    }


def tally_variable(values: Sequence[Any], variable_name: str) -> dict[str, Any]:
    """Minitab Stat > Tables > Tally Individual Variables."""
    cleaned: list[str] = []
    n_missing = 0
    for v in values:
        if is_missing(v):
            n_missing += 1
            continue
        cleaned.append(str(v).strip())
    n_valid = len(cleaned)
    if n_valid == 0:
        raise ValidationError(f"Column '{variable_name}' has no valid non-missing observations to tally.")

    counts = Counter(cleaned)

    def _sort_key(item: tuple[str, int]) -> tuple[int, float | str]:
        try:
            return (0, float(item[0]))
        except ValueError:
            return (1, item[0])

    sorted_items = sorted(counts.items(), key=_sort_key)
    rows = []
    cum = 0
    for val, cnt in sorted_items:
        cum += cnt
        rows.append(
            {
                "value": val,
                "count": cnt,
                "cum_count": cum,
                "percent": 100.0 * cnt / n_valid,
                "cum_percent": 100.0 * cum / n_valid,
            }
        )

    return {
        "test": "Tally Individual Variables",
        "variable": variable_name,
        "n": n_valid,
        "n_missing": n_missing,
        "distinct_count": len(rows),
        "rows": rows,
    }


def chi_square_gof(
    values: Sequence[Any],
    categories: Sequence[str] | None = None,
    expected_proportions: Sequence[float] | None = None,
    is_raw: bool = False,
    variable_name: str = "Observed",
    alpha: float = 0.05,
) -> dict[str, Any]:
    """Minitab Chi-Square Goodness-of-Fit Test (One Variable)."""
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")

    effective_raw = bool(is_raw)
    if not effective_raw and categories is None:
        non_missing_vals = [v for v in values if not is_missing(v)]
        if non_missing_vals and all(
            isinstance(v, str) and not _can_parse_float(v) for v in non_missing_vals
        ):
            effective_raw = True

    if effective_raw:
        tallied = tally_variable(values, variable_name=variable_name)
        cats = [r["value"] for r in tallied["rows"]]
        obs = np.asarray([r["count"] for r in tallied["rows"]], dtype=np.float64)
        n_missing = tallied["n_missing"]
        if obs.size < 2:
            raise ValidationError(
                f"Chi-square goodness-of-fit requires at least 2 distinct categories in '{variable_name}'."
            )
    else:
        obs, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=2)
        if np.any(obs < 0):
            raise ValidationError("Observed counts must be >= 0.")
        cats = (
            [str(c) for c in categories]
            if categories and len(categories) == len(obs)
            else [f"Category {i + 1}" for i in range(len(obs))]
        )

    k = int(obs.size)
    if k < 2:
        raise ValidationError("Chi-Square Goodness-of-Fit requires at least 2 categories.")
    total = float(np.sum(obs))
    if total <= 0:
        raise ValidationError("Sum of observed counts must be > 0.")

    if expected_proportions is None:
        props = np.full(k, 1.0 / k, dtype=np.float64)
    else:
        if len(expected_proportions) != k:
            raise ValidationError(
                f"Expected proportions length ({len(expected_proportions)}) must match categories ({k})."
            )
        props = np.asarray([float(p) for p in expected_proportions], dtype=np.float64)
        if np.any(props <= 0.0):
            raise ValidationError("All expected proportions must be strictly > 0.")
        prop_sum = float(np.sum(props))
        if not (0.99 <= prop_sum <= 1.01):
            raise ValidationError(f"Expected proportions must sum to 1.0 (got {prop_sum:.4f}).")
        props = props / prop_sum

    expected = total * props
    low_expected = int(np.sum(expected < 5.0))
    chi2_stat, p_val = stats.chisquare(obs, f_exp=expected)
    df = k - 1

    rows = []
    for i in range(k):
        contrib = float(((obs[i] - expected[i]) ** 2) / expected[i])
        rows.append(
            {
                "category": cats[i],
                "observed": float(obs[i]),
                "test_proportion": float(props[i]),
                "expected": float(expected[i]),
                "contribution_to_chi2": contrib,
            }
        )

    return {
        "test": "Chi-Square Goodness-of-Fit Test",
        "variable": variable_name,
        "n": int(round(total)),
        "n_missing": n_missing,
        "k_categories": k,
        "chi_square": float(chi2_stat),
        "df": df,
        "p_value": float(p_val),
        "alpha": alpha,
        "assumption_status": "WARNING" if low_expected > 0 else "PASS",
        "low_expected_cells": low_expected,
        "rows": rows,
        "h0": "Data follow the specified category proportions",
        "h1": "Data do not follow the specified category proportions",
        "decision": _decision(float(p_val), alpha),
        "practical_interpretation": (
            f"Chi-Sq = {float(chi2_stat):.4f}, df = {df}, p = {float(p_val):.4f}"
            + (f" ({low_expected} cells with expected count < 5)." if low_expected else ".")
        ),
    }


def _tost_core(
    estimate: float,
    se: float,
    df: float,
    lower_bound: float,
    upper_bound: float,
    alpha: float,
) -> dict[str, Any]:
    if lower_bound >= upper_bound:
        raise ValidationError("Equivalence lower bound must be strictly less than upper bound.")
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")
    if se <= 0.0 or df <= 0.0:
        raise ValidationError("Standard error and degrees of freedom must be positive.")

    # H01: delta <= lower_bound  -> reject when (estimate - lower_bound)/se is large positive
    t1 = (estimate - lower_bound) / se
    p1 = float(stats.t.sf(t1, df))

    # H02: delta >= upper_bound -> reject when (estimate - upper_bound)/se is large negative
    t2 = (estimate - upper_bound) / se
    p2 = float(stats.t.cdf(t2, df))

    p_overall = max(p1, p2)
    t_crit = float(stats.t.ppf(1.0 - alpha, df))  # (1 - 2*alpha) CI corresponds to alpha in each tail
    ci_low = estimate - t_crit * se
    ci_high = estimate + t_crit * se

    equivalent = p_overall < alpha
    return {
        "estimate": float(estimate),
        "se": float(se),
        "df": float(df),
        "lower_bound": float(lower_bound),
        "upper_bound": float(upper_bound),
        "t_lower": float(t1),
        "p_lower": p1,
        "t_upper": float(t2),
        "p_upper": p2,
        "p_value": p_overall,
        "alpha": alpha,
        "ci_level": float(1.0 - 2.0 * alpha),
        "ci_low": float(ci_low),
        "ci_high": float(ci_high),
        "equivalent": equivalent,
        "decision": "Reject H0 (Equivalence claimed)" if equivalent else "Fail to reject H0 (Cannot claim equivalence)",
    }


def equivalence_tost_1sample(
    values: Sequence[Any],
    variable_name: str,
    lower_bound: float,
    upper_bound: float,
    target: float = 0.0,
    alpha: float = 0.05,
) -> dict[str, Any]:
    """1-Sample Equivalence Test (TOST) on (Mean - Target) within (lower_bound, upper_bound)."""
    arr, n_missing = parse_numeric_series(
        values, column_label=variable_name, min_valid=2, require_nonzero_variance=True
    )
    n = int(arr.size)
    mean_val = float(np.mean(arr))
    sd_val = float(np.std(arr, ddof=1))
    se = sd_val / math.sqrt(n)
    res = _tost_core(mean_val - target, se, float(n - 1), lower_bound, upper_bound, alpha)
    res.update(
        {
            "test": "1-Sample Equivalence Test (TOST)",
            "variable": variable_name,
            "n": n,
            "n_missing": n_missing,
            "sample_mean": mean_val,
            "sample_stdev": sd_val,
            "target": float(target),
            "h0": f"Mean - Target <= {lower_bound:g} or Mean - Target >= {upper_bound:g}",
            "h1": f"{lower_bound:g} < Mean - Target < {upper_bound:g}",
        }
    )
    return res


def equivalence_tost_2sample(
    sample1: Sequence[Any],
    sample2: Sequence[Any],
    lower_bound: float,
    upper_bound: float,
    label1: str = "Sample 1",
    label2: str = "Sample 2",
    alpha: float = 0.05,
    equal_var: bool = False,
) -> dict[str, Any]:
    """2-Sample Equivalence Test (TOST) on (Mean1 - Mean2) within (lower_bound, upper_bound)."""
    a1, m1, label1, a2, m2, label2 = resolve_two_sample_inputs(
        sample1,
        sample2,
        label1=label1,
        label2=label2,
        min_valid=2,
        require_nonzero_variance=True,
    )
    n1, n2 = int(a1.size), int(a2.size)
    mean1, mean2 = float(np.mean(a1)), float(np.mean(a2))
    v1, v2 = float(np.var(a1, ddof=1)), float(np.var(a2, ddof=1))

    if equal_var:
        df = float(n1 + n2 - 2)
        sp2 = ((n1 - 1) * v1 + (n2 - 1) * v2) / df
        se = math.sqrt(sp2 * (1.0 / n1 + 1.0 / n2))
    else:
        s1_n, s2_n = v1 / n1, v2 / n2
        se = math.sqrt(s1_n + s2_n)
        df = ((s1_n + s2_n) ** 2) / (((s1_n ** 2) / (n1 - 1)) + ((s2_n ** 2) / (n2 - 1)))

    res = _tost_core(mean1 - mean2, se, df, lower_bound, upper_bound, alpha)
    res.update(
        {
            "test": "2-Sample Equivalence Test (TOST)",
            "label1": label1,
            "label2": label2,
            "n1": n1,
            "n2": n2,
            "n_missing1": m1,
            "n_missing2": m2,
            "mean1": mean1,
            "mean2": mean2,
            "stdev1": math.sqrt(v1),
            "stdev2": math.sqrt(v2),
            "equal_var": equal_var,
            "h0": f"Mean1 - Mean2 <= {lower_bound:g} or Mean1 - Mean2 >= {upper_bound:g}",
            "h1": f"{lower_bound:g} < Mean1 - Mean2 < {upper_bound:g}",
        }
    )
    return res


def equivalence_tost_paired(
    sample1: Sequence[Any],
    sample2: Sequence[Any],
    lower_bound: float,
    upper_bound: float,
    label1: str = "Sample 1",
    label2: str = "Sample 2",
    alpha: float = 0.05,
) -> dict[str, Any]:
    """Paired Equivalence Test (TOST) on Mean(Sample 1 - Sample 2)."""
    a1, a2, n_missing_pairs = parse_paired_series(sample1, sample2, x_label=label1, y_label=label2, min_valid=2)
    diffs = a1 - a2
    if float(np.ptp(diffs)) == 0.0:
        raise ValidationError("All paired differences are identical; standard error is zero.")
    n = int(diffs.size)
    mean_d = float(np.mean(diffs))
    sd_d = float(np.std(diffs, ddof=1))
    se = sd_d / math.sqrt(n)
    res = _tost_core(mean_d, se, float(n - 1), lower_bound, upper_bound, alpha)
    res.update(
        {
            "test": "Paired Equivalence Test (TOST)",
            "label1": label1,
            "label2": label2,
            "n_pairs": n,
            "n_missing_pairs": n_missing_pairs,
            "mean_diff": mean_d,
            "stdev_diff": sd_d,
            "h0": f"Mean(Diff) <= {lower_bound:g} or Mean(Diff) >= {upper_bound:g}",
            "h1": f"{lower_bound:g} < Mean(Diff) < {upper_bound:g}",
        }
    )
    return res
