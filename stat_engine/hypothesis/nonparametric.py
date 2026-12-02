"""Nonparametric hypothesis tests, proportions, and Chi-Square association."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.histogram import build_grouped_plot_data, build_single_sample_plot_data
from stat_engine.core.validation import (
    ValidationError,
    is_missing,
    parse_grouped_series,
    parse_numeric_series,
    resolve_two_sample_inputs,
)

Alternative = Literal["two-sided", "less", "greater"]


def mann_whitney_test(
    sample1: Sequence[Any],
    sample2: Sequence[Any],
    label1: str = "Sample 1",
    label2: str = "Sample 2",
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    stacked: bool = False,
    include_plots: bool = False,
) -> dict[str, Any]:
    """Minitab Mann-Whitney U test with Hodges-Lehmann shift & CI."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError(f"Confidence must be in [0.5, 1.0); got {confidence}.")
    if stacked:
        groups, m_rows = parse_grouped_series(sample1, sample2, val_label=label1, grp_label=label2, min_per_group=2)
        if len(groups) != 2:
            raise ValidationError(f"Stacked Mann-Whitney requires exactly 2 distinct groups in '{label2}' (found {len(groups)}).")
        items = list(groups.items())
        (g1, a1), (g2, a2) = items[0], items[1]
        m1, m2, label1, label2 = m_rows, 0, str(g1), str(g2)
    else:
        a1, m1, label1, a2, m2, label2 = resolve_two_sample_inputs(
            sample1, sample2, label1=label1, label2=label2, min_valid=2
        )
    n1, n2 = int(a1.size), int(a2.size)

    # Minitab W is the sum of ranks of the first sample in the combined sorted array
    combined = np.concatenate([a1, a2])
    ranks = stats.rankdata(combined, method="average")
    w_stat = float(np.sum(ranks[:n1]))

    u_res = stats.mannwhitneyu(a1, a2, alternative=alternative, method="auto")
    p_mw = float(u_res.pvalue)
    if not math.isfinite(p_mw):
        p_mw = 1.0

    # Hodges-Lehmann median of all pairwise differences (a1_i - a2_j)
    diffs = np.sort((a1[:, None] - a2[None, :]).ravel())
    hl_est = float(np.median(diffs))

    # Count ties & tie-adjusted SD of U
    _, counts_unique = np.unique(combined, return_counts=True)
    n_ties = int(np.sum(counts_unique > 1))
    n_tot = n1 + n2
    tie_corr = float(np.sum(counts_unique**3 - counts_unique)) / (n_tot * (n_tot - 1)) if n_tot > 1 else 0.0

    total_pairs = n1 * n2
    mean_u = total_pairs / 2.0
    sd_u = math.sqrt(total_pairs * max(1e-12, (n_tot + 1) - tie_corr) / 12.0)
    if alternative == "two-sided":
        z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
        k = max(1, int(math.floor(mean_u - z_crit * sd_u + 0.5)))
        ci_low: float | None = float(diffs[max(0, k - 1)])
        ci_high: float | None = float(diffs[min(total_pairs - 1, total_pairs - k)])
    elif alternative == "greater":
        z_crit = float(stats.norm.ppf(confidence))
        k = max(1, int(math.floor(mean_u - z_crit * sd_u + 0.5)))
        ci_low = float(diffs[max(0, k - 1)])
        ci_high = None
    else:
        z_crit = float(stats.norm.ppf(confidence))
        k = max(1, int(math.floor(mean_u - z_crit * sd_u + 0.5)))
        ci_low = None
        ci_high = float(diffs[min(total_pairs - 1, total_pairs - k)])

    res_mw: dict[str, Any] = {
        "test": "Mann-Whitney",
        "alternative": alternative,
        "confidence": confidence,
        "n_ties": n_ties,
        "samples": [
            {"label": label1, "n": n1, "n_missing": m1, "median": float(np.median(a1))},
            {"label": label2, "n": n2, "n_missing": m2, "median": float(np.median(a2))},
        ],
        "hodges_lehmann_diff": hl_est,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "w_statistic": w_stat,
        "u_statistic": float(u_res.statistic),
        "p_value": p_mw,
    }
    if include_plots:
        res_mw["plot_data"] = build_grouped_plot_data([(label1, a1), (label2, a2)])
    return res_mw


def kruskal_wallis_test(
    response: Sequence[Any],
    factor: Sequence[Any],
    response_name: str = "Response",
    factor_name: str = "Factor",
    alpha: float = 0.05,
) -> dict[str, Any]:
    """Minitab Kruskal-Wallis test with tie-adjusted H, group medians, ave ranks, Z, and Dunn pairwise."""
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")
    grouped, n_missing = parse_grouped_series(
        response, factor, val_label=response_name, grp_label=factor_name, min_per_group=1
    )
    if len(grouped) < 2:
        raise ValidationError("Kruskal-Wallis requires at least 2 factor levels.")

    labels = list(grouped.keys())
    arrays = [grouped[k] for k in labels]
    ns = [int(a.size) for a in arrays]
    n_total = sum(ns)

    combined = np.concatenate(arrays)
    ranks = stats.rankdata(combined, method="average")
    overall_mean_rank = (n_total + 1) / 2.0

    group_rows = []
    offset = 0
    for lbl, a in zip(labels, arrays):
        ni = int(a.size)
        grp_ranks = ranks[offset : offset + ni]
        offset += ni
        ave_rank = float(np.mean(grp_ranks))
        z_denom = math.sqrt((n_total + 1) * (n_total - ni) / (12.0 * ni)) if n_total > ni else 1.0
        z_minitab = (ave_rank - overall_mean_rank) / z_denom
        group_rows.append(
            {
                "level": lbl,
                "n": ni,
                "median": float(np.median(a)),
                "ave_rank": ave_rank,
                "z_value": float(z_minitab),
            }
        )

    try:
        h_stat, p_val = stats.kruskal(*arrays)
    except ValueError as exc:
        raise ValidationError("All observations are identical across groups; Kruskal-Wallis H statistic is undefined.") from exc
    if not (math.isfinite(float(h_stat)) and math.isfinite(float(p_val))):
        raise ValidationError("All observations are identical across groups; Kruskal-Wallis H statistic is undefined.")
    # Unadjusted H = (12 / (N(N+1))) * sum(ni * (R_i_bar - (N+1)/2)^2)
    h_unadj = (12.0 / (n_total * (n_total + 1))) * sum(
        row["n"] * (row["ave_rank"] - overall_mean_rank) ** 2 for row in group_rows
    )

    _, uniq_counts = np.unique(combined, return_counts=True)
    n_ties = int(np.sum(uniq_counts > 1))
    tie_sum = float(np.sum(uniq_counts**3 - uniq_counts))
    tie_factor = (n_total * (n_total + 1) / 12.0) - (tie_sum / (12.0 * max(1, n_total - 1))) if n_total > 1 else 1.0

    # Dunn-Bonferroni pairwise comparisons when >= 2 groups
    k = len(labels)
    n_pairs = k * (k - 1) // 2
    pairwise = []
    for i in range(k):
        for j in range(i + 1, k):
            diff_rank = group_rows[i]["ave_rank"] - group_rows[j]["ave_rank"]
            se_dunn = math.sqrt(max(1e-12, tie_factor) * (1.0 / ns[i] + 1.0 / ns[j]))
            z_dunn = diff_rank / se_dunn
            p_raw = float(2.0 * stats.norm.sf(abs(z_dunn)))
            pairwise.append({
                "comparison": f"{labels[i]} - {labels[j]}",
                "diff_mean_rank": float(diff_rank),
                "z_value": float(z_dunn),
                "p_raw": p_raw,
                "p_adjusted": min(1.0, p_raw * max(1, n_pairs)),
            })

    return {
        "test": "Kruskal-Wallis",
        "response": response_name,
        "factor": factor_name,
        "n_total": n_total,
        "n_missing": n_missing,
        "n_ties": n_ties,
        "alpha": alpha,
        "overall_ave_rank": overall_mean_rank,
        "groups": group_rows,
        "df": len(labels) - 1,
        "h_unadjusted": float(h_unadj),
        "h_adjusted_ties": float(h_stat),
        "p_value": float(p_val),
        "pairwise": pairwise,
    }


def wilcoxon_signed_rank(
    values: Sequence[Any],
    variable_name: str,
    hypothesized_median: float = 0.0,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    include_plots: bool = False,
) -> dict[str, Any]:
    """1-Sample Wilcoxon Signed-Rank test with Hodges-Lehmann Walsh median & CI."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError(f"Confidence must be in [0.5, 1.0); got {confidence}.")
    arr, n_missing = parse_numeric_series(values, column_label=variable_name, min_valid=2)
    diffs = arr - hypothesized_median
    nonzero = diffs[diffs != 0.0]
    n_test = int(nonzero.size)
    if n_test < 2:
        raise ValidationError("At least 2 observations different from hypothesized median are required.")

    res = stats.wilcoxon(nonzero, alternative=alternative, method="auto")

    # Walsh averages (arr_i + arr_j)/2 for i <= j
    i_idx, j_idx = np.triu_indices(arr.size)
    walsh = np.sort(0.5 * (arr[i_idx] + arr[j_idx]))
    hl_median = float(np.median(walsh))

    m_walsh = walsh.size
    mean_w = n_test * (n_test + 1) / 4.0
    sd_w = math.sqrt(n_test * (n_test + 1) * (2 * n_test + 1) / 24.0)
    if alternative == "two-sided":
        z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
        k = max(1, int(math.floor(mean_w - z_crit * sd_w + 0.5)))
        ci_low: float | None = float(walsh[max(0, k - 1)])
        ci_high: float | None = float(walsh[min(m_walsh - 1, m_walsh - k)])
    elif alternative == "greater":
        z_crit = float(stats.norm.ppf(confidence))
        k = max(1, int(math.floor(mean_w - z_crit * sd_w + 0.5)))
        ci_low = float(walsh[max(0, k - 1)])
        ci_high = None
    else:
        z_crit = float(stats.norm.ppf(confidence))
        k = max(1, int(math.floor(mean_w - z_crit * sd_w + 0.5)))
        ci_low = None
        ci_high = float(walsh[min(m_walsh - 1, m_walsh - k)])

    out_w: dict[str, Any] = {
        "test": "1-Sample Wilcoxon",
        "variable": variable_name,
        "alternative": alternative,
        "n": int(arr.size),
        "n_for_test": n_test,
        "n_missing": n_missing,
        "hypothesized_median": hypothesized_median,
        "estimated_median": hl_median,
        "confidence": confidence,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "w_statistic": float(res.statistic),
        "p_value": float(res.pvalue),
    }
    if include_plots:
        out_w["plot_data"] = build_single_sample_plot_data(
            arr, variable_name, reference_value=hypothesized_median
        )
    return out_w


def chi_square_association(
    rows_col: Sequence[Any],
    cols_col: Sequence[Any],
    rows_label: str = "Rows",
    cols_label: str = "Columns",
) -> dict[str, Any]:
    """Cross-tabulation & Pearson / Likelihood Ratio Chi-Square test."""
    if len(rows_col) != len(cols_col):
        raise ValidationError("Row and column variables must have equal length.")

    pairs: list[tuple[str, str]] = []
    row_levels: list[str] = []
    col_levels: list[str] = []
    n_missing = 0

    for rr, rc in zip(rows_col, cols_col):
        if is_missing(rr) or is_missing(rc):
            n_missing += 1
            continue
        rk, ck = str(rr).strip(), str(rc).strip()
        if rk not in row_levels:
            row_levels.append(rk)
        if ck not in col_levels:
            col_levels.append(ck)
        pairs.append((rk, ck))

    if len(row_levels) < 2 or len(col_levels) < 2:
        raise ValidationError("Chi-Square association requires at least 2 row levels and 2 column levels.")

    r_idx = {k: i for i, k in enumerate(row_levels)}
    c_idx = {k: j for j, k in enumerate(col_levels)}
    obs = np.zeros((len(row_levels), len(col_levels)), dtype=np.int64)
    for rk, ck in pairs:
        obs[r_idx[rk], c_idx[ck]] += 1

    chi2, p_pearson, dof, expected = stats.chi2_contingency(obs, correction=False)
    g2, p_lr, _, _ = stats.chi2_contingency(obs, correction=False, lambda_="log-likelihood")
    cells_lt_5 = int(np.sum(expected < 5.0))

    return {
        "test": "Chi-Square Test for Association",
        "rows_label": rows_label,
        "cols_label": cols_label,
        "row_levels": row_levels,
        "col_levels": col_levels,
        "n_total": int(np.sum(obs)),
        "n_missing": n_missing,
        "observed": obs.tolist(),
        "expected": expected.tolist(),
        "pearson_chi2": float(chi2),
        "df": int(dof),
        "pearson_p_value": float(p_pearson),
        "likelihood_ratio_g2": float(g2),
        "likelihood_ratio_p_value": float(p_lr),
        "cells_expected_lt_5": cells_lt_5,
    }


def chi_square_table(
    summary_columns: Sequence[Sequence[Any]],
    col_labels: Sequence[str] | None = None,
    row_label_col: Sequence[Any] | None = None,
    rows_label: str = "Rows",
    cols_label: str = "Columns",
) -> dict[str, Any]:
    """Cross-tabulation & Pearson / Likelihood Ratio Chi-Square test from a summarized two-way table."""
    if len(summary_columns) < 2:
        raise ValidationError("Summarized Chi-Square requires at least 2 count columns.")
    n_rows = max(len(col) for col in summary_columns)
    if n_rows < 2:
        raise ValidationError("Summarized Chi-Square requires at least 2 rows.")

    col_names = list(col_labels) if col_labels and len(col_labels) == len(summary_columns) else [
        f"Col {j + 1}" for j in range(len(summary_columns))
    ]
    valid_rows: list[list[float]] = []
    valid_row_labels: list[str] = []
    n_missing = 0

    for r in range(n_rows):
        row_vals = [col[r] if r < len(col) else None for col in summary_columns]
        if any(is_missing(v) for v in row_vals):
            n_missing += 1
            continue
        parsed: list[float] = []
        for idx, v in enumerate(row_vals):
            try:
                num = float(v)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Table cell ({r + 1}, {idx + 1}) is non-numeric ('{v}').") from exc
            if num < 0 or not math.isfinite(num):
                raise ValidationError(f"Table cell ({r + 1}, {idx + 1}) must be finite and >= 0; got {v}.")
            parsed.append(num)
        valid_rows.append(parsed)
        lbl = (
            str(row_label_col[r]).strip()
            if row_label_col is not None and r < len(row_label_col) and not is_missing(row_label_col[r])
            else f"Row {r + 1}"
        )
        valid_row_labels.append(lbl)

    if len(valid_rows) < 2:
        raise ValidationError("Summarized Chi-Square requires at least 2 complete rows.")

    obs = np.array(valid_rows, dtype=np.float64)
    if np.any(np.sum(obs, axis=1) <= 0) or np.any(np.sum(obs, axis=0) <= 0):
        raise ValidationError("Every row and column total in the contingency table must be > 0.")

    chi2, p_pearson, dof, expected = stats.chi2_contingency(obs, correction=False)
    g2, p_lr, _, _ = stats.chi2_contingency(obs, correction=False, lambda_="log-likelihood")
    cells_lt_5 = int(np.sum(expected < 5.0))

    return {
        "test": "Chi-Square Test for Association (Summarized Table)",
        "rows_label": rows_label,
        "cols_label": cols_label,
        "row_levels": valid_row_labels,
        "col_levels": col_names,
        "n_total": int(round(float(np.sum(obs)))),
        "n_missing": n_missing,
        "observed": obs.tolist(),
        "expected": expected.tolist(),
        "pearson_chi2": float(chi2),
        "df": int(dof),
        "pearson_p_value": float(p_pearson),
        "likelihood_ratio_g2": float(g2),
        "likelihood_ratio_p_value": float(p_lr),
        "cells_expected_lt_5": cells_lt_5,
    }


def one_proportion_test(
    events: int,
    trials: int,
    hypothesized_p: float = 0.5,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    method: Literal["exact", "normal"] = "exact",
) -> dict[str, Any]:
    """Exact Binomial or Normal-Approximation 1-Proportion test + CI."""
    if trials < 1 or events < 0 or events > trials:
        raise ValidationError(f"Require 0 <= events <= trials and trials >= 1 (got {events}/{trials}).")
    if not (0.0 < hypothesized_p < 1.0):
        raise ValidationError("Hypothesized proportion must be strictly in (0, 1).")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    p_hat = events / trials
    if method == "normal":
        se0 = math.sqrt(hypothesized_p * (1.0 - hypothesized_p) / trials)
        se_ci = math.sqrt(p_hat * (1.0 - p_hat) / trials)
        z_val = (p_hat - hypothesized_p) / se0 if se0 > 0 else 0.0
        if alternative == "two-sided":
            p_val = float(2.0 * stats.norm.sf(abs(z_val)))
            z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
            ci_low = max(0.0, p_hat - z_crit * se_ci)
            ci_high = min(1.0, p_hat + z_crit * se_ci)
        elif alternative == "greater":
            p_val = float(stats.norm.sf(z_val))
            z_crit = float(stats.norm.ppf(confidence))
            ci_low = max(0.0, p_hat - z_crit * se_ci)
            ci_high = 1.0
        else:
            p_val = float(stats.norm.cdf(z_val))
            z_crit = float(stats.norm.ppf(confidence))
            ci_low = 0.0
            ci_high = min(1.0, p_hat + z_crit * se_ci)
        return {
            "test": "1-Proportion (Normal Approx)",
            "method": "normal",
            "events": events,
            "trials": trials,
            "sample_p": p_hat,
            "hypothesized_p": hypothesized_p,
            "alternative": alternative,
            "confidence": confidence,
            "ci_low": ci_low,
            "ci_high": ci_high,
            "z_value": float(z_val),
            "p_value": p_val,
        }

    binom_res = stats.binomtest(events, trials, p=hypothesized_p, alternative=alternative)
    ci = binom_res.proportion_ci(confidence_level=confidence, method="exact")

    return {
        "test": "1-Proportion (Exact)",
        "method": "exact",
        "events": events,
        "trials": trials,
        "sample_p": p_hat,
        "hypothesized_p": hypothesized_p,
        "alternative": alternative,
        "confidence": confidence,
        "ci_low": float(ci.low),
        "ci_high": float(ci.high),
        "p_value": float(binom_res.pvalue),
    }


def two_proportion_test(
    events1: int,
    trials1: int,
    events2: int,
    trials2: int,
    alternative: Alternative = "two-sided",
    confidence: float = 0.95,
    use_pooled: bool = True,
) -> dict[str, Any]:
    """2-Proportion test (Normal approximation — pooled or unpooled — + Fisher's Exact P-value)."""
    if trials1 < 1 or trials2 < 1 or not (0 <= events1 <= trials1) or not (0 <= events2 <= trials2):
        raise ValidationError("Invalid events/trials for 2-Proportion test.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    p1 = events1 / trials1
    p2 = events2 / trials2
    diff = p1 - p2

    # Unpooled SE for CI
    se_ci = math.sqrt((p1 * (1.0 - p1)) / trials1 + (p2 * (1.0 - p2)) / trials2)
    z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
    ci_low = max(-1.0, diff - z_crit * se_ci)
    ci_high = min(1.0, diff + z_crit * se_ci)

    # Pooled or Unpooled SE for z-test
    p_pool = (events1 + events2) / (trials1 + trials2)
    se_test = (
        math.sqrt(p_pool * (1.0 - p_pool) * (1.0 / trials1 + 1.0 / trials2))
        if use_pooled
        else se_ci
    )
    if se_test > 0.0:
        z_val = diff / se_test
        if alternative == "two-sided":
            p_norm = float(2.0 * stats.norm.sf(abs(z_val)))
        elif alternative == "greater":
            p_norm = float(stats.norm.sf(z_val))
        else:
            p_norm = float(stats.norm.cdf(z_val))
    else:
        z_val = 0.0
        p_norm = 1.0

    table = [[events1, trials1 - events1], [events2, trials2 - events2]]
    _, p_fisher = stats.fisher_exact(table, alternative=alternative)

    return {
        "test": "2-Proportions",
        "use_pooled": use_pooled,
        "sample1": {"events": events1, "trials": trials1, "sample_p": p1},
        "sample2": {"events": events2, "trials": trials2, "sample_p": p2},
        "difference": diff,
        "confidence": confidence,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "z_value": float(z_val),
        "p_value_normal": p_norm,
        "p_value_fisher": float(p_fisher),
    }
