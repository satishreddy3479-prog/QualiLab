"""Deterministic implementations of GLM, Nested ANOVA, MANOVA, Ordinal/Nominal Logistic, ODR, and PLS."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import ValidationError, is_missing, parse_paired_series


def _safe_exp(val: float) -> float | None:
    if not math.isfinite(val) or abs(val) > 700.0:
        return None
    return float(math.exp(val))


def _clean_rows_indexed(
    numeric_cols: Sequence[tuple[str, Sequence[Any]]],
    cat_cols: Sequence[tuple[str, Sequence[Any]]] = (),
) -> tuple[dict[str, np.ndarray], dict[str, list[str]], int, list[int], int]:
    """Listwise complete filtering returning original valid row indices and raw row count."""
    lengths = [len(vals) for _, vals in numeric_cols] + [len(vals) for _, vals in cat_cols]
    if not lengths:
        raise ValidationError("At least one column is required.")
    n_raw = lengths[0]
    if any(l != n_raw for l in lengths):
        raise ValidationError("All selected columns must have equal row counts.")

    num_out: dict[str, list[float]] = {name: [] for name, _ in numeric_cols}
    cat_out: dict[str, list[str]] = {name: [] for name, _ in cat_cols}
    valid_indices: list[int] = []
    n_missing = 0

    for r in range(n_raw):
        raw_nums = [(name, vals[r]) for name, vals in numeric_cols]
        raw_cats = [(name, vals[r]) for name, vals in cat_cols]
        if any(is_missing(v) for _, v in raw_nums) or any(is_missing(v) for _, v in raw_cats):
            n_missing += 1
            continue

        parsed_row: dict[str, float] = {}
        for name, v in raw_nums:
            if isinstance(v, bool):
                raise ValidationError(f"Column '{name}' row {r + 1} contains boolean '{v}', expected numeric.")
            try:
                fv = float(v)
            except (TypeError, ValueError) as exc:
                raise ValidationError(
                    f"Column '{name}' row {r + 1} contains non-numeric value '{v}'."
                ) from exc
            if not math.isfinite(fv):
                raise ValidationError(f"Column '{name}' row {r + 1} is not finite.")
            parsed_row[name] = fv

        for name, fv in parsed_row.items():
            num_out[name].append(fv)
        for name, cv in raw_cats:
            cat_out[name].append(str(cv).strip())
        valid_indices.append(r)

    return {k: np.asarray(v, dtype=np.float64) for k, v in num_out.items()}, cat_out, n_missing, valid_indices, n_raw


def _clean_rows(
    numeric_cols: Sequence[tuple[str, Sequence[Any]]],
    cat_cols: Sequence[tuple[str, Sequence[Any]]] = (),
) -> tuple[dict[str, np.ndarray], dict[str, list[str]], int]:
    """Listwise complete filtering without silent coercion of non-numeric entries."""
    num_res, cat_res, n_missing, _, _ = _clean_rows_indexed(numeric_cols, cat_cols)
    return num_res, cat_res, n_missing


def _align_raw(vals: Sequence[Any] | np.ndarray, valid_indices: list[int], n_raw: int, as_text: bool = False) -> list[Any]:
    if len(valid_indices) == n_raw:
        return [str(v) if as_text else float(v) for v in vals]
    out: list[Any] = [None] * n_raw
    for pos, r_i in enumerate(valid_indices):
        v = vals[pos]
        out[r_i] = str(v) if as_text else float(v)
    return out


# ---------------------------------------------------------------------------
# 1. GENERAL LINEAR MODEL (TYPE III SUMS OF SQUARES)
# ---------------------------------------------------------------------------


def glm_anova(
    response: Sequence[Any],
    factor_columns: Sequence[Sequence[Any]],
    factor_names: Sequence[str],
    response_name: str = "Response",
    covariate_columns: Sequence[Sequence[Any]] = (),
    covariate_names: Sequence[str] = (),
    include_interactions: bool = False,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab General Linear Model using Sum contrasts and Type III Adjusted SS."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    if not factor_columns or len(factor_columns) != len(factor_names):
        raise ValidationError("At least 1 categorical factor column (matching factor_names) is required.")
    if len(covariate_columns) != len(covariate_names):
        raise ValidationError("Covariate columns and names must match.")

    num_inputs = [(f"cov_{i}", col) for i, col in enumerate(covariate_columns)]
    cat_inputs = [(f"fac_{i}", col) for i, col in enumerate(factor_columns)]
    num_clean, cat_clean, n_missing, valid_indices, n_raw = _clean_rows_indexed([("resp", response)], cat_inputs) if not num_inputs else _clean_rows_indexed([("resp", response), *num_inputs], cat_inputs)

    y = num_clean["resp"]
    n = int(y.size)
    if n < 3:
        raise ValidationError(f"GLM requires at least 3 complete observations; found {n}.")
    if float(np.ptp(y)) == 0.0:
        raise ValidationError(f"Response '{response_name}' has zero variance.")

    data_dict: dict[str, Any] = {"y": y}
    term_labels: dict[str, str] = {}
    main_terms: list[str] = []
    fac_terms: list[str] = []

    for i, fname in enumerate(factor_names):
        key = f"fac_{i}"
        vals = cat_clean[key]
        if len(set(vals)) < 2:
            raise ValidationError(f"Factor '{fname}' must have at least 2 distinct levels.")
        data_dict[key] = vals
        expr = f"C({key}, Sum)"
        fac_terms.append(expr)
        main_terms.append(expr)
        term_labels[expr] = fname

    for i, cname in enumerate(covariate_names):
        key = f"cov_{i}"
        arr = num_clean[key]
        if float(np.ptp(arr)) == 0.0:
            raise ValidationError(f"Covariate '{cname}' has zero variance.")
        data_dict[key] = arr
        main_terms.append(key)
        term_labels[key] = cname

    rhs_terms = list(main_terms)
    if include_interactions and len(fac_terms) >= 2:
        for i in range(len(fac_terms)):
            for j in range(i + 1, len(fac_terms)):
                inter_expr = f"{fac_terms[i]}:{fac_terms[j]}"
                rhs_terms.append(inter_expr)
                term_labels[inter_expr] = f"{factor_names[i]} * {factor_names[j]}"

    import pandas as pd
    import statsmodels.formula.api as smf
    from statsmodels.stats.anova import anova_lm
    from statsmodels.stats.outliers_influence import variance_inflation_factor

    df = pd.DataFrame(data_dict)
    formula = "y ~ " + " + ".join(rhs_terms)
    fit = smf.ols(formula, data=df).fit()

    if int(fit.df_resid) < 1:
        raise ValidationError(
            f"Insufficient error degrees of freedom (df_error={int(fit.df_resid)}). "
            "Reduce interactions or add more observations."
        )
    exog = np.asarray(fit.model.exog, dtype=np.float64)
    if np.linalg.matrix_rank(exog) < exog.shape[1]:
        raise ValidationError(
            "GLM design matrix is rank-deficient (missing interaction cells or collinear predictors). "
            "Disable 2-way interactions or check factor combinations."
        )

    aov = anova_lm(fit, typ=3)
    anova_rows: list[dict[str, Any]] = []
    ss_tot = float(np.sum((y - np.mean(y)) ** 2))

    for expr in rhs_terms:
        if expr not in aov.index:
            continue
        row = aov.loc[expr]
        df_t = int(round(float(row["df"])))
        ss_t = float(row["sum_sq"])
        ms_t = ss_t / df_t if df_t > 0 else 0.0
        f_val = float(row["F"]) if not math.isnan(float(row["F"])) else None
        p_val = float(row["PR(>F)"]) if not math.isnan(float(row["PR(>F)"])) else None
        anova_rows.append(
            {
                "source": term_labels.get(expr, expr),
                "df": df_t,
                "adj_ss": ss_t,
                "adj_ms": ms_t,
                "f_value": f_val,
                "p_value": p_val,
            }
        )

    err_row = aov.loc["Residual"]
    df_err = int(round(float(err_row["df"])))
    ss_err = float(err_row["sum_sq"])
    ms_err = ss_err / df_err
    anova_rows.append(
        {"source": "Error", "df": df_err, "adj_ss": ss_err, "adj_ms": ms_err, "f_value": None, "p_value": None}
    )
    anova_rows.append(
        {"source": "Total", "df": n - 1, "adj_ss": ss_tot, "adj_ms": None, "f_value": None, "p_value": None}
    )

    # Exact PRESS -> R-sq(pred)
    infl = fit.get_influence()
    h = np.asarray(infl.hat_matrix_diag, dtype=np.float64)
    resid = np.asarray(fit.resid, dtype=np.float64)
    if np.any(1.0 - h <= 1e-12):
        r_sq_pred = None
    else:
        press = float(np.sum((resid / (1.0 - h)) ** 2))
        r_sq_pred = max(0.0, (1.0 - press / ss_tot) * 100.0) if ss_tot > 0 else 0.0

    t_crit = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, df_err))
    s_glm = math.sqrt(ms_err) if ms_err > 0 else 0.0
    std_resid = resid / (s_glm * np.sqrt(np.maximum(1.0 - h, 1e-12))) if s_glm > 0 else np.zeros_like(resid)
    fitted_vals = np.asarray(fit.fittedvalues, dtype=np.float64)
    coefs = []
    for idx, name in enumerate(fit.params.index):
        vif_val = None
        if idx > 0 and exog.shape[1] > 2:
            try:
                v_raw = float(variance_inflation_factor(exog, idx))
                vif_val = v_raw if math.isfinite(v_raw) else None
            except Exception:
                vif_val = None
        clean_name = name
        for i, fname in enumerate(factor_names):
            clean_name = clean_name.replace(f"C(fac_{i}, Sum)[S.", f"{fname} (").replace("]", ")")
        for i, cname in enumerate(covariate_names):
            clean_name = clean_name.replace(f"cov_{i}", cname)
        b_c = float(fit.params.iloc[idx])
        se_c = float(fit.bse.iloc[idx])
        coefs.append(
            {
                "term": "Constant" if name == "Intercept" else clean_name,
                "coef": b_c,
                "se_coef": se_c,
                "ci_low": b_c - t_crit * se_c,
                "ci_high": b_c + t_crit * se_c,
                "t_value": float(fit.tvalues.iloc[idx]),
                "p_value": float(fit.pvalues.iloc[idx]),
                "vif": vif_val,
            }
        )

    return {
        "test": "General Linear Model (Type III Adj SS)",
        "response": response_name,
        "factors": list(factor_names),
        "covariates": list(covariate_names),
        "confidence": confidence,
        "n": n,
        "n_missing": n_missing,
        "model_summary": {
            "s": math.sqrt(ms_err),
            "r_sq": float(fit.rsquared) * 100.0,
            "r_sq_adj": float(fit.rsquared_adj) * 100.0,
            "r_sq_pred": r_sq_pred,
        },
        "anova_table": anova_rows,
        "coefficients": coefs,
        "diagnostics": {
            "fitted": fitted_vals.tolist(),
            "residuals": resid.tolist(),
            "std_residuals": std_resid.tolist(),
            "raw_fitted": _align_raw(fitted_vals, valid_indices, n_raw),
            "raw_residuals": _align_raw(resid, valid_indices, n_raw),
            "raw_std_residuals": _align_raw(std_resid, valid_indices, n_raw),
        },
    }


# ---------------------------------------------------------------------------
# 2. FULLY NESTED ANOVA (HIERARCHICAL TYPE III + VARIANCE COMPONENTS)
# ---------------------------------------------------------------------------


def nested_anova(
    response: Sequence[Any],
    factor_columns: Sequence[Sequence[Any]],
    factor_names: Sequence[str],
    response_name: str = "Response",
) -> dict[str, Any]:
    """Minitab Fully Nested ANOVA (A, B(A), [C(A,B), ...]) with ols + typ=3 & Variance Components."""
    k = len(factor_columns)
    if k < 2 or len(factor_names) != k:
        raise ValidationError("Nested ANOVA requires at least 2 hierarchical factors (e.g., A and B nested in A).")

    cat_inputs = [(f"f_{i}", col) for i, col in enumerate(factor_columns)]
    num_clean, cat_clean, n_missing, valid_indices, n_raw = _clean_rows_indexed([("resp", response)], cat_inputs)
    y = num_clean["resp"]
    n = int(y.size)
    if n < 4:
        raise ValidationError("Nested ANOVA requires at least 4 complete observations.")
    if float(np.ptp(y)) == 0.0:
        raise ValidationError(f"Response '{response_name}' has zero variance.")

    df_dict: dict[str, Any] = {"y": y}
    levels_cols: list[list[str]] = [cat_clean[f"f_{i}"] for i in range(k)]

    # Top factor A with Sum coding
    if len(set(levels_cols[0])) < 2:
        raise ValidationError(f"Top-level factor '{factor_names[0]}' must have at least 2 levels.")
    df_dict["f_0"] = levels_cols[0]

    # Build explicit orthogonal within-parent zero-sum contrast columns for each nested level i >= 1
    nested_groups: list[tuple[str, list[str]]] = []
    rhs_parts: list[str] = ["C(f_0, Sum)"]

    for lvl in range(1, k):
        parent_tuples = [tuple(levels_cols[p][r] for p in range(lvl)) for r in range(n)]
        child_vals = levels_cols[lvl]
        parent_map: dict[tuple[str, ...], list[str]] = {}
        for pt, cv in zip(parent_tuples, child_vals):
            parent_map.setdefault(pt, []).append(cv)

        lvl_cols: list[str] = []
        c_counter = 0
        for pt, kids_raw in parent_map.items():
            uniq_kids = list(dict.fromkeys(kids_raw))
            if len(uniq_kids) < 2:
                continue
            ref = uniq_kids[-1]
            for kv in uniq_kids[:-1]:
                c_counter += 1
                col_name = f"__nest_{lvl}_{c_counter}"
                arr = np.zeros(n, dtype=np.float64)
                for r in range(n):
                    if parent_tuples[r] == pt:
                        if child_vals[r] == kv:
                            arr[r] = 1.0
                        elif child_vals[r] == ref:
                            arr[r] = -1.0
                df_dict[col_name] = arr
                lvl_cols.append(col_name)
                rhs_parts.append(col_name)

        if not lvl_cols:
            raise ValidationError(
                f"Nested factor '{factor_names[lvl]}' has < 2 distinct levels inside all parent groups."
            )
        parent_str = ", ".join(factor_names[:lvl])
        nested_groups.append((f"{factor_names[lvl]} ({parent_str})", lvl_cols))

    import pandas as pd
    import statsmodels.formula.api as smf
    from statsmodels.stats.anova import anova_lm

    df = pd.DataFrame(df_dict)
    fit = smf.ols("y ~ " + " + ".join(rhs_parts), data=df).fit()
    if int(fit.df_resid) < 1:
        raise ValidationError("Nested ANOVA requires replicate observations inside lowest subgroups (df_error >= 1).")

    aov = anova_lm(fit, typ=3)
    df_err = int(round(float(aov.loc["Residual", "df"])))
    ss_err = float(aov.loc["Residual", "sum_sq"])
    ms_err = ss_err / df_err
    ss_tot = float(np.sum((y - np.mean(y)) ** 2))

    # Collect Type III SS and MS per hierarchical level
    stage_stats: list[dict[str, Any]] = []
    # Level 0 (top factor) directly from anova_lm(..., typ=3)
    df0 = int(round(float(aov.loc["C(f_0, Sum)", "df"])))
    ss0 = float(aov.loc["C(f_0, Sum)", "sum_sq"])
    stage_stats.append({"source": factor_names[0], "df": df0, "ss": ss0, "ms": ss0 / df0})

    for label, cols in nested_groups:
        constraint = " = 0, ".join(cols) + " = 0"
        ft = fit.f_test(constraint)
        df_t = int(round(float(ft.df_num)))
        ss_t = float(ft.fvalue) * df_t * ms_err
        stage_stats.append({"source": label, "df": df_t, "ss": ss_t, "ms": ss_t / df_t})

    # In Minitab Fully Nested ANOVA, each level i is tested against level i+1 (next lower nested factor or Error)
    anova_table: list[dict[str, Any]] = []
    for idx, st in enumerate(stage_stats):
        if idx + 1 < len(stage_stats):
            denom_ms = stage_stats[idx + 1]["ms"]
            denom_df = stage_stats[idx + 1]["df"]
        else:
            denom_ms = ms_err
            denom_df = df_err
        f_val = st["ms"] / denom_ms if denom_ms > 0 else None
        p_val = float(stats.f.sf(f_val, st["df"], denom_df)) if f_val is not None else None
        anova_table.append(
            {
                "source": st["source"],
                "df": st["df"],
                "ss": st["ss"],
                "ms": st["ms"],
                "f_value": f_val,
                "p_value": p_val,
            }
        )
    anova_table.append({"source": "Error", "df": df_err, "ss": ss_err, "ms": ms_err, "f_value": None, "p_value": None})
    anova_table.append({"source": "Total", "df": n - 1, "ss": ss_tot, "ms": None, "f_value": None, "p_value": None})

    # Hierarchical Variance Components using effective group sizes (Minitab EMS bottom-up)
    # Build cell counts for each level tuple
    var_comps: list[float] = [0.0] * len(stage_stats)
    # Compute effective divisor n_eff at each level: average subgroup size n / n_subgroups_at_level
    n_groups_at_level = [len(set(tuple(levels_cols[p][r] for p in range(lvl + 1)) for r in range(n))) for lvl in range(k)]
    eff_sizes = [n / g for g in n_groups_at_level]

    var_err = ms_err
    for idx in range(len(stage_stats) - 1, -1, -1):
        next_ms = stage_stats[idx + 1]["ms"] if idx + 1 < len(stage_stats) else ms_err
        var_comps[idx] = max(0.0, (stage_stats[idx]["ms"] - next_ms) / eff_sizes[idx])

    total_vc = sum(var_comps) + var_err
    vc_rows = []
    for st, vc in zip(stage_stats, var_comps):
        vc_rows.append(
            {
                "source": st["source"],
                "var_comp": vc,
                "pct_total": (100.0 * vc / total_vc) if total_vc > 0 else 0.0,
                "stdev": math.sqrt(vc),
            }
        )
    vc_rows.append(
        {
            "source": "Error",
            "var_comp": var_err,
            "pct_total": (100.0 * var_err / total_vc) if total_vc > 0 else 0.0,
            "stdev": math.sqrt(var_err),
        }
    )
    vc_rows.append({"source": "Total", "var_comp": total_vc, "pct_total": 100.0, "stdev": math.sqrt(total_vc)})

    infl_n = fit.get_influence()
    h_n = np.asarray(infl_n.hat_matrix_diag, dtype=np.float64)
    fit_n = np.asarray(fit.fittedvalues, dtype=np.float64)
    res_n = np.asarray(fit.resid, dtype=np.float64)
    s_n = math.sqrt(ms_err) if ms_err > 0 else 0.0
    sres_n = res_n / (s_n * np.sqrt(np.maximum(1.0 - h_n, 1e-12))) if s_n > 0 else np.zeros_like(res_n)

    return {
        "test": "Fully Nested ANOVA (Type III SS & Variance Components)",
        "response": response_name,
        "factors": list(factor_names),
        "n": n,
        "n_missing": n_missing,
        "anova_table": anova_table,
        "variance_components": vc_rows,
        "diagnostics": {
            "fitted": fit_n.tolist(),
            "residuals": res_n.tolist(),
            "std_residuals": sres_n.tolist(),
            "raw_fitted": _align_raw(fit_n, valid_indices, n_raw),
            "raw_residuals": _align_raw(res_n, valid_indices, n_raw),
            "raw_std_residuals": _align_raw(sres_n, valid_indices, n_raw),
        },
    }


# ---------------------------------------------------------------------------
# 3. GENERAL MANOVA (WILKS, PILLAI, LAWLEY-HOTELLING, ROY)
# ---------------------------------------------------------------------------


def manova_analysis(
    response_columns: Sequence[Sequence[Any]],
    response_names: Sequence[str],
    factor_columns: Sequence[Sequence[Any]],
    factor_names: Sequence[str],
    include_interactions: bool = False,
) -> dict[str, Any]:
    """Minitab General MANOVA using statsmodels MANOVA reporting all 4 multivariate criteria."""
    p_resp = len(response_columns)
    k_fac = len(factor_columns)
    if p_resp < 2 or len(response_names) != p_resp:
        raise ValidationError("MANOVA requires at least 2 continuous response columns.")
    if k_fac < 1 or len(factor_names) != k_fac:
        raise ValidationError("MANOVA requires at least 1 categorical factor column.")

    num_inputs = [(f"y_{i}", col) for i, col in enumerate(response_columns)]
    cat_inputs = [(f"f_{i}", col) for i, col in enumerate(factor_columns)]
    num_clean, cat_clean, n_missing, valid_indices, n_raw = _clean_rows_indexed(num_inputs, cat_inputs)

    n = int(num_clean["y_0"].size)
    if n < p_resp + 3:
        raise ValidationError(f"MANOVA requires at least {p_resp + 3} complete observations; found {n}.")

    data_dict: dict[str, Any] = {}
    lhs_names = []
    for i, rname in enumerate(response_names):
        key = f"y_{i}"
        arr = num_clean[key]
        if float(np.ptp(arr)) == 0.0:
            raise ValidationError(f"Response '{rname}' has zero variance.")
        data_dict[key] = arr
        lhs_names.append(key)

    term_labels: dict[str, str] = {}
    fac_terms: list[str] = []
    for i, fname in enumerate(factor_names):
        key = f"f_{i}"
        vals = cat_clean[key]
        if len(set(vals)) < 2:
            raise ValidationError(f"Factor '{fname}' must have at least 2 distinct levels.")
        data_dict[key] = vals
        expr = f"C({key}, Sum)"
        fac_terms.append(expr)
        term_labels[expr] = fname

    rhs_terms = list(fac_terms)
    if include_interactions and len(fac_terms) >= 2:
        for i in range(len(fac_terms)):
            for j in range(i + 1, len(fac_terms)):
                inter = f"{fac_terms[i]}:{fac_terms[j]}"
                rhs_terms.append(inter)
                term_labels[inter] = f"{factor_names[i]} * {factor_names[j]}"

    import pandas as pd
    from statsmodels.multivariate.manova import MANOVA

    df = pd.DataFrame(data_dict)
    formula = " + ".join(lhs_names) + " ~ " + " + ".join(rhs_terms)
    try:
        mv = MANOVA.from_formula(formula, data=df)
        res = mv.mv_test(skip_intercept_test=True)
    except Exception as exc:
        raise ValidationError(f"MANOVA failed (check residual error DF >= number of responses): {exc}") from exc

    criterion_map = {
        "Wilks' lambda": "Wilks' Lambda",
        "Pillai's trace": "Pillai's Trace",
        "Hotelling-Lawley trace": "Lawley-Hotelling Trace",
        "Roy's greatest root": "Roy's Largest Root",
    }

    tests_by_term: list[dict[str, Any]] = []
    for expr in rhs_terms:
        if expr not in res.results:
            continue
        stat_df = res.results[expr]["stat"]
        criteria_rows = []
        for sm_key, display_name in criterion_map.items():
            if sm_key not in stat_df.index:
                continue
            r = stat_df.loc[sm_key]
            val = float(r["Value"])
            fv = float(r["F Value"])
            ndf = float(r["Num DF"])
            ddf = float(r["Den DF"])
            pv = float(r["Pr > F"])
            if not all(math.isfinite(x) for x in (val, fv, ndf, ddf, pv)):
                raise ValidationError(
                    "MANOVA produced non-finite test statistics (check linearly dependent responses or insufficient DF)."
                )
            criteria_rows.append(
                {
                    "criterion": display_name,
                    "value": val,
                    "f_value": fv,
                    "num_df": ndf,
                    "den_df": ddf,
                    "p_value": pv,
                }
            )
        tests_by_term.append({"term": term_labels.get(expr, expr), "criteria": criteria_rows})

    if not tests_by_term:
        raise ValidationError("MANOVA produced no estimable factor tests.")

    import statsmodels.formula.api as smf
    fit_y0 = smf.ols("y_0 ~ " + " + ".join(rhs_terms), data=df).fit()
    resid_y0 = np.asarray(fit_y0.resid, dtype=np.float64)
    fitted_y0 = np.asarray(fit_y0.fittedvalues, dtype=np.float64)

    return {
        "test": "General MANOVA",
        "responses": list(response_names),
        "factors": list(factor_names),
        "n": n,
        "n_missing": n_missing,
        "terms": tests_by_term,
        "residuals": resid_y0.tolist(),
        "diagnostics": {
            "fitted": fitted_y0.tolist(),
            "residuals": resid_y0.tolist(),
            "raw_fitted": _align_raw(fitted_y0, valid_indices, n_raw),
            "raw_residuals": _align_raw(resid_y0, valid_indices, n_raw),
        },
    }


# ---------------------------------------------------------------------------
# 4. ORDINAL LOGISTIC REGRESSION (OrderedModel)
# ---------------------------------------------------------------------------


def ordinal_logistic_regression(
    response: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
    response_name: str = "Response",
    predictor_names: Sequence[str] | None = None,
    link: Literal["logit", "probit", "cloglog"] = "logit",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Ordinal Logistic Regression via statsmodels OrderedModel."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    k = len(predictors)
    if k < 1:
        raise ValidationError("Select at least 1 continuous predictor.")
    if predictor_names is None or len(predictor_names) != k:
        predictor_names = [f"X{i + 1}" for i in range(k)]

    num_inputs = [(f"x_{i}", col) for i, col in enumerate(predictors)]
    num_clean, cat_clean, n_missing, valid_indices, n_raw = _clean_rows_indexed(num_inputs, [("y", response)])

    y_vals = cat_clean["y"]
    n = len(y_vals)
    uniq = list(dict.fromkeys(y_vals))
    # Sort numerically if all levels parse as numbers, otherwise alphabetically
    try:
        sorted_levels = sorted(uniq, key=lambda s: float(s))
    except ValueError:
        sorted_levels = sorted(uniq)

    if len(sorted_levels) < 3:
        raise ValidationError(
            f"Ordinal Logistic Regression requires at least 3 ordered response levels; found {len(sorted_levels)}. "
            "Use Binary Logistic Regression for 2-level responses."
        )
    if n < k + len(sorted_levels) + 2:
        raise ValidationError("Insufficient complete observations for Ordinal Logistic Regression.")

    x_df_dict: dict[str, np.ndarray] = {}
    x_cols_mat: list[np.ndarray] = []
    for i, pname in enumerate(predictor_names):
        arr = num_clean[f"x_{i}"]
        if float(np.ptp(arr)) == 0.0:
            raise ValidationError(f"Predictor '{pname}' has zero variance.")
        x_df_dict[f"x_{i}"] = arr
        x_cols_mat.append(arr)

    x_mat_chk = np.column_stack([np.ones(n), *x_cols_mat])
    if np.linalg.matrix_rank(x_mat_chk) < x_mat_chk.shape[1]:
        raise ValidationError("Predictor matrix is rank-deficient (exact collinearity).")

    import pandas as pd
    from statsmodels.miscmodels.ordinal_model import OrderedModel

    y_series = pd.Series(pd.Categorical(y_vals, categories=sorted_levels, ordered=True))
    x_df = pd.DataFrame(x_df_dict)

    try:
        fit = OrderedModel(y_series, x_df, distr=link).fit(method="bfgs", disp=False)
    except Exception as exc:
        raise ValidationError(f"Ordinal Logistic Regression failed to converge: {exc}") from exc

    params_arr = np.asarray(fit.params, dtype=np.float64)
    bse_arr = np.asarray(fit.bse, dtype=np.float64)
    tvals_arr = np.asarray(fit.tvalues, dtype=np.float64)
    pvals_arr = np.asarray(fit.pvalues, dtype=np.float64)
    mle_ret = getattr(fit, "mle_retvals", {}) or {}
    x_sds = np.array([float(np.std(c, ddof=1)) for c in x_cols_mat], dtype=np.float64)
    pred_slopes = np.abs(params_arr[:k]) * x_sds
    pred_bse = bse_arr[:k] * x_sds
    if (
        not bool(mle_ret.get("converged", True))
        or not (np.all(np.isfinite(params_arr)) and np.all(np.isfinite(bse_arr)) and np.all(np.isfinite(tvals_arr)) and np.all(np.isfinite(pvals_arr)))
        or (pred_bse.size > 0 and float(np.max(pred_bse)) > 500.0)
        or (pred_slopes.size > 0 and float(np.max(pred_slopes)) > 15.0)
        or float(fit.llf) > -1e-4
    ):
        raise ValidationError(
            "Ordinal Logistic model encountered complete or quasi-complete separation across ordered classes."
        )

    z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
    coefs = []
    for idx, raw_name in enumerate(fit.params.index):
        b = float(fit.params.iloc[idx])
        se = float(fit.bse.iloc[idx])
        z = float(fit.tvalues.iloc[idx])
        p = float(fit.pvalues.iloc[idx])
        is_pred = raw_name.startswith("x_")
        label = predictor_names[int(raw_name[2:])] if is_pred else f"Const({raw_name})"
        coefs.append(
            {
                "term": label,
                "is_predictor": is_pred,
                "coef": b,
                "se_coef": se,
                "z_value": z,
                "p_value": p,
                "odds_ratio": _safe_exp(b) if is_pred else None,
                "or_ci_low": _safe_exp(b - z_crit * se) if is_pred else None,
                "or_ci_high": _safe_exp(b + z_crit * se) if is_pred else None,
            }
        )

    # Concordant / Discordant pairs (Somers' D)
    y_codes = y_series.cat.codes.to_numpy()
    probs = np.asarray(fit.model.predict(fit.params, exog=fit.model.exog), dtype=np.float64)
    # Expected ordinal score E[code | x]
    scores = probs @ np.arange(len(sorted_levels), dtype=np.float64)
    concordant = 0
    discordant = 0
    tied = 0
    for i in range(n):
        for j in range(i + 1, n):
            if y_codes[i] == y_codes[j]:
                continue
            dy = y_codes[i] - y_codes[j]
            ds = scores[i] - scores[j]
            if dy * ds > 0:
                concordant += 1
            elif dy * ds < 0:
                discordant += 1
            else:
                tied += 1
    total_pairs = concordant + discordant + tied
    somers_d = (concordant - discordant) / total_pairs if total_pairs > 0 else 0.0
    max_probs = np.max(probs, axis=1)
    pred_codes = np.argmax(probs, axis=1)
    class_acc = float(np.mean(pred_codes == y_codes) * 100.0)

    return {
        "model": f"Ordinal Logistic Regression ({link})",
        "response": response_name,
        "confidence": confidence,
        "levels": sorted_levels,
        "n": n,
        "n_missing": n_missing,
        "log_likelihood": float(fit.llf),
        "mcfadden_r_sq": float(fit.prsquared) * 100.0,
        "aic": float(fit.aic),
        "concordant_pct": (100.0 * concordant / total_pairs) if total_pairs > 0 else 0.0,
        "discordant_pct": (100.0 * discordant / total_pairs) if total_pairs > 0 else 0.0,
        "somers_d": somers_d,
        "accuracy_pct": class_acc,
        "coefficients": coefs,
        "cum_prob": max_probs.tolist(),
        "raw_cum_prob": _align_raw(max_probs, valid_indices, n_raw),
    }


# ---------------------------------------------------------------------------
# 5. NOMINAL LOGISTIC REGRESSION (MNLogit)
# ---------------------------------------------------------------------------


def nominal_logistic_regression(
    response: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
    response_name: str = "Response",
    predictor_names: Sequence[str] | None = None,
    reference_level: str | None = None,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Nominal Logistic Regression via statsmodels MNLogit."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    k = len(predictors)
    if k < 1:
        raise ValidationError("Select at least 1 continuous predictor.")
    if predictor_names is None or len(predictor_names) != k:
        predictor_names = [f"X{i + 1}" for i in range(k)]

    num_inputs = [(f"x_{i}", col) for i, col in enumerate(predictors)]
    num_clean, cat_clean, n_missing, valid_indices, n_raw = _clean_rows_indexed(num_inputs, [("y", response)])

    y_vals = cat_clean["y"]
    n = len(y_vals)
    levels = sorted(set(y_vals))
    if len(levels) < 3:
        raise ValidationError(
            f"Nominal Logistic Regression requires at least 3 distinct levels; found {len(levels)}. "
            "Use Binary Logistic Regression for 2-level responses."
        )
    if n < (k + 1) * (len(levels) - 1) + 3:
        raise ValidationError("Insufficient complete observations for Nominal Logistic Regression.")

    ref = reference_level.strip() if reference_level and reference_level.strip() else levels[0]
    if ref not in levels:
        raise ValidationError(f"Reference level '{ref}' not found in response levels {levels}.")

    other_levels = [lv for lv in levels if lv != ref]
    level_order = [ref, *other_levels]
    code_map = {lv: idx for idx, lv in enumerate(level_order)}
    y_codes = np.array([code_map[v] for v in y_vals], dtype=np.int64)

    x_cols = []
    for i, pname in enumerate(predictor_names):
        arr = num_clean[f"x_{i}"]
        if float(np.ptp(arr)) == 0.0:
            raise ValidationError(f"Predictor '{pname}' has zero variance.")
        x_cols.append(arr)
    import statsmodels.api as sm
    from statsmodels.discrete.discrete_model import MNLogit

    x_mat = sm.add_constant(np.column_stack(x_cols), has_constant="add")
    if np.linalg.matrix_rank(x_mat) < x_mat.shape[1]:
        raise ValidationError("Predictor matrix is rank-deficient (exact collinearity).")

    try:
        fit = MNLogit(y_codes, x_mat).fit(maxiter=200, disp=False)
    except Exception as exc:
        raise ValidationError(f"Nominal Logistic Regression failed: {exc}") from exc

    params = np.asarray(fit.params, dtype=np.float64)
    bse = np.asarray(fit.bse, dtype=np.float64)
    zvals = np.asarray(fit.tvalues, dtype=np.float64)
    pvals = np.asarray(fit.pvalues, dtype=np.float64)
    x_sds = np.array([float(np.std(c, ddof=1)) for c in x_cols], dtype=np.float64)
    max_std_slope = float(np.max(np.abs(params[1:, :]) * x_sds[:, None])) if k > 0 else 0.0
    max_std_bse = float(np.max(bse[1:, :] * x_sds[:, None])) if k > 0 else 0.0
    if (
        not bool(fit.mle_retvals.get("converged", True))
        or not (np.all(np.isfinite(params)) and np.all(np.isfinite(bse)) and np.all(np.isfinite(zvals)) and np.all(np.isfinite(pvals)))
        or not (math.isfinite(float(fit.llf)) and math.isfinite(float(fit.llr_pvalue)) and math.isfinite(float(fit.aic)))
        or max_std_bse > 500.0
        or max_std_slope > 15.0
        or float(fit.llf) > -1e-4
    ):
        raise ValidationError(
            "Nominal Logistic model failed to converge or encountered complete separation across classes."
        )

    z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
    terms = ["Constant", *predictor_names]
    logits: list[dict[str, Any]] = []
    for j, target_lvl in enumerate(other_levels):
        rows = []
        for t_idx, term in enumerate(terms):
            b = float(params[t_idx, j])
            se = float(bse[t_idx, j])
            z = float(zvals[t_idx, j])
            pv = float(pvals[t_idx, j])
            rows.append(
                {
                    "term": term,
                    "coef": b,
                    "se_coef": se,
                    "z_value": z,
                    "p_value": pv,
                    "odds_ratio": _safe_exp(b) if t_idx > 0 else None,
                    "or_ci_low": _safe_exp(b - z_crit * se) if t_idx > 0 else None,
                    "or_ci_high": _safe_exp(b + z_crit * se) if t_idx > 0 else None,
                }
            )
        logits.append({"logit_label": f"Logit({target_lvl} / {ref})", "coefficients": rows})

    probs = np.asarray(fit.predict(x_mat), dtype=np.float64)
    pred_indices = np.argmax(probs, axis=1)
    pred_labels = [level_order[int(pi)] for pi in pred_indices]
    accuracy_pct = float(np.mean(pred_indices == y_codes) * 100.0)

    return {
        "model": "Nominal Logistic Regression",
        "response": response_name,
        "confidence": confidence,
        "reference_level": ref,
        "levels": level_order,
        "n": n,
        "n_missing": n_missing,
        "log_likelihood": float(fit.llf),
        "mcfadden_r_sq": float(fit.prsquared) * 100.0,
        "llr_g": float(fit.llr),
        "llr_df": int(fit.df_model),
        "llr_p_value": float(fit.llr_pvalue),
        "aic": float(fit.aic),
        "accuracy_pct": accuracy_pct,
        "logits": logits,
        "pred_class": pred_labels,
        "raw_pred_class": _align_raw(pred_labels, valid_indices, n_raw, as_text=True),
    }


# ---------------------------------------------------------------------------
# 6. ORTHOGONAL REGRESSION (DEMING / TOTAL LEAST SQUARES via scipy.odr)
# ---------------------------------------------------------------------------


def orthogonal_regression(
    x_vals: Sequence[Any],
    y_vals: Sequence[Any],
    x_name: str = "X",
    y_name: str = "Y",
    error_variance_ratio: float = 1.0,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Orthogonal Regression (Deming / TLS) using scipy.odr with variance ratio delta = Var(Y)/Var(X)."""
    if error_variance_ratio <= 0.0 or not math.isfinite(error_variance_ratio):
        raise ValidationError("Error variance ratio (Var(Y) / Var(X)) must be strictly > 0.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    x, y, n_missing = parse_paired_series(x_vals, y_vals, x_label=x_name, y_label=y_name, min_valid=3)
    valid_indices = [idx for idx, (rx, ry) in enumerate(zip(x_vals, y_vals)) if not (is_missing(rx) or is_missing(ry))]
    if float(np.ptp(x)) == 0.0 or float(np.ptp(y)) == 0.0:
        raise ValidationError("Both X and Y must have nonzero variance for Orthogonal Regression.")

    n = int(x.size)
    x_bar = float(np.mean(x))
    y_bar = float(np.mean(y))
    dx = x - x_bar
    dy = y - y_bar
    sxx = float(np.sum(dx * dx) / (n - 1.0))
    syy = float(np.sum(dy * dy) / (n - 1.0))
    sxy = float(np.sum(dx * dy) / (n - 1.0))

    if sxx <= 1e-15:
        raise ValidationError("X variance is zero; Orthogonal Regression requires non-constant predictor X.")

    # Closed-form Deming / Orthogonal TLS solution for error variance ratio delta = Var(Y)/Var(X).
    if abs(sxy) < 1e-15:
        slope = 0.0
    else:
        diff = syy - error_variance_ratio * sxx
        disc = math.sqrt(diff * diff + 4.0 * error_variance_ratio * sxy * sxy)
        slope = (diff + disc) / (2.0 * sxy)
    intercept = y_bar - slope * x_bar

    denom = error_variance_ratio + slope * slope
    fitted_pts = slope * x + intercept
    resid = y - fitted_pts
    res_var = float(np.sum((resid * resid) / denom) / (n - 2.0))

    # Gauss-Newton ODR distance residual Jacobian: d_i = (y_i - (b0 + b1*x_i)) / sqrt(delta + b1^2)
    s_denom = math.sqrt(denom)
    dd_db0 = -1.0 / s_denom
    dd_db1 = (-x * denom - resid * slope) / (denom * s_denom)
    jac = np.column_stack([dd_db1, np.full(n, dd_db0, dtype=float)])
    jtj = jac.T @ jac
    try:
        cov = np.linalg.inv(jtj) * res_var
    except np.linalg.LinAlgError as exc:
        raise ValidationError("Orthogonal Regression design matrix is singular.") from exc

    se_slope = float(math.sqrt(max(0.0, float(cov[0, 0]))))
    se_intercept = float(math.sqrt(max(0.0, float(cov[1, 1]))))
    if not all(math.isfinite(v) for v in (slope, intercept, se_slope, se_intercept, res_var)):
        raise ValidationError("Orthogonal Regression failed to converge cleanly on the given data.")

    df = n - 2
    t_crit = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, df))

    # Estimated error variances from residual variance scale factor
    est_var_x = float(res_var)
    est_var_y = float(res_var) * error_variance_ratio

    x_grid = np.linspace(float(np.min(x)), float(np.max(x)), 60)
    y_grid = intercept + slope * x_grid

    return {
        "model": "Orthogonal Regression (Deming / TLS)",
        "x_name": x_name,
        "y_name": y_name,
        "n": n,
        "n_missing": n_missing,
        "error_variance_ratio": error_variance_ratio,
        "confidence": confidence,
        "equation": f"{y_name} = {intercept:.5g} + {slope:.5g} * {x_name}",
        "intercept": intercept,
        "se_intercept": se_intercept,
        "intercept_ci": [intercept - t_crit * se_intercept, intercept + t_crit * se_intercept],
        "slope": slope,
        "se_slope": se_slope,
        "slope_ci": [slope - t_crit * se_slope, slope + t_crit * se_slope],
        "estimated_var_x": est_var_x,
        "estimated_var_y": est_var_y,
        "residual_variance": float(res_var),
        "points": {"x": x.tolist(), "y": y.tolist()},
        "curve": {"x": x_grid.tolist(), "fit": y_grid.tolist()},
        "diagnostics": {
            "fitted": fitted_pts.tolist(),
            "residuals": resid.tolist(),
            "raw_fitted": _align_raw(fitted_pts, valid_indices, len(x_vals)),
            "raw_residuals": _align_raw(resid, valid_indices, len(x_vals)),
        },
    }


# ---------------------------------------------------------------------------
# 7. PARTIAL LEAST SQUARES REGRESSION (PLS via sklearn.cross_decomposition)
# ---------------------------------------------------------------------------


def pls_regression(
    response: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
    response_name: str = "Response",
    predictor_names: Sequence[str] | None = None,
    n_components: int | None = None,
    standardize: bool = True,
) -> dict[str, Any]:
    """Minitab Partial Least Squares (PLS) Regression with Cross-Validated Component Selection."""
    k = len(predictors)
    if k < 1:
        raise ValidationError("Select at least 1 predictor column for PLS Regression.")
    if predictor_names is None or len(predictor_names) != k:
        predictor_names = [f"X{i + 1}" for i in range(k)]

    num_inputs = [("y", response)] + [(f"x_{i}", col) for i, col in enumerate(predictors)]
    num_clean, _, n_missing, valid_indices, n_raw = _clean_rows_indexed(num_inputs)

    y = num_clean["y"]
    n = int(y.size)
    if n < 4:
        raise ValidationError(f"PLS Regression requires at least 4 complete observations; found {n}.")
    if float(np.ptp(y)) == 0.0:
        raise ValidationError(f"Response '{response_name}' has zero variance.")

    x_cols = []
    for i, pname in enumerate(predictor_names):
        arr = num_clean[f"x_{i}"]
        if float(np.ptp(arr)) == 0.0:
            raise ValidationError(f"Predictor '{pname}' has zero variance.")
        x_cols.append(arr)
    X = np.column_stack(x_cols)

    max_comp = min(k, n - 2, 10)
    if max_comp < 1:
        raise ValidationError("Insufficient observations/predictors for at least 1 PLS component.")
    if n_components is not None and not (1 <= n_components <= max_comp):
        raise ValidationError(f"Number of components must be between 1 and {max_comp}.")

    from sklearn.cross_decomposition import PLSRegression
    from sklearn.model_selection import KFold, LeaveOneOut

    ss_tot = float(np.sum((y - np.mean(y)) ** 2))
    x_var_tot = float(np.sum(np.var((X - np.mean(X, axis=0)) / (np.std(X, axis=0, ddof=1) if standardize else 1.0), axis=0, ddof=1)))
    splitter = LeaveOneOut() if n <= 120 else KFold(n_splits=10, shuffle=False)
    cv_label = "Leave-One-Out" if n <= 120 else "10-Fold"

    selection_rows: list[dict[str, Any]] = []
    for m in range(1, max_comp + 1):
        pls_m = PLSRegression(n_components=m, scale=standardize)
        pls_m.fit(X, y)
        y_hat_m = pls_m.predict(X).ravel()
        ss_err_m = float(np.sum((y - y_hat_m) ** 2))
        r_sq_m = (1.0 - ss_err_m / ss_tot) * 100.0 if ss_tot > 0 else 0.0

        # X variance explained by components 1..m
        t_scores = np.asarray(pls_m.x_scores_, dtype=np.float64)
        p_loads = np.asarray(pls_m.x_loadings_, dtype=np.float64)
        x_hat_scaled = t_scores @ p_loads.T
        x_var_exp = (float(np.sum(np.var(x_hat_scaled, axis=0, ddof=1))) / x_var_tot) * 100.0 if x_var_tot > 0 else 0.0

        # Cross-validated PRESS
        press_m = 0.0
        for tr_idx, te_idx in splitter.split(X):
            cv_pls = PLSRegression(n_components=m, scale=standardize)
            cv_pls.fit(X[tr_idx], y[tr_idx])
            pred = cv_pls.predict(X[te_idx]).ravel()
            press_m += float(np.sum((y[te_idx] - pred) ** 2))
        r_sq_pred_m = max(0.0, (1.0 - press_m / ss_tot) * 100.0) if ss_tot > 0 else 0.0

        selection_rows.append(
            {
                "components": m,
                "x_variance_pct": min(100.0, x_var_exp),
                "error_ss": ss_err_m,
                "r_sq": r_sq_m,
                "press": press_m,
                "r_sq_pred": r_sq_pred_m,
            }
        )

    chosen_m = (
        n_components
        if n_components is not None
        else int(max(selection_rows, key=lambda r: r["r_sq_pred"])["components"])
    )
    final_pls = PLSRegression(n_components=chosen_m, scale=standardize)
    final_pls.fit(X, y)
    y_fitted = final_pls.predict(X).ravel()

    # Evaluate unit basis vectors to obtain exact prediction-consistent coefficients & intercept!
    zero_pred = float(final_pls.predict(np.zeros((1, k)))[0])
    orig_coefs = [
        float(final_pls.predict(np.eye(1, k, j))[0]) - zero_pred
        for j in range(k)
    ]

    loadings = np.asarray(final_pls.x_loadings_, dtype=np.float64)
    scores = np.asarray(final_pls.x_scores_, dtype=np.float64)

    resid_pls = y - y_fitted
    t1_scores = scores[:, 0]

    return {
        "model": "Partial Least Squares (PLS) Regression",
        "response": response_name,
        "predictors": list(predictor_names),
        "n": n,
        "n_missing": n_missing,
        "standardized": standardize,
        "cv_method": cv_label,
        "selected_components": chosen_m,
        "selection_table": selection_rows,
        "coefficients": [{"term": "Constant", "coef": zero_pred}]
        + [{"term": pname, "coef": orig_coefs[j]} for j, pname in enumerate(predictor_names)],
        "loadings": [
            {"variable": pname, "loadings": [float(loadings[j, c]) for c in range(chosen_m)]}
            for j, pname in enumerate(predictor_names)
        ],
        "fitted": y_fitted.tolist(),
        "residuals": resid_pls.tolist(),
        "actual": y.tolist(),
        "scores_t1": t1_scores.tolist(),
        "scores_t2": scores[:, 1].tolist() if chosen_m >= 2 else [0.0] * n,
        "raw_x_scores": _align_raw(t1_scores, valid_indices, n_raw),
        "diagnostics": {
            "fitted": y_fitted.tolist(),
            "residuals": resid_pls.tolist(),
            "raw_fitted": _align_raw(y_fitted, valid_indices, n_raw),
            "raw_residuals": _align_raw(resid_pls, valid_indices, n_raw),
        },
    }
