"""Attribute control charts (P, NP, C, U) and Time-Weighted SPC (EWMA, CUSUM).

Follows Montgomery ISQC and Minitab exact formulas.
"""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np

from stat_engine.minitab_constants import d2, d4
from stat_engine.core.validation import (
    ValidationError,
    consecutive_moving_ranges,
    is_missing,
    parse_numeric_rows,
    parse_numeric_series,
)
from stat_engine.spc.charts import NELSON_TEST_DESCRIPTIONS, evaluate_nelson_rules

AttributeKind = Literal["P", "NP", "C", "U"]


def _parse_nonneg_counts(values: Sequence[Any], label: str) -> tuple[np.ndarray, int]:
    arr, missing = parse_numeric_series(values, column_label=label, min_valid=2)
    if np.any(arr < 0):
        raise ValidationError(f"Column '{label}' cannot contain negative defect/defective counts.")
    if not np.all(np.isclose(arr, np.round(arr), atol=1e-9)):
        raise ValidationError(f"Column '{label}' must contain integer counts for attribute charts.")
    return np.round(arr), missing


def compute_attribute_chart(
    counts: Sequence[Any],
    variable_name: str,
    chart_kind: AttributeKind,
    sample_size: int | None = None,
    sample_sizes_col: Sequence[Any] | None = None,
    enabled_tests: Sequence[int] = (1, 2, 3, 4),
    historical_param: float | None = None,
    nelson_k: dict[int, float] | None = None,
) -> dict[str, Any]:
    """Compute P, NP, C, or U attribute control chart (constant or variable n_i)."""
    if chart_kind not in ("P", "NP", "C", "U"):
        raise ValidationError(f"Unsupported attribute chart '{chart_kind}'.")

    if chart_kind == "C":
        c_arr, n_missing = _parse_nonneg_counts(counts, variable_name)
        n_pts = int(c_arr.size)
        c_bar = float(historical_param) if historical_param is not None else float(np.mean(c_arr))
        if c_bar <= 0.0:
            raise ValidationError("Total defect count is 0; cannot establish C-chart control limits.")
        sigma = math.sqrt(c_bar)
        ucl = c_bar + 3.0 * sigma
        lcl = max(0.0, c_bar - 3.0 * sigma)
        violations = evaluate_nelson_rules(
            c_arr.tolist(), c_bar, sigma, [t for t in enabled_tests if t in (1, 2, 3, 4)], nelson_k=nelson_k
        )
        return {
            "chart_type": "C",
            "variable": variable_name,
            "n_points": n_pts,
            "n_missing": n_missing,
            "equal_sizes": True,
            "points": list(range(1, n_pts + 1)),
            "values": c_arr.tolist(),
            "cl": c_bar,
            "ucl": ucl,
            "lcl": lcl,
            "violations": violations,
        }

    # P, NP, or U require sample sizes (either constant sample_size or sample_sizes_col)
    if sample_sizes_col is not None:
        if len(counts) != len(sample_sizes_col):
            raise ValidationError("Defect/defective column and sample size column must have equal length.")
        valid_c: list[float] = []
        valid_n: list[float] = []
        n_missing = 0
        for idx, (rc, rn) in enumerate(zip(counts, sample_sizes_col), start=1):
            if is_missing(rc) or is_missing(rn):
                n_missing += 1
                continue
            try:
                cv = float(rc)
                nv = float(rn)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Row {idx} contains non-numeric value.") from exc
            if cv < 0 or nv <= 0 or not (math.isfinite(cv) and math.isfinite(nv)):
                raise ValidationError(f"Row {idx}: counts must be >= 0 and sample size > 0.")
            valid_c.append(cv)
            valid_n.append(nv)
        if len(valid_c) < 2:
            raise ValidationError("At least 2 valid subgroups are required.")
        c_arr = np.asarray(valid_c, dtype=np.float64)
        n_arr = np.asarray(valid_n, dtype=np.float64)
    else:
        if sample_size is None or sample_size < 1:
            raise ValidationError(f"{chart_kind} chart requires sample_size >= 1 or a sample size column.")
        c_arr, n_missing = _parse_nonneg_counts(counts, variable_name)
        n_arr = np.full(c_arr.size, float(sample_size), dtype=np.float64)

    n_pts = int(c_arr.size)
    equal_sizes = bool(np.all(n_arr == n_arr[0]))
    pts = list(range(1, n_pts + 1))

    if chart_kind in ("P", "NP"):
        if np.any(c_arr > n_arr):
            raise ValidationError(f"{chart_kind} chart requires defectives <= subgroup sample size in every row.")
        p_bar = float(historical_param) if historical_param is not None else float(np.sum(c_arr) / np.sum(n_arr))
        if p_bar <= 0.0 or p_bar >= 1.0:
            raise ValidationError(
                f"Average proportion p_bar={p_bar:.4f} must be strictly between 0 and 1 for control limits."
            )
        if chart_kind == "P":
            plotted = (c_arr / n_arr).tolist()
            sigmas = [math.sqrt(p_bar * (1.0 - p_bar) / float(ni)) for ni in n_arr]
            cl_val: float | list[float] = p_bar
            ucl_list = [min(1.0, p_bar + 3.0 * s) for s in sigmas]
            lcl_list = [max(0.0, p_bar - 3.0 * s) for s in sigmas]
        else:
            plotted = c_arr.tolist()
            sigmas = [math.sqrt(float(ni) * p_bar * (1.0 - p_bar)) for ni in n_arr]
            cl_list = [float(ni) * p_bar for ni in n_arr]
            cl_val = cl_list[0] if equal_sizes else cl_list
            ucl_list = [min(float(ni), cl_i + 3.0 * s) for ni, cl_i, s in zip(n_arr, cl_list, sigmas)]
            lcl_list = [max(0.0, cl_i - 3.0 * s) for cl_i, s in zip(cl_list, sigmas)]
    else:  # U chart
        u_bar = float(historical_param) if historical_param is not None else float(np.sum(c_arr) / np.sum(n_arr))
        if u_bar <= 0.0:
            raise ValidationError("Average defects per unit u_bar is 0; cannot compute U-chart limits.")
        plotted = (c_arr / n_arr).tolist()
        sigmas = [math.sqrt(u_bar / float(ni)) for ni in n_arr]
        cl_val = u_bar
        ucl_list = [u_bar + 3.0 * s for s in sigmas]
        lcl_list = [max(0.0, u_bar - 3.0 * s) for s in sigmas]

    if equal_sizes:
        center = cl_val if isinstance(cl_val, float) else cl_val[0]
        violations = evaluate_nelson_rules(
            plotted, center, sigmas[0], [t for t in enabled_tests if t in (1, 2, 3, 4)], nelson_k=nelson_k
        )
    else:
        violations = []
        if 1 in enabled_tests:
            for i, (val, u, l) in enumerate(zip(plotted, ucl_list, lcl_list)):
                if val > u or val < l:
                    violations.append(
                        {
                            "index": i,
                            "point": i + 1,
                            "tests": [1],
                            "descriptions": [NELSON_TEST_DESCRIPTIONS[1]],
                        }
                    )

    return {
        "chart_type": chart_kind,
        "variable": variable_name,
        "n_points": n_pts,
        "n_missing": n_missing,
        "equal_sizes": equal_sizes,
        "sample_sizes": n_arr.tolist(),
        "points": pts,
        "values": plotted,
        "cl": cl_val,
        "ucl": ucl_list[0] if equal_sizes else ucl_list,
        "lcl": lcl_list[0] if equal_sizes else lcl_list,
        "violations": violations,
    }


def _estimate_tw_sigma(arr: np.ndarray, estimate_method: str, rows: np.ndarray | None = None) -> float:
    """Within sigma for EWMA/CUSUM. Moving ranges span adjacent worksheet rows only (blank rows break them)."""
    method = (estimate_method or "avg_mr").lower()
    if rows is None:
        rows = np.arange(arr.size)
    mr = consecutive_moving_ranges(arr, rows, 2)
    mr = mr[~np.isnan(mr)]
    if method == "stdev":
        sig = float(np.std(arr, ddof=1))
    else:
        if mr.size == 0:
            raise ValidationError("No moving ranges can be formed: adjacent rows are missing.")
        sig = float(np.median(mr)) / d4(2) if method == "med_mr" else float(np.mean(mr)) / d2(2)
    if sig <= 0.0:
        raise ValidationError("Estimated within-subgroup standard deviation is 0.")
    return sig


def compute_ewma_chart(
    values: Sequence[Any],
    variable_name: str,
    weight: float = 0.2,
    sigma_multiplier: float = 3.0,
    target: float | None = None,
    known_sigma: float | None = None,
    estimate_method: str = "avg_mr",
) -> dict[str, Any]:
    """Compute Minitab-format EWMA chart using exact time-varying control limits."""
    if not (0.0 < weight <= 1.0):
        raise ValidationError(f"EWMA weight lambda must be in (0, 1]; got {weight}.")
    if sigma_multiplier <= 0.0:
        raise ValidationError("Control limit sigma multiplier must be > 0.")
    if known_sigma is not None and known_sigma <= 0.0:
        raise ValidationError("Known sigma must be > 0.")

    arr, rows, n_missing = parse_numeric_rows(values, column_label=variable_name, min_valid=2)
    n = int(arr.size)
    cl = float(np.mean(arr)) if target is None else float(target)

    sigma = float(known_sigma) if known_sigma is not None else _estimate_tw_sigma(arr, estimate_method, rows)

    z_vals: list[float] = []
    ucls: list[float] = []
    lcls: list[float] = []
    violations: list[dict[str, Any]] = []

    z_prev = cl
    for i in range(1, n + 1):
        z_i = weight * float(arr[i - 1]) + (1.0 - weight) * z_prev
        z_prev = z_i
        factor = math.sqrt((weight / (2.0 - weight)) * (1.0 - (1.0 - weight) ** (2 * i)))
        ucl_i = cl + sigma_multiplier * sigma * factor
        lcl_i = cl - sigma_multiplier * sigma * factor
        z_vals.append(z_i)
        ucls.append(ucl_i)
        lcls.append(lcl_i)
        if z_i > ucl_i or z_i < lcl_i:
            violations.append(
                {
                    "index": i - 1,
                    "point": i,
                    "tests": [1],
                    "descriptions": ["EWMA point outside control limits"],
                }
            )

    return {
        "chart_type": "EWMA",
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "weight": weight,
        "sigma_multiplier": sigma_multiplier,
        "sigma": sigma,
        "points": list(range(1, n + 1)),
        "values": z_vals,
        "raw_values": arr.tolist(),
        "cl": cl,
        "ucl": ucls,
        "lcl": lcls,
        "violations": violations,
    }


def compute_cusum_chart(
    values: Sequence[Any],
    variable_name: str,
    k_sigma: float = 0.5,
    h_sigma: float = 5.0,
    target: float | None = None,
    known_sigma: float | None = None,
    estimate_method: str = "avg_mr",
    two_sided: bool = True,
) -> dict[str, Any]:
    """Compute Tabular CUSUM (Montgomery / Minitab) with Upper C+ and Lower -C-."""
    if k_sigma <= 0.0 or h_sigma <= 0.0:
        raise ValidationError("CUSUM reference value k and decision interval h must be > 0.")
    if known_sigma is not None and known_sigma <= 0.0:
        raise ValidationError("Known sigma must be > 0.")

    arr, rows, n_missing = parse_numeric_rows(values, column_label=variable_name, min_valid=2)
    n = int(arr.size)
    mu0 = float(np.mean(arr)) if target is None else float(target)

    sigma = float(known_sigma) if known_sigma is not None else _estimate_tw_sigma(arr, estimate_method, rows)

    k_val = k_sigma * sigma
    h_val = h_sigma * sigma
    c_plus: list[float] = []
    c_minus_neg: list[float] = []
    violations: list[dict[str, Any]] = []

    cp = 0.0
    cm = 0.0
    for idx, x in enumerate(arr):
        xf = float(x)
        cp = max(0.0, xf - (mu0 + k_val) + cp)
        cm = max(0.0, (mu0 - k_val) - xf + cm) if two_sided else 0.0
        c_plus.append(cp)
        c_minus_neg.append(-cm)
        if cp > h_val or (two_sided and cm > h_val):
            violations.append(
                {
                    "index": idx,
                    "point": idx + 1,
                    "tests": [1],
                    "descriptions": ["CUSUM exceeds decision interval H"],
                }
            )

    return {
        "chart_type": "CUSUM",
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "target": mu0,
        "sigma": sigma,
        "k_sigma": k_sigma,
        "h_sigma": h_sigma,
        "ucl": h_val,
        "lcl": -h_val,
        "cl": 0.0,
        "points": list(range(1, n + 1)),
        "c_plus": c_plus,
        "c_minus_neg": c_minus_neg,
        "violations": violations,
    }
