"""SPC Control Charts (I-MR, Xbar-R, Xbar-S) and 8 Nelson / Western Electric tests.

All limits and sigma estimates follow Montgomery and Minitab defaults using
authoritative constants from stat_engine.minitab_constants.
"""

from __future__ import annotations

import math
from typing import Any, Sequence

import numpy as np

from stat_engine.minitab_constants import c4, d2, d4, subgroup_constants
from stat_engine.core.validation import (
    ValidationError,
    consecutive_moving_ranges,
    is_missing,
    parse_numeric_rows,
    parse_numeric_series,
)

NELSON_TEST_DESCRIPTIONS: dict[int, str] = {
    1: "1 point more than 3.00 standard deviations from center line",
    2: "9 points in a row on same side of center line",
    3: "6 points in a row, all increasing or all decreasing",
    4: "14 points in a row, alternating up and down",
    5: "2 out of 3 points > 2 standard deviations from center line (same side)",
    6: "4 out of 5 points > 1 standard deviation from center line (same side)",
    7: "15 points in a row within 1 standard deviation of center line (either side)",
    8: "8 points in a row > 1 standard deviation from center line (either side)",
}


def evaluate_nelson_rules(
    values: Sequence[float],
    cl: float,
    sigma_per_point: Sequence[float] | float,
    enabled_tests: Sequence[int] = (1, 2, 3, 4, 5, 6, 7, 8),
    nelson_k: dict[int, float] | None = None,
) -> list[dict[str, Any]]:
    """Evaluate Nelson tests 1-8 on a plotted chart series with optional custom K thresholds.

    Returns a list of violations: {index (0-based), point (1-based), tests: [int, ...]}.
    """
    v_arr = np.asarray(values, dtype=np.float64)
    n = int(v_arr.size)
    if n == 0:
        return []
    if isinstance(sigma_per_point, (int, float)):
        s_val = float(sigma_per_point)
        z_arr = (v_arr - cl) / s_val if s_val > 0.0 else np.zeros(n, dtype=np.float64)
    else:
        sig_arr = np.asarray(sigma_per_point, dtype=np.float64)
        if sig_arr.size != n:
            raise ValidationError("sigma_per_point length must match plotted series length.")
        z_arr = np.where(sig_arr > 0.0, (v_arr - cl) / np.where(sig_arr > 0.0, sig_arr, 1.0), 0.0)

    kmap = {1: 3.0, 2: 9, 3: 6, 4: 14, 5: 2, 6: 4, 7: 15, 8: 8}
    if nelson_k:
        for t_id, kv in nelson_k.items():
            try:
                ti = int(t_id)
                fv = float(kv)
                if math.isfinite(fv) and fv > 0:
                    kmap[ti] = fv
            except (TypeError, ValueError):
                pass

    enabled = set(enabled_tests)
    swv = np.lib.stride_tricks.sliding_window_view
    test_masks: dict[int, np.ndarray] = {}

    if 1 in enabled:
        k1 = float(kmap[1])
        test_masks[1] = np.abs(z_arr) > k1

    k2 = max(2, int(round(kmap[2])))
    if 2 in enabled and n >= k2:
        m2 = np.zeros(n, dtype=bool)
        wk = swv(z_arr, k2)
        m2[k2 - 1 :] = (wk > 0.0).all(axis=1) | (wk < 0.0).all(axis=1)
        test_masks[2] = m2

    k3 = max(3, int(round(kmap[3])))
    if 3 in enabled and n >= k3:
        m3 = np.zeros(n, dtype=bool)
        dk = swv(np.diff(v_arr), k3 - 1)
        m3[k3 - 1 :] = (dk > 0.0).all(axis=1) | (dk < 0.0).all(axis=1)
        test_masks[3] = m3

    k4 = max(4, int(round(kmap[4])))
    if 4 in enabled and n >= k4:
        m4 = np.zeros(n, dtype=bool)
        diffs = np.diff(v_arr)
        pk = swv(diffs[:-1] * diffs[1:], k4 - 2)
        m4[k4 - 1 :] = (pk < 0.0).all(axis=1)
        test_masks[4] = m4

    k5 = max(2, int(round(kmap[5])))
    if 5 in enabled and n >= k5 + 1:
        m5 = np.zeros(n, dtype=bool)
        w = swv(z_arr, k5 + 1)
        m5[k5:] = (((w > 2.0).sum(axis=1) >= k5) & (z_arr[k5:] > 2.0)) | (
            ((w < -2.0).sum(axis=1) >= k5) & (z_arr[k5:] < -2.0)
        )
        test_masks[5] = m5

    k6 = max(2, int(round(kmap[6])))
    if 6 in enabled and n >= k6 + 1:
        m6 = np.zeros(n, dtype=bool)
        w = swv(z_arr, k6 + 1)
        m6[k6:] = (((w > 1.0).sum(axis=1) >= k6) & (z_arr[k6:] > 1.0)) | (
            ((w < -1.0).sum(axis=1) >= k6) & (z_arr[k6:] < -1.0)
        )
        test_masks[6] = m6

    k7 = max(3, int(round(kmap[7])))
    if 7 in enabled and n >= k7:
        m7 = np.zeros(n, dtype=bool)
        m7[k7 - 1 :] = (swv(np.abs(z_arr), k7) < 1.0).all(axis=1)
        test_masks[7] = m7

    k8 = max(3, int(round(kmap[8])))
    if 8 in enabled and n >= k8:
        m8 = np.zeros(n, dtype=bool)
        m8[k8 - 1 :] = (swv(np.abs(z_arr), k8) > 1.0).all(axis=1)
        test_masks[8] = m8

    if not test_masks:
        return []

    any_hit = np.zeros(n, dtype=bool)
    for mask in test_masks.values():
        any_hit |= mask

    active_tests = sorted(test_masks.keys())
    return [
        {
            "index": int(i),
            "point": int(i) + 1,
            "tests": [t for t in active_tests if test_masks[t][i]],
            "descriptions": [NELSON_TEST_DESCRIPTIONS[t] for t in active_tests if test_masks[t][i]],
        }
        for i in np.flatnonzero(any_hit)
    ]


def _estimate_imr_params(
    arr: np.ndarray,
    rows: np.ndarray,
    mr_length: int,
    estimate_method: str,
    use_unbiasing: bool,
    omit_mask: np.ndarray | None,
    historical_mean: float | None,
    historical_sigma: float | None,
) -> tuple[float, float, float]:
    """Return (x_bar, mr_bar_or_Disp, sigma_within) honoring estimation/omission/parameters.

    Moving ranges are taken only over adjacent worksheet rows: a range that spans a missing row
    or an omitted point is excluded from the estimate (Minitab convention).
    """
    keep = ~omit_mask if omit_mask is not None else np.ones(arr.size, dtype=bool)
    if int(np.sum(keep)) < mr_length:
        raise ValidationError("Too many points omitted; insufficient observations to estimate parameters.")

    x_bar = float(historical_mean) if historical_mean is not None else float(np.mean(arr[keep]))
    const = subgroup_constants(mr_length)
    mr_all = consecutive_moving_ranges(arr, rows, mr_length, exclude=omit_mask)
    mr_est = mr_all[~np.isnan(mr_all)]

    if historical_sigma is not None:
        if historical_sigma <= 0.0:
            raise ValidationError("Historical standard deviation must be > 0.")
        sigma_within = float(historical_sigma)
        mr_bar_out = sigma_within * const.d2
        return x_bar, mr_bar_out, sigma_within

    if mr_est.size == 0:
        raise ValidationError("No moving ranges can be formed: every pair of adjacent rows has a missing or omitted value.")
    mr_bar = float(np.mean(mr_est))

    method = (estimate_method or "avg_mr").lower()
    if method == "med_mr":
        mr_med = float(np.median(mr_est))
        div = d4(mr_length) if use_unbiasing else 1.0
        sigma_within = mr_med / div
        mr_bar_out = mr_med
    elif method == "mssd":
        d1 = consecutive_moving_ranges(arr, rows, 2, exclude=omit_mask)
        d1 = d1[~np.isnan(d1)]
        mssd_sd = math.sqrt(float(np.mean(d1**2)) / 2.0)
        sigma_within = (mssd_sd / c4(int(d1.size) + 1)) if use_unbiasing else mssd_sd
        mr_bar_out = sigma_within * const.d2
    else:
        div = const.d2 if use_unbiasing else 1.0
        sigma_within = mr_bar / div
        mr_bar_out = mr_bar

    if sigma_within <= 0.0:
        raise ValidationError("Estimated moving range / sigma is 0; cannot compute control limits.")
    return x_bar, mr_bar_out, sigma_within


def _parse_stage_runs(
    raw_values: Sequence[Any],
    stage_col: Sequence[Any],
    variable_name: str,
) -> tuple[np.ndarray, np.ndarray, list[tuple[str, int, int]], int]:
    """Filter (value, stage) rows and split into contiguous stage runs (start, end exclusive).

    Also returns the 0-based worksheet row of each kept value.
    """
    if len(raw_values) != len(stage_col):
        raise ValidationError("Data column and Stage column must have equal length.")
    vals: list[float] = []
    rows: list[int] = []
    stages: list[str] = []
    missing = 0
    for idx, (rv, st) in enumerate(zip(raw_values, stage_col), start=1):
        if is_missing(rv):
            missing += 1
            continue
        try:
            num = float(rv)
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Column '{variable_name}' row {idx} contains non-numeric value '{rv}'.") from exc
        if not math.isfinite(num):
            raise ValidationError(f"Column '{variable_name}' row {idx} is not finite.")
        st_lbl = "(blank)" if is_missing(st) else str(st).strip()
        vals.append(num)
        rows.append(idx - 1)
        stages.append(st_lbl)
    if len(vals) < 2:
        raise ValidationError("Need at least 2 valid observations with Stage column.")
    runs: list[tuple[str, int, int]] = []
    start = 0
    cur = stages[0]
    for i in range(1, len(stages)):
        if stages[i] != cur:
            runs.append((cur, start, i))
            start = i
            cur = stages[i]
    runs.append((cur, start, len(stages)))
    return np.asarray(vals, dtype=np.float64), np.asarray(rows, dtype=np.int64), runs, missing


def _nelson_on_valid(values: np.ndarray, cl: float, sigma: float, tests: Sequence[int], nelson_k: dict[int, float] | None) -> list[dict[str, Any]]:
    """Nelson tests on a series that may contain NaN gaps; returned indices refer to the full series."""
    idx = np.flatnonzero(~np.isnan(values))
    if idx.size == 0 or not tests:
        return []
    found = evaluate_nelson_rules(values[idx].tolist(), cl, sigma, tests, nelson_k=nelson_k)
    return [{**v, "index": int(idx[v["index"]])} for v in found]


def _maybe_boxcox_spc_values(
    values: Sequence[Any],
    variable_name: str,
    transform: str,
    boxcox_mode: str,
    boxcox_lambda: float | None,
) -> tuple[Sequence[Any], dict[str, Any] | None]:
    """Optionally apply Box-Cox power transformation while preserving missing-value positions."""
    if (transform or "none").lower() != "boxcox":
        return values, None
    from stat_engine.capability.normal import _apply_boxcox_capability

    arr, _ = parse_numeric_series(values, column_label=variable_name, min_valid=2)
    trans, _, _, _, info = _apply_boxcox_capability(arr, None, None, None, boxcox_mode, boxcox_lambda)
    tx_iter = iter(trans.tolist())
    mapped = [None if is_missing(v) else next(tx_iter) for v in values]
    return mapped, info


def compute_imr_chart(
    values: Sequence[Any],
    variable_name: str,
    mr_length: int = 2,
    enabled_tests: Sequence[int] = (1, 2, 3, 4, 5, 6, 7, 8),
    estimate_method: str = "avg_mr",
    use_unbiasing: bool = True,
    historical_mean: float | None = None,
    historical_sigma: float | None = None,
    omit_points: Sequence[int] | None = None,
    nelson_k: dict[int, float] | None = None,
    stage_col: Sequence[Any] | None = None,
    transform: str = "none",
    boxcox_mode: str = "optimal",
    boxcox_lambda: float | None = None,
) -> dict[str, Any]:
    """Compute an Individuals & Moving Range (I-MR) chart.

    Points are numbered by worksheet row (so a flagged point can be found in the data), and
    a moving range is only formed between adjacent rows: blank or omitted rows break the range.
    `omit_points` are worksheet row numbers (1-based) excluded from the parameter estimates.
    """
    if mr_length < 2:
        raise ValidationError(f"Moving range length must be >= 2; got {mr_length}.")

    values, boxcox_info = _maybe_boxcox_spc_values(values, variable_name, transform, boxcox_mode, boxcox_lambda)

    const = subgroup_constants(mr_length)
    omit_set = {int(p) for p in (omit_points or []) if int(p) >= 1}

    if stage_col is not None:
        arr, rows, runs, n_missing = _parse_stage_runs(values, stage_col, variable_name)
    else:
        arr, rows, n_missing = parse_numeric_rows(values, column_label=variable_name, min_valid=2)
        runs = [("Overall", 0, int(arr.size))]

    n = int(arr.size)
    if n < mr_length:
        raise ValidationError(
            f"Need at least {mr_length} valid observations for MR length {mr_length}; got {n}."
        )
    row_numbers = (rows + 1).tolist()
    omit_mask_all = np.array([(int(r) + 1) in omit_set for r in rows], dtype=bool) if omit_set else None

    # Plotted moving ranges never span a stage change or a missing row
    mr_arr = np.full(n, np.nan, dtype=np.float64)
    for _lbl, start, end in runs:
        mr_arr[start:end] = consecutive_moving_ranges(arr[start:end], rows[start:end], mr_length)
    mr_vals: list[float | None] = [None if math.isnan(v) else float(v) for v in mr_arr]
    mr_tests = [t for t in enabled_tests if t in (1, 2, 3, 4)]

    def _with_rows(viol: list[dict[str, Any]], extra: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        return [{**v, "point": row_numbers[v["index"]], **(extra or {})} for v in viol]

    if len(runs) == 1 and stage_col is None:
        x_bar, mr_bar, sigma_within = _estimate_imr_params(
            arr, rows, mr_length, estimate_method, use_unbiasing, omit_mask_all, historical_mean, historical_sigma
        )
        i_ucl = x_bar + 3.0 * sigma_within
        i_lcl = x_bar - 3.0 * sigma_within
        mr_ucl = const.D4 * mr_bar
        mr_lcl = const.D3 * mr_bar
        mr_sigma = (const.d3 / const.d2) * mr_bar

        i_violations = _with_rows(evaluate_nelson_rules(arr.tolist(), x_bar, sigma_within, enabled_tests, nelson_k=nelson_k))
        mr_violations = _with_rows(_nelson_on_valid(mr_arr, mr_bar, mr_sigma, mr_tests, nelson_k))
        cl_series = [x_bar] * n
        ucl_series = [i_ucl] * n
        lcl_series = [i_lcl] * n
        mr_cl_series: list[float | None] = [None if v is None else mr_bar for v in mr_vals]
        mr_ucl_series: list[float | None] = [None if v is None else mr_ucl for v in mr_vals]
        mr_lcl_series: list[float | None] = [None if v is None else mr_lcl for v in mr_vals]
        stage_summaries = None
    else:
        cl_series = [0.0] * n
        ucl_series = [0.0] * n
        lcl_series = [0.0] * n
        mr_cl_series = [None] * n
        mr_ucl_series = [None] * n
        mr_lcl_series = [None] * n
        i_violations = []
        mr_violations = []
        stage_summaries = []
        for s_label, start, end in runs:
            seg = arr[start:end]
            seg_rows = rows[start:end]
            if seg.size < mr_length:
                raise ValidationError(
                    f"Stage '{s_label}' has only {seg.size} observation(s); need >= {mr_length}."
                )
            seg_omit = omit_mask_all[start:end] if omit_mask_all is not None else None
            xb, mrb, sig = _estimate_imr_params(
                seg, seg_rows, mr_length, estimate_method, use_unbiasing, seg_omit, historical_mean, historical_sigma
            )
            iu, il = xb + 3.0 * sig, xb - 3.0 * sig
            mu, ml = const.D4 * mrb, const.D3 * mrb
            msig = (const.d3 / const.d2) * mrb
            for k_idx in range(start, end):
                cl_series[k_idx] = xb
                ucl_series[k_idx] = iu
                lcl_series[k_idx] = il
                if mr_vals[k_idx] is not None:
                    mr_cl_series[k_idx] = mrb
                    mr_ucl_series[k_idx] = mu
                    mr_lcl_series[k_idx] = ml
            v_seg = evaluate_nelson_rules(seg.tolist(), xb, sig, enabled_tests, nelson_k=nelson_k)
            i_violations += _with_rows([{**v, "index": v["index"] + start} for v in v_seg], {"stage": s_label})
            v_mr = _nelson_on_valid(mr_arr[start:end], mrb, msig, mr_tests, nelson_k)
            mr_violations += _with_rows([{**v, "index": v["index"] + start} for v in v_mr], {"stage": s_label})
            stage_summaries.append({
                "stage": s_label,
                "start_point": row_numbers[start],
                "end_point": row_numbers[end - 1],
                "n": int(seg.size),
                "cl": xb,
                "ucl": iu,
                "lcl": il,
                "sigma_within": sig,
                "mr_cl": mrb,
                "mr_ucl": mu,
                "mr_lcl": ml,
            })
        x_bar = stage_summaries[-1]["cl"]
        sigma_within = stage_summaries[-1]["sigma_within"]
        i_ucl = stage_summaries[-1]["ucl"]
        i_lcl = stage_summaries[-1]["lcl"]
        mr_bar = stage_summaries[-1]["mr_cl"]
        mr_ucl = stage_summaries[-1]["mr_ucl"]
        mr_lcl = stage_summaries[-1]["mr_lcl"]

    n_mr_used = int(np.sum(~np.isnan(consecutive_moving_ranges(arr, rows, mr_length, exclude=omit_mask_all))))
    return {
        "chart_type": "I-MR",
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "n_moving_ranges": n_mr_used,
        "mr_length": mr_length,
        "estimate_method": estimate_method,
        "sigma_within": sigma_within,
        "boxcox_info": boxcox_info,
        "stages": stage_summaries,
        "individuals": {
            "points": row_numbers,
            "values": arr.tolist(),
            "cl": x_bar if stage_summaries is None else cl_series,
            "ucl": i_ucl if stage_summaries is None else ucl_series,
            "lcl": i_lcl if stage_summaries is None else lcl_series,
            "cl_series": cl_series,
            "ucl_series": ucl_series,
            "lcl_series": lcl_series,
            "sigma": sigma_within,
            "violations": i_violations,
        },
        "moving_range": {
            "points": row_numbers,
            "values": mr_vals,
            "cl": mr_bar if stage_summaries is None else mr_cl_series,
            "ucl": mr_ucl if stage_summaries is None else mr_ucl_series,
            "lcl": mr_lcl if stage_summaries is None else mr_lcl_series,
            "violations": mr_violations,
        },
    }


def _build_subgroups(
    values: Sequence[Any],
    subgroup_size: int | None,
    subgroup_col: Sequence[Any] | None,
    variable_name: str,
) -> tuple[list[str], list[np.ndarray], int, list[int], list[str]]:
    """Partition observations into subgroups by row position (fixed size) or by a subgroup column.

    Fixed size: rows 1..n form subgroup 1, rows n+1..2n subgroup 2, and so on. A blank cell only
    shrinks its own subgroup; it never shifts later observations (Minitab convention). A final
    partial block becomes a smaller subgroup.
    Subgroup column: a new subgroup starts whenever the ID changes from one row to the next.

    Returns (labels, subgroups, n_missing, first_row_of_each_subgroup, skipped_labels), where
    subgroups with fewer than 2 valid observations are skipped (no range or SD can be formed).
    """
    labels: list[str] = []
    groups: list[list[float]] = []
    first_rows: list[int] = []
    missing = 0

    if subgroup_col is not None:
        if len(values) != len(subgroup_col):
            raise ValidationError("Data column and subgroup column must have equal length.")
        prev_key: str | None = None
        for idx, (rv, sg) in enumerate(zip(values, subgroup_col), start=1):
            if is_missing(sg):
                missing += 1
                continue
            key = str(sg).strip()
            if key != prev_key:
                labels.append(key); groups.append([]); first_rows.append(idx - 1)
                prev_key = key
            if is_missing(rv):
                missing += 1
                continue
            try:
                num = float(rv)
            except (TypeError, ValueError) as exc:
                raise ValidationError(
                    f"Column '{variable_name}' row {idx} contains non-numeric value '{rv}'."
                ) from exc
            if not math.isfinite(num):
                raise ValidationError(f"Column '{variable_name}' row {idx} is not finite.")
            groups[-1].append(num)
    else:
        if subgroup_size is None or subgroup_size < 2:
            raise ValidationError("Subgroup size must be >= 2 for Xbar-R / Xbar-S charts.")
        arr, rows, missing = parse_numeric_rows(values, column_label=variable_name, min_valid=2)
        n_rows = int(rows[-1]) + 1 if rows.size else 0
        n_blocks = (n_rows + subgroup_size - 1) // subgroup_size
        for b in range(n_blocks):
            labels.append(str(b + 1)); groups.append([]); first_rows.append(b * subgroup_size)
        for v, r in zip(arr.tolist(), rows.tolist()):
            groups[int(r) // subgroup_size].append(v)

    kept_labels: list[str] = []
    kept: list[np.ndarray] = []
    kept_rows: list[int] = []
    skipped: list[str] = []
    for lbl, g, r in zip(labels, groups, first_rows):
        if len(g) >= 2:
            kept_labels.append(lbl); kept.append(np.asarray(g, dtype=np.float64)); kept_rows.append(r)
        else:
            skipped.append(lbl)
    if len(kept) < 2:
        raise ValidationError(
            "Need at least 2 subgroups with 2 or more valid observations"
            + (f" (subgroup size {subgroup_size})." if subgroup_col is None else ".")
        )
    return kept_labels, kept, missing, kept_rows, skipped


def _estimate_subgroup_params(
    sizes: list[int],
    xbars: np.ndarray,
    ranges: np.ndarray,
    stdevs: np.ndarray,
    chart_kind: str,
    estimate_method: str,
    use_unbiasing: bool,
    omit_idx: set[int],
    historical_mean: float | None,
    historical_sigma: float | None,
) -> tuple[float, float, float | None]:
    """Return (x_double_bar, sigma_within, disp_bar_override) for a set/stage of subgroups."""
    keep = [i for i in range(len(sizes)) if (i + 1) not in omit_idx]
    if not keep:
        raise ValidationError("Too many subgroups omitted; need at least 1 subgroup to estimate parameters.")
    k_sizes = [sizes[i] for i in keep]
    k_xbars = xbars[keep]
    k_ranges = ranges[keep]
    k_stdevs = stdevs[keep]
    k_total_n = sum(k_sizes)
    x_double_bar = float(historical_mean) if historical_mean is not None else float(np.sum(k_xbars * np.array(k_sizes)) / k_total_n)

    if historical_sigma is not None:
        if historical_sigma <= 0.0:
            raise ValidationError("Historical standard deviation must be > 0.")
        return x_double_bar, float(historical_sigma), None

    method = (estimate_method or "default").lower()
    if method == "default":
        method = "rbar" if chart_kind == "Xbar-R" else "pooled"

    r_bar_out: float | None = None
    if method == "rbar":
        if len(set(k_sizes)) == 1:
            n_const = k_sizes[0]
            r_bar = float(np.mean(k_ranges))
            div = d2(n_const) if use_unbiasing else 1.0
            sigma_within = r_bar / div
            r_bar_out = r_bar
        else:
            weights = np.array([s - 1 for s in k_sizes], dtype=np.float64)
            d2_vec = np.array([d2(s) if use_unbiasing else 1.0 for s in k_sizes], dtype=np.float64)
            sigma_within = float(np.sum((weights / np.sum(weights)) * (k_ranges / d2_vec)))
    elif method == "sbar":
        if len(set(k_sizes)) == 1:
            s_bar = float(np.mean(k_stdevs))
            div = c4(k_sizes[0]) if use_unbiasing else 1.0
            sigma_within = s_bar / div
        else:
            weights = np.array([s - 1 for s in k_sizes], dtype=np.float64)
            c4_vec = np.array([c4(s) if use_unbiasing else 1.0 for s in k_sizes], dtype=np.float64)
            sigma_within = float(np.sum((weights / np.sum(weights)) * (k_stdevs / c4_vec)))
    else:  # "pooled"
        df_total = sum(s - 1 for s in k_sizes)
        s_pooled = math.sqrt(sum((s - 1) * float(sd**2) for s, sd in zip(k_sizes, k_stdevs)) / df_total)
        sigma_within = (s_pooled / c4(df_total + 1)) if use_unbiasing else s_pooled

    if sigma_within <= 0.0:
        raise ValidationError("Estimated within-subgroup standard deviation is 0.")
    return x_double_bar, sigma_within, r_bar_out


def compute_subgroup_chart(
    values: Sequence[Any],
    variable_name: str,
    chart_kind: str = "Xbar-R",
    subgroup_size: int | None = None,
    subgroup_col: Sequence[Any] | None = None,
    enabled_tests: Sequence[int] = (1, 2, 3, 4, 5, 6, 7, 8),
    estimate_method: str = "default",
    use_unbiasing: bool = True,
    historical_mean: float | None = None,
    historical_sigma: float | None = None,
    omit_points: Sequence[int] | None = None,
    nelson_k: dict[int, float] | None = None,
    stage_col: Sequence[Any] | None = None,
    transform: str = "none",
    boxcox_mode: str = "optimal",
    boxcox_lambda: float | None = None,
) -> dict[str, Any]:
    """Compute Minitab-format Xbar-R or Xbar-S chart (supports equal or unequal n_i)."""
    if chart_kind not in ("Xbar-R", "Xbar-S"):
        raise ValidationError(f"Unsupported subgroup chart '{chart_kind}'; use 'Xbar-R' or 'Xbar-S'.")

    values, boxcox_info = _maybe_boxcox_spc_values(values, variable_name, transform, boxcox_mode, boxcox_lambda)

    labels, subgroups, n_missing, first_rows, skipped_subgroups = _build_subgroups(
        values, subgroup_size, subgroup_col, variable_name
    )
    if len(subgroups) < 2:
        raise ValidationError("At least 2 subgroups are required.")

    sizes = [int(g.size) for g in subgroups]
    if any(s < 2 for s in sizes):
        raise ValidationError("Every subgroup must contain at least 2 observations for Xbar-R / Xbar-S.")

    xbars = np.array([float(np.mean(g)) for g in subgroups], dtype=np.float64)
    ranges = np.array([float(np.ptp(g)) for g in subgroups], dtype=np.float64)
    stdevs = np.array([float(np.std(g, ddof=1)) for g in subgroups], dtype=np.float64)
    total_n = sum(sizes)
    omit_req = {int(p) for p in (omit_points or []) if int(p) >= 1}
    # omit_points are the subgroup numbers shown on the chart; convert to 1-based positions
    if subgroup_col is None:
        omit_set = {i + 1 for i, lbl in enumerate(labels) if int(lbl) in omit_req}
    else:
        omit_set = omit_req

    # Build contiguous subgroup stage runs if stage_col is provided
    n_sg = len(subgroups)
    stage_runs: list[tuple[str, int, int]] = []
    if stage_col is not None:
        sg_stages: list[str] = []
        if len(stage_col) != len(values):
            raise ValidationError("Data column and Stage column must have equal length.")
        # Each subgroup takes the stage of its first worksheet row
        for r in first_rows:
            st = stage_col[r]
            sg_stages.append("(blank)" if is_missing(st) else str(st).strip())
        start = 0
        cur = sg_stages[0]
        for i in range(1, n_sg):
            if sg_stages[i] != cur:
                stage_runs.append((cur, start, i))
                start = i
                cur = sg_stages[i]
        stage_runs.append((cur, start, n_sg))
    else:
        stage_runs = [("Overall", 0, n_sg)]

    def _sg_point(i: int) -> int:
        """Subgroup number shown to the user (row-block number for fixed sizes)."""
        return int(labels[i]) if subgroup_col is None else i + 1

    disp_vals = ranges.tolist() if chart_kind == "Xbar-R" else stdevs.tolist()
    disp_name = "Range" if chart_kind == "Xbar-R" else "Sample StDev"

    x_cl_series: list[float] = [0.0] * n_sg
    x_ucl: list[float] = [0.0] * n_sg
    x_lcl: list[float] = [0.0] * n_sg
    disp_cl: list[float] = [0.0] * n_sg
    disp_ucl: list[float] = [0.0] * n_sg
    disp_lcl: list[float] = [0.0] * n_sg
    x_violations: list[dict[str, Any]] = []
    disp_violations: list[dict[str, Any]] = []
    stage_summaries: list[dict[str, Any]] | None = [] if stage_col is not None else None

    x_double_bar = 0.0
    sigma_within = 0.0
    disp_bar = float(np.mean(ranges if chart_kind == "Xbar-R" else stdevs))

    for s_label, st_i, en_i in stage_runs:
        s_sizes = sizes[st_i:en_i]
        s_omit = {(p - st_i) for p in omit_set if st_i < p <= en_i}
        xdb, sig_w, r_ov = _estimate_subgroup_params(
            s_sizes,
            xbars[st_i:en_i],
            ranges[st_i:en_i],
            stdevs[st_i:en_i],
            chart_kind,
            estimate_method,
            use_unbiasing,
            s_omit,
            historical_mean,
            historical_sigma,
        )
        x_double_bar = xdb
        sigma_within = sig_w
        if r_ov is not None and stage_col is None:
            disp_bar = r_ov

        seg_sig_pt = [sig_w / math.sqrt(s) for s in s_sizes]
        seg_xu = [xdb + 3.0 * sg for sg in seg_sig_pt]
        seg_xl = [xdb - 3.0 * sg for sg in seg_sig_pt]
        if chart_kind == "Xbar-R":
            seg_dcl = [d2(s) * sig_w for s in s_sizes]
            seg_du = [subgroup_constants(s).D4 * c for s, c in zip(s_sizes, seg_dcl)]
            seg_dl = [subgroup_constants(s).D3 * c for s, c in zip(s_sizes, seg_dcl)]
        else:
            seg_dcl = [c4(s) * sig_w for s in s_sizes]
            seg_du = [subgroup_constants(s).B4 * c for s, c in zip(s_sizes, seg_dcl)]
            seg_dl = [subgroup_constants(s).B3 * c for s, c in zip(s_sizes, seg_dcl)]

        for k_loc, g_idx in enumerate(range(st_i, en_i)):
            x_cl_series[g_idx] = xdb
            x_ucl[g_idx] = seg_xu[k_loc]
            x_lcl[g_idx] = seg_xl[k_loc]
            disp_cl[g_idx] = seg_dcl[k_loc]
            disp_ucl[g_idx] = seg_du[k_loc]
            disp_lcl[g_idx] = seg_dl[k_loc]

        xv = evaluate_nelson_rules(xbars[st_i:en_i].tolist(), xdb, seg_sig_pt, enabled_tests, nelson_k=nelson_k)
        for v in xv:
            rec = {**v, "index": v["index"] + st_i, "point": _sg_point(v["index"] + st_i)}
            if stage_col is not None:
                rec["stage"] = s_label
            x_violations.append(rec)

        seg_dsigs = [(u - c) / 3.0 if u > c else 0.0 for u, c in zip(seg_du, seg_dcl)]
        if any(t in (1, 2, 3, 4) for t in enabled_tests):
            if len(set(s_sizes)) == 1:
                dv = evaluate_nelson_rules(
                    disp_vals[st_i:en_i],
                    seg_dcl[0],
                    seg_dsigs[0],
                    [t for t in enabled_tests if t in (1, 2, 3, 4)],
                    nelson_k=nelson_k,
                )
                for v in dv:
                    rec = {**v, "index": v["index"] + st_i, "point": _sg_point(v["index"] + st_i)}
                    if stage_col is not None:
                        rec["stage"] = s_label
                    disp_violations.append(rec)
            else:
                for k_loc, (val, u, l) in enumerate(zip(disp_vals[st_i:en_i], seg_du, seg_dl)):
                    if val > u or val < l:
                        disp_violations.append({
                            "index": st_i + k_loc,
                            "point": _sg_point(st_i + k_loc),
                            "tests": [1],
                            "descriptions": [NELSON_TEST_DESCRIPTIONS[1]],
                        })

        if stage_summaries is not None:
            stage_summaries.append({
                "stage": s_label,
                "start_point": st_i + 1,
                "end_point": en_i,
                "n_subgroups": en_i - st_i,
                "cl": xdb,
                "sigma_within": sig_w,
            })

    return {
        "chart_type": chart_kind,
        "variable": variable_name,
        "n_subgroups": len(subgroups),
        "total_n": total_n,
        "n_missing": n_missing,
        "equal_sizes": len(set(sizes)) == 1,
        "subgroup_sizes": sizes,
        "labels": labels,
        "first_rows": [r + 1 for r in first_rows],
        "skipped_subgroups": skipped_subgroups,
        "estimate_method": estimate_method,
        "sigma_within": sigma_within,
        "boxcox_info": boxcox_info,
        "stages": stage_summaries,
        "xbar": {
            "values": xbars.tolist(),
            "cl": x_double_bar if stage_summaries is None else x_cl_series,
            "cl_series": x_cl_series,
            "ucl": x_ucl,
            "lcl": x_lcl,
            "violations": x_violations,
        },
        "dispersion": {
            "name": disp_name,
            "values": disp_vals,
            "cl": disp_cl,
            "cl_mean": disp_bar,
            "ucl": disp_ucl,
            "lcl": disp_lcl,
            "violations": disp_violations,
        },
    }
