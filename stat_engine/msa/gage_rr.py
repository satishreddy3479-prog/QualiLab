"""Crossed Gage R&R (ANOVA and Xbar-R) following AIAG MSA 4th Ed. & Minitab."""

from __future__ import annotations

import math
from typing import Any, Sequence

import numpy as np
from scipy import stats

from stat_engine.minitab_constants import d2, subgroup_constants
from stat_engine.core.validation import ValidationError, is_missing


def gage_rr_crossed_anova(
    measurements: Sequence[Any],
    parts: Sequence[Any],
    operators: Sequence[Any],
    part_label: str = "Part",
    operator_label: str = "Operator",
    measurement_label: str = "Measurement",
    alpha_remove_interaction: float = 0.05,
    study_var_multiplier: float = 6.0,
    tolerance: float | None = None,
) -> dict[str, Any]:
    """Compute Crossed Gage R&R (ANOVA method) with optional interaction auto-pooling.

    Requires a balanced crossed design (each Part x Operator cell has r >= 2 replicates).
    """
    if not (len(measurements) == len(parts) == len(operators)):
        raise ValidationError("Measurement, Part, and Operator columns must have equal length.")
    if tolerance is not None and tolerance <= 0:
        raise ValidationError(f"Tolerance must be > 0; got {tolerance}.")
    if study_var_multiplier <= 0:
        raise ValidationError("Study variation multiplier must be > 0.")
    if not (0.0 <= alpha_remove_interaction <= 1.0):
        raise ValidationError("alpha_remove_interaction must be between 0 and 1.")

    rows: list[tuple[str, str, float]] = []
    part_order: list[str] = []
    op_order: list[str] = []

    for idx, (rm, rp, ro) in enumerate(zip(measurements, parts, operators), start=1):
        if is_missing(rm) or is_missing(rp) or is_missing(ro):
            raise ValidationError(
                f"Balanced Gage R&R does not allow missing values (row {idx})."
            )
        try:
            val = float(rm)
        except (TypeError, ValueError) as exc:
            raise ValidationError(
                f"Measurement row {idx} is non-numeric ('{rm}')."
            ) from exc
        if not math.isfinite(val):
            raise ValidationError(f"Measurement row {idx} is not finite.")
        p_key = str(rp).strip()
        o_key = str(ro).strip()
        if p_key not in part_order:
            part_order.append(p_key)
        if o_key not in op_order:
            op_order.append(o_key)
        rows.append((p_key, o_key, val))

    p = len(part_order)
    o = len(op_order)
    if p < 2 or o < 2:
        raise ValidationError(
            f"Crossed Gage R&R requires >= 2 parts and >= 2 operators (got {p} parts, {o} operators)."
        )

    p_idx = {k: i for i, k in enumerate(part_order)}
    o_idx = {k: j for j, k in enumerate(op_order)}

    cells: list[list[list[float]]] = [[[] for _ in range(o)] for _ in range(p)]
    for pk, ok, val in rows:
        cells[p_idx[pk]][o_idx[ok]].append(val)

    counts = {len(cells[i][j]) for i in range(p) for j in range(o)}
    if len(counts) != 1:
        raise ValidationError(
            f"Design must be balanced (equal replicates per Part x Operator cell); found cell counts {sorted(counts)}."
        )
    r = next(iter(counts))
    if r < 2:
        raise ValidationError(
            f"Each Part x Operator cell requires at least 2 replicates; got {r}."
        )

    arr = np.array(cells, dtype=np.float64)  # shape (p, o, r)
    n_total = p * o * r
    grand_mean = float(np.mean(arr))
    part_means = np.mean(arr, axis=(1, 2))
    op_means = np.mean(arr, axis=(0, 2))
    cell_means = np.mean(arr, axis=2)

    ss_part = float(o * r * np.sum((part_means - grand_mean) ** 2))
    ss_op = float(p * r * np.sum((op_means - grand_mean) ** 2))
    ss_cells = float(r * np.sum((cell_means - grand_mean) ** 2))
    ss_inter = ss_cells - ss_part - ss_op
    ss_repeat = float(np.sum((arr - cell_means[:, :, None]) ** 2))
    ss_total = ss_part + ss_op + ss_inter + ss_repeat

    df_part = p - 1
    df_op = o - 1
    df_inter = (p - 1) * (o - 1)
    df_repeat = p * o * (r - 1)
    df_total = n_total - 1

    ms_part = ss_part / df_part
    ms_op = ss_op / df_op
    ms_inter = ss_inter / df_inter
    ms_repeat = ss_repeat / df_repeat

    f_inter = (ms_inter / ms_repeat) if ms_repeat > 0.0 else None
    p_inter = float(stats.f.sf(f_inter, df_inter, df_repeat)) if f_inter is not None else None
    f_part_full = (ms_part / ms_inter) if ms_inter > 0.0 else None
    p_part_full = float(stats.f.sf(f_part_full, df_part, df_inter)) if f_part_full is not None else None
    f_op_full = (ms_op / ms_inter) if ms_inter > 0.0 else None
    p_op_full = float(stats.f.sf(f_op_full, df_op, df_inter)) if f_op_full is not None else None

    anova_with_interaction = [
        {"source": part_label, "df": df_part, "ss": ss_part, "ms": ms_part, "f_value": f_part_full, "p_value": p_part_full},
        {"source": operator_label, "df": df_op, "ss": ss_op, "ms": ms_op, "f_value": f_op_full, "p_value": p_op_full},
        {"source": f"{part_label} * {operator_label}", "df": df_inter, "ss": ss_inter, "ms": ms_inter, "f_value": f_inter, "p_value": p_inter},
        {"source": "Repeatability", "df": df_repeat, "ss": ss_repeat, "ms": ms_repeat, "f_value": None, "p_value": None},
        {"source": "Total", "df": df_total, "ss": ss_total, "ms": None, "f_value": None, "p_value": None},
    ]

    # Minitab removes Part*Operator interaction only when alpha > 0 and p >= alpha;
    # alpha = 0 explicitly disables pooling (keeps full Two-Way ANOVA model).
    pooled = (
        alpha_remove_interaction > 0.0
        and p_inter is not None
        and p_inter >= alpha_remove_interaction
    )
    anova_without_interaction = None

    if pooled:
        ss_err_pool = ss_inter + ss_repeat
        df_err_pool = df_inter + df_repeat
        ms_err_pool = ss_err_pool / df_err_pool
        f_part_pool = (ms_part / ms_err_pool) if ms_err_pool > 0.0 else None
        p_part_pool = float(stats.f.sf(f_part_pool, df_part, df_err_pool)) if f_part_pool is not None else None
        f_op_pool = (ms_op / ms_err_pool) if ms_err_pool > 0.0 else None
        p_op_pool = float(stats.f.sf(f_op_pool, df_op, df_err_pool)) if f_op_pool is not None else None

        anova_without_interaction = [
            {"source": part_label, "df": df_part, "ss": ss_part, "ms": ms_part, "f_value": f_part_pool, "p_value": p_part_pool},
            {"source": operator_label, "df": df_op, "ss": ss_op, "ms": ms_op, "f_value": f_op_pool, "p_value": p_op_pool},
            {"source": "Repeatability", "df": df_err_pool, "ss": ss_err_pool, "ms": ms_err_pool, "f_value": None, "p_value": None},
            {"source": "Total", "df": df_total, "ss": ss_total, "ms": None, "f_value": None, "p_value": None},
        ]

        var_repeat = ms_err_pool
        var_op = max(0.0, (ms_op - ms_err_pool) / (p * r))
        var_inter = 0.0
        var_part = max(0.0, (ms_part - ms_err_pool) / (o * r))
    else:
        var_repeat = ms_repeat
        var_inter = max(0.0, (ms_inter - ms_repeat) / r)
        var_op = max(0.0, (ms_op - ms_inter) / (p * r))
        var_part = max(0.0, (ms_part - ms_inter) / (o * r))

    var_reprod = var_op + var_inter
    var_grr = var_repeat + var_reprod
    var_total = var_grr + var_part
    if var_total <= 0.0:
        raise ValidationError("Total variance in Gage R&R study is 0.")

    sd_total = math.sqrt(var_total)
    sv_total = study_var_multiplier * sd_total

    def _row(name: str, vc: float, include_inter: bool = True) -> dict[str, Any] | None:
        if not include_inter:
            return None
        sd = math.sqrt(vc)
        sv = study_var_multiplier * sd
        return {
            "source": name,
            "var_comp": vc,
            "pct_contribution": 100.0 * vc / var_total,
            "stdev": sd,
            "study_var": sv,
            "pct_study_var": 100.0 * sv / sv_total if sv_total > 0 else 0.0,
            "pct_tolerance": (100.0 * sv / tolerance) if tolerance is not None else None,
        }

    comp_rows = [
        _row("Total Gage R&R", var_grr),
        _row("  Repeatability", var_repeat),
        _row("  Reproducibility", var_reprod),
        _row(f"    {operator_label}", var_op),
        _row(f"    {part_label} * {operator_label}", var_inter, include_inter=not pooled),
        _row("Part-To-Part", var_part),
        _row("Total Variation", var_total),
    ]
    comp_rows = [row for row in comp_rows if row is not None]

    sd_part = math.sqrt(var_part)
    sd_grr = math.sqrt(var_grr)
    ndc = max(1, int(math.floor(1.41 * (sd_part / sd_grr)))) if sd_grr > 0.0 else None

    # 6-Panel Chart Data
    # Cell ranges and means ordered by Operator -> Part
    cell_ranges = np.ptp(arr, axis=2)  # (p, o)
    r_bar_all = float(np.mean(cell_ranges))
    sc = subgroup_constants(r)
    r_ucl = sc.D4 * r_bar_all
    r_lcl = sc.D3 * r_bar_all
    x_ucl = grand_mean + sc.A2 * r_bar_all
    x_lcl = grand_mean - sc.A2 * r_bar_all

    op_series = []
    for j, op_name in enumerate(op_order):
        op_series.append(
            {
                "operator": op_name,
                "parts": part_order,
                "cell_means": [float(cell_means[i, j]) for i in range(p)],
                "cell_ranges": [float(cell_ranges[i, j]) for i in range(p)],
                "operator_mean": float(op_means[j]),
            }
        )

    part_points = [
        {
            "part": part_order[i],
            "mean": float(part_means[i]),
            "values": arr[i].ravel().tolist(),
        }
        for i in range(p)
    ]

    return {
        "study": "Gage R&R Study (Crossed - ANOVA)",
        "measurement": measurement_label,
        "part_label": part_label,
        "operator_label": operator_label,
        "n_parts": p,
        "n_operators": o,
        "n_replicates": r,
        "n_total": n_total,
        "alpha_remove_interaction": alpha_remove_interaction,
        "interaction_pooled": pooled,
        "study_var_multiplier": study_var_multiplier,
        "tolerance": tolerance,
        "anova_with_interaction": anova_with_interaction,
        "anova_without_interaction": anova_without_interaction,
        "components": comp_rows,
        "ndc": ndc,
        "charts": {
            "r_chart": {"cl": r_bar_all, "ucl": r_ucl, "lcl": r_lcl},
            "xbar_chart": {"cl": grand_mean, "ucl": x_ucl, "lcl": x_lcl},
            "by_operator": op_series,
            "by_part": part_points,
        },
    }
