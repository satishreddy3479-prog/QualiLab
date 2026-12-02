"""Advanced MSA: Type 1 Gage, Bias & Linearity, Attribute Agreement (Kappa), Nested Gage R&R."""

from __future__ import annotations

import math
from typing import Any, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import ValidationError, is_missing, parse_numeric_series


def type1_gage_study(
    measurements: Sequence[Any],
    reference_value: float,
    tolerance: float,
    variable_name: str = "Measurement",
    k_percent: float = 20.0,
    study_var_multiplier: float = 6.0,
) -> dict[str, Any]:
    """AIAG / Minitab Type 1 Gage Study (Bias, Cg, Cgk, %Var)."""
    if tolerance <= 0:
        raise ValidationError("Tolerance (USL - LSL) must be > 0.")
    if not (0.0 < k_percent <= 100.0):
        raise ValidationError("Reference tolerance percentage k must be in (0, 100].")

    arr, n_missing = parse_numeric_series(measurements, column_label=variable_name, min_valid=5, require_nonzero_variance=True)
    n = int(arr.size)
    mean = float(np.mean(arr))
    stdev = float(np.std(arr, ddof=1))
    se_mean = stdev / math.sqrt(n)
    bias = mean - reference_value
    t_bias = bias / se_mean
    p_bias = float(2.0 * stats.t.sf(abs(t_bias), n - 1))

    tol_k = (k_percent / 100.0) * tolerance
    cg = tol_k / (study_var_multiplier * stdev)
    cgk = (0.5 * tol_k - abs(bias)) / (0.5 * study_var_multiplier * stdev)
    pct_var_repeat = (study_var_multiplier * stdev / tolerance) * 100.0
    pct_var_repeat_bias = ((study_var_multiplier * stdev + 2.0 * abs(bias)) / tolerance) * 100.0

    return {
        "study": "Type 1 Gage Study",
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "reference": reference_value,
        "tolerance": tolerance,
        "k_percent": k_percent,
        "mean": mean,
        "stdev": stdev,
        "bias": bias,
        "t_bias": t_bias,
        "p_bias": p_bias,
        "cg": cg,
        "cgk": cgk,
        "pct_var_repeatability": pct_var_repeat,
        "pct_var_repeatability_and_bias": pct_var_repeat_bias,
        "values": arr.tolist(),
    }


def gage_linearity_bias(
    references: Sequence[Any],
    measurements: Sequence[Any],
    tolerance: float | None = None,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """AIAG MSA 4th Ed. Gage Linearity and Bias Study with Confidence Intervals and Regression Curve."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    if len(references) != len(measurements):
        raise ValidationError("Reference and Measurement columns must have equal length.")
    if tolerance is not None and tolerance <= 0:
        raise ValidationError("Tolerance must be > 0.")

    ref_list, meas_list = [], []
    n_missing = 0
    for idx, (rr, rm) in enumerate(zip(references, measurements), start=1):
        if is_missing(rr) or is_missing(rm):
            n_missing += 1
            continue
        try:
            rf = float(rr)
            mf = float(rm)
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Row {idx} contains non-numeric value.") from exc
        ref_list.append(rf)
        meas_list.append(mf)

    if len(ref_list) < 6:
        raise ValidationError("Gage Linearity & Bias requires at least 6 observations.")
    x = np.asarray(ref_list, dtype=np.float64)
    y = np.asarray(meas_list, dtype=np.float64)
    if np.unique(x).size < 3:
        raise ValidationError("Gage Linearity requires at least 3 distinct reference part values.")

    biases = y - x
    reg = stats.linregress(x, biases)
    slope = float(reg.slope)
    intercept = float(reg.intercept)
    p_slope = float(reg.pvalue) if math.isfinite(float(reg.pvalue)) else 1.0
    se_slope = float(reg.stderr) if math.isfinite(float(reg.stderr)) else 0.0
    r_val = float(reg.rvalue) if math.isfinite(float(reg.rvalue)) else 0.0

    n = int(biases.size)
    t_crit_reg = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, n - 2))
    slope_ci = [slope - t_crit_reg * se_slope, slope + t_crit_reg * se_slope]

    # Overall bias & t-test + CI
    avg_bias = float(np.mean(biases))
    sd_bias = float(np.std(biases, ddof=1))
    if sd_bias > 0.0:
        se_avg_bias = sd_bias / math.sqrt(n)
        t_avg_bias = avg_bias / se_avg_bias
        p_avg_bias = float(2.0 * stats.t.sf(abs(t_avg_bias), n - 1))
        t_crit_b = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, n - 1))
        avg_bias_ci = [avg_bias - t_crit_b * se_avg_bias, avg_bias + t_crit_b * se_avg_bias]
    else:
        t_avg_bias = 0.0
        p_avg_bias = 1.0 if abs(avg_bias) <= 1e-12 else 0.0
        avg_bias_ci = [avg_bias, avg_bias]

    # Fitted regression curve & CI band for Linearity Plot (Bias vs Reference)
    x_bar = float(np.mean(x))
    sxx = float(np.sum((x - x_bar) ** 2))
    res_bias = biases - (intercept + slope * x)
    s_reg = math.sqrt(float(np.sum(res_bias**2)) / max(1, n - 2))
    x_grid = np.linspace(float(np.min(x)), float(np.max(x)), 50)
    fit_grid = intercept + slope * x_grid
    half_ci = t_crit_reg * s_reg * np.sqrt((1.0 / n) + ((x_grid - x_bar) ** 2) / max(sxx, 1e-15))

    # Group summary per reference level
    by_ref = []
    for rv in sorted(set(x.tolist())):
        sub = biases[x == rv]
        m_b = float(np.mean(sub))
        sd_b = float(np.std(sub, ddof=1)) if sub.size > 1 else 0.0
        t_b = m_b / (sd_b / math.sqrt(sub.size)) if sd_b > 0 else None
        p_b = float(2.0 * stats.t.sf(abs(t_b), sub.size - 1)) if t_b is not None else None
        by_ref.append({"reference": rv, "n": int(sub.size), "bias_mean": m_b, "p_value": p_b})

    linearity = abs(slope) * float(np.ptp(x))
    pct_linearity = (abs(slope) * 100.0) if tolerance is None else (linearity / tolerance) * 100.0
    pct_bias = (abs(avg_bias) / tolerance * 100.0) if tolerance is not None else None

    return {
        "study": "Gage Linearity and Bias Study",
        "confidence": confidence,
        "n": n,
        "n_missing": n_missing,
        "slope": slope,
        "se_slope": se_slope,
        "slope_ci": slope_ci,
        "intercept": intercept,
        "p_linearity": p_slope,
        "r_sq": float(r_val**2) * 100.0,
        "linearity": linearity,
        "pct_linearity": pct_linearity,
        "avg_bias": avg_bias,
        "avg_bias_ci": avg_bias_ci,
        "p_avg_bias": p_avg_bias,
        "pct_bias": pct_bias,
        "by_reference": by_ref,
        "points": {"x": x.tolist(), "y": biases.tolist()},
        "curve": {
            "x": x_grid.tolist(),
            "fit": fit_grid.tolist(),
            "ci_low": (fit_grid - half_ci).tolist(),
            "ci_high": (fit_grid + half_ci).tolist(),
        },
    }


def _clopper_pearson_pct_ci(matched: int, total: int, confidence: float) -> tuple[float, float]:
    if total <= 0:
        return 0.0, 100.0
    alpha = 1.0 - confidence
    lo = 0.0 if matched <= 0 else float(stats.beta.ppf(alpha / 2.0, matched, total - matched + 1)) * 100.0
    hi = 100.0 if matched >= total else float(stats.beta.ppf(1.0 - alpha / 2.0, matched + 1, total - matched)) * 100.0
    return lo, hi


def _fleiss_kappa(ratings_matrix: np.ndarray) -> float:
    """Compute Fleiss' Kappa for N subjects x k categories count matrix."""
    n_subj = ratings_matrix.shape[0]
    n_raters = float(np.sum(ratings_matrix[0]))
    if n_raters < 2:
        return 1.0
    p_j = np.sum(ratings_matrix, axis=0) / (n_subj * n_raters)
    p_e = float(np.sum(p_j**2))
    p_i = (np.sum(ratings_matrix**2, axis=1) - n_raters) / (n_raters * (n_raters - 1.0))
    p_bar = float(np.mean(p_i))
    if abs(1.0 - p_e) < 1e-12:
        return 1.0
    return (p_bar - p_e) / (1.0 - p_e)


def attribute_agreement_analysis(
    assessments: Sequence[Any],
    samples: Sequence[Any],
    appraisers: Sequence[Any],
    standards: Sequence[Any] | None = None,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Attribute Agreement Analysis: Within, Between, vs Standard %, CIs, and Fleiss' Kappa."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    if not (len(assessments) == len(samples) == len(appraisers)):
        raise ValidationError("Assessment, Sample, and Appraiser columns must have equal length.")
    if standards is not None and len(standards) != len(assessments):
        raise ValidationError("Standard column must match Assessment length.")

    records: list[tuple[str, str, str, str | None]] = []
    sample_order: list[str] = []
    app_order: list[str] = []
    cats: list[str] = []

    for idx in range(len(assessments)):
        ra, rs, rp = assessments[idx], samples[idx], appraisers[idx]
        rstd = standards[idx] if standards is not None else None
        if is_missing(ra) or is_missing(rs) or is_missing(rp):
            raise ValidationError(f"Attribute Agreement does not allow missing values (row {idx+1}).")
        a, s, p = str(ra).strip(), str(rs).strip(), str(rp).strip()
        std_val = str(rstd).strip() if (rstd is not None and not is_missing(rstd)) else None
        records.append((s, p, a, std_val))
        if s not in sample_order:
            sample_order.append(s)
        if p not in app_order:
            app_order.append(p)
        if a not in cats:
            cats.append(a)
        if std_val and std_val not in cats:
            cats.append(std_val)

    if len(sample_order) < 2 or len(app_order) < 1:
        raise ValidationError("Need at least 2 samples and 1 appraiser.")

    cat_idx = {c: i for i, c in enumerate(cats)}
    within_rows = []
    # Map (sample, appraiser) -> list of assessments
    cell_map: dict[tuple[str, str], list[str]] = {}
    std_map: dict[str, str] = {}
    for s, p, a, std_val in records:
        cell_map.setdefault((s, p), []).append(a)
        if std_val is not None:
            std_map[s] = std_val

    for app in app_order:
        inspected = len(sample_order)
        within_matched = 0
        vs_std_matched = 0
        mat = np.zeros((inspected, len(cats)), dtype=np.float64)
        for s_i, s in enumerate(sample_order):
            vals = cell_map.get((s, app), [])
            if vals and len(set(vals)) == 1:
                within_matched += 1
            if s in std_map and vals and all(v == std_map[s] for v in vals):
                vs_std_matched += 1
            for v in vals:
                mat[s_i, cat_idx[v]] += 1.0
        w_lo, w_hi = _clopper_pearson_pct_ci(within_matched, inspected, confidence)
        s_lo, s_hi = _clopper_pearson_pct_ci(vs_std_matched, inspected, confidence) if std_map else (None, None)
        within_rows.append(
            {
                "appraiser": app,
                "inspected": inspected,
                "within_matched": within_matched,
                "within_pct": 100.0 * within_matched / inspected,
                "within_ci_low": w_lo,
                "within_ci_high": w_hi,
                "within_kappa": _fleiss_kappa(mat),
                "vs_std_matched": vs_std_matched if std_map else None,
                "vs_std_pct": (100.0 * vs_std_matched / inspected) if std_map else None,
                "vs_std_ci_low": s_lo,
                "vs_std_ci_high": s_hi,
            }
        )

    # Between-appraisers agreement
    between_matched = 0
    between_vs_std = 0
    all_mat = np.zeros((len(sample_order), len(cats)), dtype=np.float64)
    for s_i, s in enumerate(sample_order):
        all_vals = []
        for app in app_order:
            vals = cell_map.get((s, app), [])
            all_vals.extend(vals)
            for v in vals:
                all_mat[s_i, cat_idx[v]] += 1.0
        if all_vals and len(set(all_vals)) == 1:
            between_matched += 1
            if s in std_map and all_vals[0] == std_map[s]:
                between_vs_std += 1

    b_lo, b_hi = _clopper_pearson_pct_ci(between_matched, len(sample_order), confidence)
    as_lo, as_hi = _clopper_pearson_pct_ci(between_vs_std, len(sample_order), confidence) if std_map else (None, None)

    return {
        "study": "Attribute Agreement Analysis",
        "confidence": confidence,
        "n_samples": len(sample_order),
        "n_appraisers": len(app_order),
        "categories": cats,
        "within_appraiser": within_rows,
        "between_appraisers": {
            "inspected": len(sample_order),
            "matched": between_matched,
            "pct": 100.0 * between_matched / len(sample_order),
            "ci_low": b_lo,
            "ci_high": b_hi,
            "fleiss_kappa": _fleiss_kappa(all_mat),
        },
        "all_vs_standard": (
            {
                "inspected": len(sample_order),
                "matched": between_vs_std,
                "pct": 100.0 * between_vs_std / len(sample_order),
                "ci_low": as_lo,
                "ci_high": as_hi,
            }
            if std_map
            else None
        ),
    }


def gage_rr_nested_anova(
    measurements: Sequence[Any],
    parts: Sequence[Any],
    operators: Sequence[Any],
    tolerance: float | None = None,
    study_var_multiplier: float = 6.0,
) -> dict[str, Any]:
    """Nested Gage R&R (ANOVA): Part nested within Operator (destructive testing)."""
    if not (len(measurements) == len(parts) == len(operators)):
        raise ValidationError("Measurement, Part, and Operator columns must have equal length.")
    op_parts: dict[str, dict[str, list[float]]] = {}
    for idx, (rm, rp, ro) in enumerate(zip(measurements, parts, operators), start=1):
        if is_missing(rm) or is_missing(rp) or is_missing(ro):
            raise ValidationError(f"Missing values not allowed in Nested Gage R&R (row {idx}).")
        try:
            vf = float(rm)
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Row {idx} is non-numeric.") from exc
        if not math.isfinite(vf):
            raise ValidationError(f"Row {idx} is not finite.")
        op, pt = str(ro).strip(), str(rp).strip()
        op_parts.setdefault(op, {}).setdefault(pt, []).append(vf)

    o = len(op_parts)
    if o < 2:
        raise ValidationError("Nested Gage R&R requires >= 2 operators.")
    p_counts = {len(pts) for pts in op_parts.values()}
    if len(p_counts) != 1:
        raise ValidationError("Each operator must measure the same number of parts in balanced Nested Gage R&R.")
    p_per_op = next(iter(p_counts))
    r_counts = {len(vals) for pts in op_parts.values() for vals in pts.values()}
    if len(r_counts) != 1 or next(iter(r_counts)) < 2:
        raise ValidationError("Each Part(Operator) cell must have equal replicates >= 2.")
    r = next(iter(r_counts))

    all_vals = [v for pts in op_parts.values() for vals in pts.values() for v in vals]
    grand = float(np.mean(all_vals))
    ss_op = sum(
        p_per_op * r * (float(np.mean([v for vals in pts.values() for v in vals])) - grand) ** 2
        for pts in op_parts.values()
    )
    ss_part_op = 0.0
    ss_repeat = 0.0
    for pts in op_parts.values():
        op_mean = float(np.mean([v for vals in pts.values() for v in vals]))
        for vals in pts.values():
            pt_mean = float(np.mean(vals))
            ss_part_op += r * (pt_mean - op_mean) ** 2
            ss_repeat += sum((v - pt_mean) ** 2 for v in vals)

    df_op = o - 1
    df_part_op = o * (p_per_op - 1)
    df_repeat = o * p_per_op * (r - 1)
    ms_op = ss_op / df_op
    ms_part_op = ss_part_op / df_part_op
    ms_repeat = ss_repeat / df_repeat

    var_repeat = ms_repeat
    var_part = max(0.0, (ms_part_op - ms_repeat) / r)
    var_op = max(0.0, (ms_op - ms_part_op) / (p_per_op * r))
    var_grr = var_repeat + var_op
    var_tot = var_grr + var_part
    if var_tot <= 0:
        raise ValidationError("Total variation is 0.")

    sv_tot = study_var_multiplier * math.sqrt(var_tot)
    ndc = max(1, int(math.floor(1.41 * math.sqrt(var_part) / math.sqrt(var_grr)))) if var_grr > 0 else None

    def _row(name: str, vc: float) -> dict[str, Any]:
        sd = math.sqrt(vc)
        sv = study_var_multiplier * sd
        return {
            "source": name,
            "var_comp": vc,
            "pct_contribution": 100.0 * vc / var_tot,
            "stdev": sd,
            "study_var": sv,
            "pct_study_var": 100.0 * sv / sv_tot,
            "pct_tolerance": (100.0 * sv / tolerance) if tolerance else None,
        }

    return {
        "study": "Gage R&R Study (Nested - ANOVA)",
        "anova_table": [
            {"source": "Operator", "df": df_op, "ss": ss_op, "ms": ms_op, "f_value": ms_op / ms_part_op if ms_part_op > 0 else None, "p_value": float(stats.f.sf(ms_op / ms_part_op, df_op, df_part_op)) if ms_part_op > 0 else None},
            {"source": "Part (Operator)", "df": df_part_op, "ss": ss_part_op, "ms": ms_part_op, "f_value": ms_part_op / ms_repeat if ms_repeat > 0 else None, "p_value": float(stats.f.sf(ms_part_op / ms_repeat, df_part_op, df_repeat)) if ms_repeat > 0 else None},
            {"source": "Repeatability", "df": df_repeat, "ss": ss_repeat, "ms": ms_repeat, "f_value": None, "p_value": None},
            {"source": "Total", "df": o * p_per_op * r - 1, "ss": ss_op + ss_part_op + ss_repeat, "ms": None, "f_value": None, "p_value": None},
        ],
        "components": [
            _row("Total Gage R&R", var_grr),
            _row("  Repeatability", var_repeat),
            _row("  Reproducibility (Operator)", var_op),
            _row("Part-To-Part", var_part),
            _row("Total Variation", var_tot),
        ],
        "gage_rr": {
            "pct_study_var": 100.0 * (study_var_multiplier * math.sqrt(var_grr)) / sv_tot,
            "pct_contribution": 100.0 * var_grr / var_tot,
            "pct_tolerance": (100.0 * (study_var_multiplier * math.sqrt(var_grr)) / tolerance) if tolerance else None,
        },
        "ndc": ndc,
        "tolerance": tolerance,
        "study_var_multiplier": study_var_multiplier,
    }
