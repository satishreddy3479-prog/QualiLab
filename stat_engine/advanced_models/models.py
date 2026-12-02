"""Deterministic implementations of GLM, Nested ANOVA, MANOVA, Ordinal/Nominal Logistic, ODR, and PLS."""

from __future__ import annotations

import itertools
import math
from collections import Counter
from typing import Any, Literal, Mapping, Sequence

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


def _build_marginal_factor_vectors(
    exog_design_info: Any,
    fac_col_key: str,
    fac_levels: Sequence[str],
    all_factor_levels: Sequence[tuple[str, Sequence[str]]],
    cov_means: Mapping[str, float],
) -> dict[str, np.ndarray]:
    """Build marginal design-row vectors per factor level averaged evenly over other factors (at mean covariates)."""
    import pandas as pd
    from patsy import build_design_matrices

    other_factors = [(k, lvls) for k, lvls in all_factor_levels if k != fac_col_key]
    other_combos = list(itertools.product(*(lvls for _, lvls in other_factors))) if other_factors else [()]
    # Cap combinatorial expansion to keep large multi-factor models fast while preserving balance weights
    if len(other_combos) > 1024:
        other_combos = other_combos[:1024]

    out: dict[str, np.ndarray] = {}
    for target_lvl in fac_levels:
        rows_dict: dict[str, list[Any]] = {fac_col_key: [target_lvl] * len(other_combos)}
        for oi, (ok, _) in enumerate(other_factors):
            rows_dict[ok] = [combo[oi] for combo in other_combos]
        for ck, cmean in cov_means.items():
            rows_dict[ck] = [cmean] * len(other_combos)
        grid_df = pd.DataFrame(rows_dict)
        X_grid = np.asarray(build_design_matrices([exog_design_info], grid_df)[0], dtype=np.float64)
        out[str(target_lvl)] = np.mean(X_grid, axis=0)
    return out


def _tukey_grouping_letters(means_desc: Sequence[dict[str, Any]], nonsig_pairs: set[tuple[str, str]]) -> None:
    """Assign Minitab-style Tukey grouping letters (A, B, C...) cleanly in-place."""
    if not means_desc:
        return
    names = [str(m["level"]) for m in means_desc]
    n = len(names)
    cliques: list[list[int]] = []
    for i in range(n):
        for j in range(n - 1, i - 1, -1):
            all_ns = True
            for a in range(i, j + 1):
                for b in range(a + 1, j + 1):
                    if (names[a], names[b]) not in nonsig_pairs and (names[b], names[a]) not in nonsig_pairs:
                        all_ns = False
                        break
                if not all_ns:
                    break
            if all_ns:
                span = list(range(i, j + 1))
                if not any(set(span).issubset(set(c)) for c in cliques):
                    cliques.append(span)
                break
    alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    for c_idx, span in enumerate(cliques):
        letter = alphabet[c_idx] if c_idx < len(alphabet) else f"G{c_idx + 1}"
        for idx in span:
            means_desc[idx].setdefault("grouping", "")
            means_desc[idx]["grouping"] += letter


def glm_anova(
    response: Sequence[Any],
    factor_columns: Sequence[Sequence[Any]],
    factor_names: Sequence[str],
    response_name: str = "Response",
    covariate_columns: Sequence[Sequence[Any]] = (),
    covariate_names: Sequence[str] = (),
    include_interactions: bool = False,
    confidence: float = 0.95,
    random_factors: Sequence[str] = (),
    tukey_factors: Sequence[str] = (),
) -> dict[str, Any]:
    """Minitab General Linear Model using Sum contrasts and Type III Adjusted SS."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    if not factor_columns or len(factor_columns) != len(factor_names):
        raise ValidationError("At least 1 categorical factor column (matching factor_names) is required.")
    if len(covariate_columns) != len(covariate_names):
        raise ValidationError("Covariate columns and names must match.")

    factor_name_set = set(factor_names)
    random_set = {str(r).strip() for r in random_factors if str(r).strip()}
    unknown_rand = sorted(random_set - factor_name_set)
    if unknown_rand:
        raise ValidationError(f"Unknown random factor(s): {', '.join(unknown_rand)}.")
    tukey_list = [str(t).strip() for t in tukey_factors if str(t).strip()]
    unknown_tuk = [t for t in tukey_list if t not in factor_name_set]
    if unknown_tuk:
        raise ValidationError(f"Unknown Tukey comparison factor(s): {', '.join(unknown_tuk)}.")
    for tf in tukey_list:
        if tf in random_set:
            raise ValidationError(f"Tukey pairwise comparisons apply to fixed factors; '{tf}' is specified as Random.")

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

    # Metadata per term for EMS denominator lookup & balanced check
    all_factor_levels: list[tuple[str, list[str]]] = [
        (f"fac_{i}", sorted(set(cat_clean[f"fac_{i}"]))) for i in range(len(factor_names))
    ]
    cov_means: dict[str, float] = {
        f"cov_{i}": float(np.mean(num_clean[f"cov_{i}"])) for i in range(len(covariate_names))
    }

    term_meta: dict[str, dict[str, Any]] = {}
    for expr in rhs_terms:
        if expr not in aov.index:
            continue
        row = aov.loc[expr]
        df_t = int(round(float(row["df"])))
        ss_t = float(row["sum_sq"])
        ms_t = ss_t / df_t if df_t > 0 else 0.0
        f_val = float(row["F"]) if not math.isnan(float(row["F"])) else None
        p_val = float(row["PR(>F)"]) if not math.isnan(float(row["PR(>F)"])) else None
        involved_facs: tuple[int, ...] = tuple(
            i for i in range(len(factor_names)) if f"C(fac_{i}, Sum)" in expr
        )
        is_rand = any(factor_names[i] in random_set for i in involved_facs)
        term_meta[expr] = {
            "expr": expr,
            "source": term_labels.get(expr, expr),
            "df": df_t,
            "adj_ss": ss_t,
            "adj_ms": ms_t,
            "f_value": f_val,
            "p_value": p_val,
            "involved_facs": involved_facs,
            "is_random": is_rand,
            "is_interaction": len(involved_facs) >= 2,
        }

    err_row = aov.loc["Residual"]
    df_err = int(round(float(err_row["df"])))
    ss_err = float(err_row["sum_sq"])
    ms_err = ss_err / df_err

    # Expected Mean Squares (EMS) & Mixed-Model Denominators when Random factors are specified
    ems_rows: list[dict[str, Any]] = []
    vc_rows: list[dict[str, Any]] = []
    term_denom_map: dict[str, tuple[str, float, float]] = {}
    ems_note: str | None = None
    is_balanced: bool | None = None
    model_assumptions: list[str] = [
        "Type III Adjusted Sums of Squares using Sum-to-Zero contrasts.",
    ]
    unsupported_warning: str | None = None
    cov_mixed: np.ndarray | None = None

    if len(factor_names) >= 3 and include_interactions:
        unsupported_warning = (
            "Three-or-more-way factor interactions are not fitted in this GLM (only pairwise 2-way interactions "
            "are included; 3-way+ interactions are pooled into Error). Validate whether higher-order interactions "
            "are negligible before relying on EMS denominators or variance components."
        )
        model_assumptions.append(unsupported_warning)

    if random_set:
        cell_counts = Counter(
            zip(*(cat_clean[f"fac_{i}"] for i in range(len(factor_names))))
        )
        all_cell_combos = 1
        for _fk, lvls in all_factor_levels:
            all_cell_combos *= len(lvls)
        count_vals = list(cell_counts.values())
        is_balanced = len(cell_counts) == all_cell_combos and len(set(count_vals)) == 1
        model_assumptions.append(
            "Unrestricted mixed model (both fixed effects and random interactions share random interaction EMS terms)."
        )
        model_assumptions.append(
            f"Design cell balance: {'Balanced' if is_balanced else 'Unbalanced'} "
            f"(cells observed: {len(cell_counts)}/{all_cell_combos}, cell sizes {min(count_vals)}..{max(count_vals)})."
        )
        if not is_balanced or covariate_names:
            ems_note = (
                "Unbalanced design or covariate model with random factors: Type-III EMS coefficients are derived "
                "from exact projection matrices Q_t' Z_u and Satterthwaite synthetic denominators."
            )

        # Build exact random-effect incidence matrices Z_u for every random term u
        design_info_ems = fit.model.data.orig_exog.design_info
        xtx_inv_ems = np.linalg.pinv(exog.T @ exog)
        rand_terms_ordered = sorted(
            [expr for expr in rhs_terms if expr in term_meta and term_meta[expr]["is_random"]],
            key=lambda e: (-len(term_meta[e]["involved_facs"]), rhs_terms.index(e)),
        )
        Z_map: dict[str, np.ndarray] = {}
        for u_expr in rand_terms_ordered:
            fac_idxs_u = term_meta[u_expr]["involved_facs"]
            row_tuples_u = list(zip(*(cat_clean[f"fac_{fi}"] for fi in fac_idxs_u)))
            uniq_tuples_u = sorted(set(row_tuples_u))
            Z_map[u_expr] = np.column_stack(
                [[1.0 if rt == ut else 0.0 for rt in row_tuples_u] for ut in uniq_tuples_u]
            )

        # Compute exact Type-III EMS coefficient c[t, u] = ||Q_t' Z_u||_F^2 / df_t
        c_matrix: dict[str, dict[str, float]] = {}
        for expr in rhs_terms:
            if expr not in term_meta:
                continue
            sl = design_info_ems.term_name_slices.get(expr)
            if sl is None:
                continue
            L_t = np.zeros((sl.stop - sl.start, exog.shape[1]), dtype=np.float64)
            for ri, ci in enumerate(range(sl.start, sl.stop)):
                L_t[ri, ci] = 1.0
            A_t = exog @ xtx_inv_ems @ L_t.T
            Q_t, _ = np.linalg.qr(A_t, mode="reduced")
            df_q = max(1, Q_t.shape[1])
            c_matrix[expr] = {
                u_expr: float(np.sum((Q_t.T @ Z_map[u_expr]) ** 2)) / df_q
                for u_expr in rand_terms_ordered
            }

        def _fmt_weight_label(w_pairs: list[tuple[str, float]], w_err: float) -> str:
            active_u = [(s, w) for s, w in w_pairs if abs(w) > 1e-6]
            if len(active_u) == 1 and abs(active_u[0][1] - 1.0) < 1e-4 and abs(w_err) < 1e-4:
                return active_u[0][0]
            if not active_u:
                return "Error"
            parts: list[str] = []
            for idx_p, (src_u, w_u) in enumerate(active_u):
                coeff_str = "" if abs(w_u - 1.0) < 1e-4 else f"{abs(w_u):.3g}*"
                term_txt = f"{coeff_str}{src_u}"
                if idx_p == 0:
                    parts.append(term_txt if w_u >= 0 else f"-{term_txt}")
                else:
                    parts.append(f"+ {term_txt}" if w_u >= 0 else f"- {term_txt}")
            if abs(w_err) >= 1e-4:
                e_str = "Error" if abs(abs(w_err) - 1.0) < 1e-4 else f"{abs(w_err):.3g}*Error"
                parts.append(f"+ {e_str}" if w_err >= 0 else f"- {e_str}")
            return " ".join(parts)

        # Derive exact Type-III EMS denominators and Satterthwaite DF for every model term
        for expr in rhs_terms:
            if expr not in term_meta:
                continue
            tm = term_meta[expr]
            ms_t = float(tm["adj_ms"])
            df_t = int(tm["df"])
            t_type = "Random" if tm["is_random"] else "Fixed"
            fac_set_t = set(tm["involved_facs"])

            if not fac_set_t:
                # Covariates: usually orthogonal to factors, check any unbalanced leakage
                elig_u = [u for u in rand_terms_ordered if c_matrix.get(expr, {}).get(u, 0.0) > 1e-7]
            else:
                elig_u = [
                    u
                    for u in rand_terms_ordered
                    if u != expr
                    and fac_set_t.issubset(set(term_meta[u]["involved_facs"]))
                    and len(term_meta[u]["involved_facs"]) > len(fac_set_t)
                    and c_matrix.get(expr, {}).get(u, 0.0) > 1e-8
                ]

            if not elig_u:
                d_src, d_ms, d_df = "Error", ms_err, float(df_err)
                w_map: list[tuple[str, float]] = []
                w_err = 1.0
            else:
                C_sub = np.array(
                    [[c_matrix[u_r].get(u_c, 0.0) for u_r in elig_u] for u_c in elig_u],
                    dtype=np.float64,
                )
                rhs_c = np.array([c_matrix[expr].get(u_c, 0.0) for u_c in elig_u], dtype=np.float64)
                try:
                    w_vec = np.linalg.solve(C_sub, rhs_c)
                except np.linalg.LinAlgError:
                    w_vec, _, _, _ = np.linalg.lstsq(C_sub, rhs_c, rcond=None)
                w_err = 1.0 - float(np.sum(w_vec))
                w_map = [(term_meta[u]["source"], float(w_vec[idx_u])) for idx_u, u in enumerate(elig_u)]
                d_ms = w_err * ms_err + sum(
                    float(w_vec[idx_u]) * float(term_meta[u]["adj_ms"])
                    for idx_u, u in enumerate(elig_u)
                )
                df_denom_parts = ((w_err * ms_err) ** 2) / max(1, df_err) + sum(
                    ((float(w_vec[idx_u]) * float(term_meta[u]["adj_ms"])) ** 2) / max(1, int(term_meta[u]["df"]))
                    for idx_u, u in enumerate(elig_u)
                )
                d_df = (d_ms ** 2) / df_denom_parts if (d_ms > 0.0 and df_denom_parts > 0.0) else 0.0
                d_src = _fmt_weight_label(w_map, w_err)

            term_denom_map[expr] = (d_src, d_ms, d_df)
            if d_ms > 0.0 and d_df > 0.0:
                new_f = ms_t / d_ms
                new_p = float(stats.f.sf(new_f, df_t, d_df))
            else:
                new_f, new_p = None, None
            tm["f_value"] = new_f
            tm["p_value"] = new_p
            tm["error_term"] = d_src

            # Symbolic EMS formula directly from Type-III projection coefficients c[t, u]
            ems_terms_str = ["Var(Error)"]
            for u_expr in rand_terms_ordered:
                coeff_u = c_matrix.get(expr, {}).get(u_expr, 0.0)
                if coeff_u > 1e-6:
                    ems_terms_str.append(f"{coeff_u:.4g} Var({term_meta[u_expr]['source']})")
            if not tm["is_random"]:
                ems_terms_str.append(f"Q({tm['source']})")
            ems_sym = " + ".join(ems_terms_str)

            ems_rows.append(
                {
                    "source": tm["source"],
                    "type": t_type,
                    "error_term": d_src,
                    "denominator_df": round(d_df, 2) if d_df > 0 else None,
                    "ems": ems_sym,
                }
            )

        ems_rows.append({"source": "Error", "type": "Random", "error_term": None, "denominator_df": df_err, "ems": "Var(Error)"})

        # Exact Type-III ANOVA Method-of-Moments Variance Components: solve C_RR * sigma^2 = MS_R - MS_err * 1
        k_rand = len(rand_terms_ordered)
        var_comps_info: list[tuple[str, str, float, float]] = []
        if k_rand > 0:
            C_RR = np.array(
                [[c_matrix[u_row].get(u_col, 0.0) for u_col in rand_terms_ordered] for u_row in rand_terms_ordered],
                dtype=np.float64,
            )
            rhs_vc = np.array(
                [float(term_meta[u]["adj_ms"]) - ms_err for u in rand_terms_ordered],
                dtype=np.float64,
            )
            try:
                raw_sigma_vec = np.linalg.solve(C_RR, rhs_vc)
            except np.linalg.LinAlgError:
                raw_sigma_vec, _, _, _ = np.linalg.lstsq(C_RR, rhs_vc, rcond=None)
            # Present random main effects then interactions cleanly
            idx_by_expr = {u: idx_u for idx_u, u in enumerate(rand_terms_ordered)}
            neg_sources: list[str] = []
            for expr in rhs_terms:
                if expr in idx_by_expr:
                    raw_val = float(raw_sigma_vec[idx_by_expr[expr]])
                    clamped_val = max(0.0, raw_val)
                    if raw_val < 0.0:
                        neg_sources.append(f"{term_meta[expr]['source']} (raw={raw_val:.4g})")
                    var_comps_info.append((expr, term_meta[expr]["source"], clamped_val, raw_val))
            if neg_sources:
                model_assumptions.append(
                    "Negative raw ANOVA variance component estimate(s) clamped to 0.0: "
                    + ", ".join(neg_sources)
                    + "."
                )

            # Build mixed sandwich covariance (X'X)^-1 X' V_hat X (X'X)^-1 for unbalanced/covariate LSMeans
            V_terms = np.zeros((n, n), dtype=np.float64)
            for expr_v, _src_v, clamped_v, _raw_v in var_comps_info:
                if clamped_v > 0.0:
                    Z_v = Z_map[expr_v]
                    V_terms += clamped_v * (Z_v @ Z_v.T)
            P_ols = xtx_inv_ems @ exog.T
            cov_mixed = (ms_err * xtx_inv_ems) + P_ols @ V_terms @ P_ols.T

        total_vc = sum(v[2] for v in var_comps_info) + ms_err
        for _expr_v, v_src, v_clamped, v_raw in var_comps_info:
            vc_rows.append(
                {
                    "source": v_src,
                    "var_comp": v_clamped,
                    "raw_var_comp": v_raw,
                    "clamped": v_raw < 0.0,
                    "diagnostic": f"Negative raw estimate ({v_raw:.4g}) clamped to 0." if v_raw < 0.0 else None,
                    "pct_total": (100.0 * v_clamped / total_vc) if total_vc > 0 else 0.0,
                    "stdev": math.sqrt(v_clamped),
                }
            )
        vc_rows.append(
            {
                "source": "Error",
                "var_comp": ms_err,
                "raw_var_comp": ms_err,
                "clamped": False,
                "diagnostic": None,
                "pct_total": (100.0 * ms_err / total_vc) if total_vc > 0 else 0.0,
                "stdev": math.sqrt(ms_err),
            }
        )
        vc_rows.append(
            {
                "source": "Total",
                "var_comp": total_vc,
                "raw_var_comp": sum(v[3] for v in var_comps_info) + ms_err,
                "clamped": any(v[3] < 0.0 for v in var_comps_info),
                "diagnostic": None,
                "pct_total": 100.0,
                "stdev": math.sqrt(max(0.0, total_vc)),
            }
        )

    for expr in rhs_terms:
        if expr in term_meta:
            tm = term_meta[expr]
            anova_rows.append(
                {
                    "source": tm["source"],
                    "df": tm["df"],
                    "adj_ss": tm["adj_ss"],
                    "adj_ms": tm["adj_ms"],
                    "f_value": tm["f_value"],
                    "p_value": tm["p_value"],
                    **({"error_term": tm["error_term"]} if "error_term" in tm else {}),
                }
            )

    anova_rows.append(
        {"source": "Error", "df": df_err, "adj_ss": ss_err, "adj_ms": ms_err, "f_value": None, "p_value": None}
    )
    anova_rows.append(
        {"source": "Total", "df": n - 1, "adj_ss": ss_tot, "adj_ms": None, "f_value": None, "p_value": None}
    )

    # Internal Tukey Pairwise Comparisons (LSMeans + Studentized Range)
    tukey_results: list[dict[str, Any]] = []
    if tukey_list:
        params_arr = np.asarray(fit.params, dtype=np.float64)
        cov_base = np.asarray(fit.cov_params(), dtype=np.float64)
        design_info = fit.model.data.orig_exog.design_info
        seen_tf: set[str] = set()
        for fname in tukey_list:
            if fname in seen_tf:
                continue
            seen_tf.add(fname)
            fi = list(factor_names).index(fname)
            fac_key = f"fac_{fi}"
            fac_expr = f"C({fac_key}, Sum)"
            d_src, d_ms, d_df = term_denom_map.get(fac_expr, ("Error", ms_err, float(df_err)))
            if not (d_ms > 0.0 and d_df > 0.0):
                raise ValidationError(f"Tukey comparisons for '{fname}' require a positive denominator MS and DF.")
            if random_set and (not is_balanced or covariate_names) and cov_mixed is not None:
                cov_eff = cov_mixed
            else:
                scale_ratio = d_ms / ms_err if ms_err > 0 else 1.0
                cov_eff = cov_base * scale_ratio

            lvls = all_factor_levels[fi][1]
            k_lvls = len(lvls)
            lvl_vecs = _build_marginal_factor_vectors(design_info, fac_key, lvls, all_factor_levels, cov_means)
            means_rows = []
            for lv in lvls:
                c_vec = lvl_vecs[lv]
                est = float(c_vec @ params_arr)
                se_m = float(math.sqrt(max(0.0, float(c_vec @ cov_eff @ c_vec))))
                means_rows.append({"level": lv, "lsmean": est, "se_mean": se_m})

            q_crit = float(stats.studentized_range.ppf(confidence, k_lvls, d_df))
            pair_rows = []
            nonsig_pairs: set[tuple[str, str]] = set()
            for b_i in range(k_lvls):
                for a_i in range(b_i):
                    l_a, l_b = lvls[a_i], lvls[b_i]
                    d_vec = lvl_vecs[l_b] - lvl_vecs[l_a]
                    diff = float(d_vec @ params_arr)
                    se_d = float(math.sqrt(max(1e-30, float(d_vec @ cov_eff @ d_vec))))
                    t_v = diff / se_d
                    q_v = abs(t_v) * math.sqrt(2.0)
                    p_adj = float(stats.studentized_range.sf(q_v, k_lvls, d_df))
                    margin = (q_crit / math.sqrt(2.0)) * se_d
                    if p_adj >= (1.0 - confidence):
                        nonsig_pairs.add((l_a, l_b))
                    pair_rows.append(
                        {
                            "comparison": f"{l_b} - {l_a}",
                            "diff": diff,
                            "se_diff": se_d,
                            "ci_low": diff - margin,
                            "ci_high": diff + margin,
                            "t_value": t_v,
                            "adjusted_p": p_adj,
                        }
                    )

            means_sorted = sorted(means_rows, key=lambda r: r["lsmean"], reverse=True)
            _tukey_grouping_letters(means_sorted, nonsig_pairs)
            tukey_results.append(
                {
                    "factor": fname,
                    "factor_type": "Fixed",
                    "error_term": d_src,
                    "df_error": round(d_df, 2),
                    "confidence": confidence,
                    "se_basis": (
                        "mixed_sandwich"
                        if (random_set and (not is_balanced or covariate_names) and cov_mixed is not None)
                        else ("ems_scaled" if random_set else "ols_error")
                    ),
                    "means": means_sorted,
                    "pairwise": pair_rows,
                }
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

    out_glm: dict[str, Any] = {
        "test": "General Linear Model (Mixed / Type III Adj SS)" if random_set else "General Linear Model (Type III Adj SS)",
        "response": response_name,
        "factors": list(factor_names),
        "random_factors": [f for f in factor_names if f in random_set],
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
        "model_assumptions": model_assumptions,
    }
    if unsupported_warning:
        out_glm["unsupported_features_warning"] = unsupported_warning
    if ems_rows:
        out_glm["expected_mean_squares"] = ems_rows
        out_glm["variance_components"] = vc_rows
        out_glm["balanced_design"] = is_balanced
        if ems_note:
            out_glm["ems_note"] = ems_note
    if tukey_results:
        out_glm["tukey_comparisons"] = tukey_results
    return out_glm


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
    contrasts: Sequence[Mapping[str, Any]] | None = None,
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
    import statsmodels.formula.api as smf
    from statsmodels.multivariate.manova import MANOVA
    try:
        from statsmodels.multivariate.multivariate_ols import _multivariate_test as _sm_multivariate_test
    except ImportError:
        _sm_multivariate_test = None

    df = pd.DataFrame(data_dict)
    lhs_formula = " + ".join(lhs_names) + " ~ " + " + ".join(rhs_terms)
    fit_y0 = smf.ols("y_0 ~ " + " + ".join(rhs_terms), data=df).fit()
    resid_y0 = np.asarray(fit_y0.resid, dtype=np.float64)
    fitted_y0 = np.asarray(fit_y0.fittedvalues, dtype=np.float64)

    X = np.asarray(fit_y0.model.exog, dtype=np.float64)
    q_cols = X.shape[1]
    u_svd, s_sv, vt_svd = np.linalg.svd(X, full_matrices=False)
    sv_tol = max(X.shape) * np.finfo(np.float64).eps * (float(s_sv[0]) if s_sv.size else 1.0)
    keep_sv = s_sv > sv_tol
    rank_x = int(np.sum(keep_sv))
    df_e_mv = n - rank_x
    if df_e_mv < p_resp:
        raise ValidationError(
            f"MANOVA requires residual error DF >= number of responses ({p_resp}); got {df_e_mv}."
        )
    v_r = vt_svd[keep_sv].T
    s_r = s_sv[keep_sv]
    P_row = v_r @ v_r.T
    xtx_pinv = (v_r / (s_r ** 2)) @ v_r.T

    Y_mat = np.column_stack([num_clean[f"y_{i}"] for i in range(p_resp)])
    B_hat = (v_r / s_r) @ (u_svd[:, keep_sv].T @ Y_mat)
    E_res = Y_mat - X @ B_hat
    E_sscp = E_res.T @ E_res
    eig_e_vals = np.linalg.eigvalsh(0.5 * (E_sscp + E_sscp.T))
    if np.any(eig_e_vals <= 1e-10):
        raise ValidationError(
            "Residual SSCP matrix is singular (check linearly dependent responses or insufficient DF)."
        )

    criterion_map = {
        "Wilks' lambda": "Wilks' Lambda",
        "Pillai's trace": "Pillai's Trace",
        "Hotelling-Lawley trace": "Lawley-Hotelling Trace",
        "Roy's greatest root": "Roy's Largest Root",
    }

    mv_design_info = fit_y0.model.data.orig_exog.design_info

    def _extract_criteria(stat_df: Any, ctx_label: str) -> list[dict[str, Any]]:
        out_rows = []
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
                    f"{ctx_label} produced non-finite test statistics (check linearly dependent responses or insufficient DF)."
                )
            out_rows.append(
                {
                    "criterion": display_name,
                    "value": val,
                    "f_value": fv,
                    "num_df": ndf,
                    "den_df": ddf,
                    "p_value": pv,
                }
            )
        return out_rows

    def _manova_stats_from_sscp(
        E_mat: np.ndarray,
        H_mat: np.ndarray,
        r_contrast: int,
        df_resid_val: int,
        tol_eig: float = 1e-8,
    ) -> Any:
        """Exact SAS/Statsmodels multivariate test criteria fallback independent of private _multivariate_test."""
        eh = np.add(E_mat, H_mat)
        p_dim = int(np.linalg.matrix_rank(eh))
        q_dim = int(r_contrast)
        v_dim = int(df_resid_val)
        eig_all = np.sort(np.linalg.eigvals(np.linalg.solve(eh, H_mat)))
        eigv2 = np.real(eig_all[np.real(eig_all) > tol_eig])
        eigv1 = eigv2 / np.maximum(1.0 - eigv2, 1e-30)

        s_dim = min(p_dim, q_dim)
        m_dim = (abs(p_dim - q_dim) - 1.0) / 2.0
        n_dim = (v_dim - p_dim - 1.0) / 2.0

        wilks_v = float(np.real(np.prod(1.0 - eigv2))) if eigv2.size else 1.0
        pillai_v = float(np.real(np.sum(eigv2))) if eigv2.size else 0.0
        hl_v = float(np.real(np.sum(eigv1))) if eigv1.size else 0.0
        roy_v = float(np.real(np.max(eigv1))) if eigv1.size else 0.0

        # Wilks' Lambda Rao F-approximation
        r_w = v_dim - (p_dim - q_dim + 1.0) / 2.0
        u_w = (p_dim * q_dim - 2.0) / 4.0
        df1_w = float(p_dim * q_dim)
        t_w = math.sqrt((p_dim * p_dim * q_dim * q_dim - 4.0) / (p_dim * p_dim + q_dim * q_dim - 5.0)) if (p_dim * p_dim + q_dim * q_dim - 5.0) > 0 else 1.0
        df2_w = float(r_w * t_w - 2.0 * u_w)
        lmd = wilks_v ** (1.0 / t_w)
        f_w = ((1.0 - lmd) / lmd) * (df2_w / df1_w)
        p_w = float(stats.f.sf(f_w, df1_w, df2_w))

        # Pillai's Trace F-approximation
        df1_p = float(s_dim * (2.0 * m_dim + s_dim + 1.0))
        df2_p = float(s_dim * (2.0 * n_dim + s_dim + 1.0))
        f_p = (df2_p / df1_p) * (pillai_v / (s_dim - pillai_v))
        p_p = float(stats.f.sf(f_p, df1_p, df2_p))

        # Hotelling-Lawley Trace F-approximation
        if n_dim > 1.0:
            b_hl = (p_dim + 2.0 * n_dim) * (q_dim + 2.0 * n_dim) / 2.0 / (2.0 * n_dim + 1.0) / (n_dim - 1.0)
            df1_hl = float(p_dim * q_dim)
            df2_hl = float(4.0 + (p_dim * q_dim + 2.0) / (b_hl - 1.0)) if abs(b_hl - 1.0) > 1e-12 else float(s_dim * (s_dim * n_dim + 1.0))
            c_hl = (df2_hl - 2.0) / 2.0 / n_dim
            f_hl = (df2_hl / df1_hl) * (hl_v / c_hl)
        else:
            df1_hl = float(s_dim * (2.0 * m_dim + s_dim + 1.0))
            df2_hl = float(s_dim * (s_dim * n_dim + 1.0))
            f_hl = (df2_hl / df1_hl) / s_dim * hl_v
        p_hl = float(stats.f.sf(f_hl, df1_hl, df2_hl))

        # Roy's Greatest Root upper-bound F
        r_roy = float(max(p_dim, q_dim))
        df1_r = r_roy
        df2_r = float(v_dim - r_roy + q_dim)
        f_r = (df2_r / df1_r) * roy_v
        p_r = float(stats.f.sf(f_r, df1_r, df2_r))

        return pd.DataFrame(
            {
                "Value": [wilks_v, pillai_v, hl_v, roy_v],
                "Num DF": [df1_w, df1_p, df1_hl, df1_r],
                "Den DF": [df2_w, df2_p, df2_hl, df2_r],
                "F Value": [f_w, f_p, f_hl, f_r],
                "Pr > F": [p_w, p_p, p_hl, p_r],
            },
            index=["Wilks' lambda", "Pillai's trace", "Hotelling-Lawley trace", "Roy's greatest root"],
        )

    def _evaluate_sscp_manova(label_key: str, L_mat_arg: np.ndarray, H_mat: np.ndarray, q_rank: int) -> Any:
        """Evaluate SSCP hypothesis via Statsmodels _multivariate_test when compatible, else exact local solver."""
        if callable(_sm_multivariate_test):
            try:
                sm_res = _sm_multivariate_test(
                    [(label_key, L_mat_arg, None)],
                    fit_y0.model.exog_names,
                    lhs_names,
                    lambda *_, _h=H_mat, _q=q_rank: (E_sscp, _h, _q, df_e_mv),
                )
                stat_df = sm_res.get(label_key, {}).get("stat")
                required_cols = {"Value", "Num DF", "Den DF", "F Value", "Pr > F"}
                if stat_df is not None and required_cols.issubset(set(stat_df.columns)):
                    return stat_df
            except Exception:
                pass
        return _manova_stats_from_sscp(E_sscp, H_mat, q_rank, df_e_mv)

    tests_by_term: list[dict[str, Any]] = []
    if rank_x == q_cols:
        try:
            mv = MANOVA.from_formula(lhs_formula, data=df)
            res = mv.mv_test(skip_intercept_test=True)
        except Exception as exc:
            raise ValidationError(f"MANOVA failed (check residual error DF >= number of responses): {exc}") from exc
        for expr in rhs_terms:
            if expr not in res.results:
                continue
            criteria_rows = _extract_criteria(res.results[expr]["stat"], f"MANOVA term '{term_labels.get(expr, expr)}'")
            tests_by_term.append({"term": term_labels.get(expr, expr), "criteria": criteria_rows})
    else:
        # Rank-deficient design (e.g., empty interaction cells): evaluate Type-III estimable subspace terms
        for expr in rhs_terms:
            sl = mv_design_info.term_name_slices.get(expr)
            if sl is None:
                continue
            L_raw = np.zeros((sl.stop - sl.start, q_cols), dtype=np.float64)
            for ri, ci in enumerate(range(sl.start, sl.stop)):
                L_raw[ri, ci] = 1.0
            # Retain estimable rows in row(X) via SVD of L_raw projected onto P_row only if fully estimable,
            # or evaluate orthogonalized estimable subset if term does not depend on missing cells
            est_diff = L_raw - L_raw @ P_row
            if float(np.max(np.abs(est_diff))) <= 1e-6:
                r_t = int(np.linalg.matrix_rank(L_raw, tol=1e-8))
                if r_t > 0:
                    M_t = L_raw @ xtx_pinv @ L_raw.T
                    if abs(float(np.linalg.det(M_t))) > 1e-12:
                        LB_t = L_raw @ B_hat
                        H_t = LB_t.T @ np.linalg.inv(M_t) @ LB_t
                        stat_df_t = _evaluate_sscp_manova(expr, L_raw, H_t, r_t)
                        criteria_rows = _extract_criteria(stat_df_t, f"MANOVA term '{term_labels.get(expr, expr)}'")
                        tests_by_term.append({"term": term_labels.get(expr, expr), "criteria": criteria_rows})

    if not tests_by_term and not contrasts:
        raise ValidationError("MANOVA produced no estimable factor tests.")

    custom_contrast_results: list[dict[str, Any]] = []
    if contrasts:
        all_fac_levels: list[tuple[str, list[str]]] = [
            (f"f_{i}", sorted(set(cat_clean[f"f_{i}"]))) for i in range(len(factor_names))
        ]

        for c_idx, c_spec in enumerate(contrasts):
            c_name = str(c_spec.get("name") or f"Contrast {c_idx + 1}").strip()
            c_factor = str(c_spec.get("factor") or "").strip()
            if c_factor not in factor_names:
                raise ValidationError(
                    f"Contrast '{c_name}': factor '{c_factor}' not found in MANOVA factors {list(factor_names)}."
                )
            fi = list(factor_names).index(c_factor)
            fac_key = f"f_{fi}"
            lvls = all_fac_levels[fi][1]
            raw_mat = c_spec.get("matrix")
            if not isinstance(raw_mat, Sequence) or isinstance(raw_mat, (str, bytes)) or len(raw_mat) == 0:
                raise ValidationError(f"Contrast '{c_name}' must supply a non-empty 2D numeric matrix.")

            c_vecs = _build_marginal_factor_vectors(mv_design_info, fac_key, lvls, all_fac_levels, {})
            L_rows: list[np.ndarray] = []
            for r_i, row_vals in enumerate(raw_mat):
                if not isinstance(row_vals, Sequence) or isinstance(row_vals, (str, bytes)) or len(row_vals) != len(lvls):
                    raise ValidationError(
                        f"Contrast '{c_name}' row {r_i + 1}: expected {len(lvls)} entries matching levels {lvls}."
                    )
                coeffs: list[float] = []
                for v in row_vals:
                    try:
                        fv = float(v)
                    except (TypeError, ValueError) as exc:
                        raise ValidationError(f"Contrast '{c_name}' contains non-numeric entry '{v}'.") from exc
                    if not math.isfinite(fv):
                        raise ValidationError(f"Contrast '{c_name}' contains non-finite value.")
                    coeffs.append(fv)
                l_beta = sum((coeffs[k] * c_vecs[lvls[k]] for k in range(len(lvls))), np.zeros(q_cols, dtype=np.float64))
                L_rows.append(l_beta)

            L_mat = np.vstack(L_rows)
            # 1. Per-row algebraic estimability: L_i must lie strictly in row-space(X)
            bad_rows = [
                r_i + 1
                for r_i, l_r in enumerate(L_rows)
                if float(np.max(np.abs(l_r - (l_r @ P_row.T)))) > 1e-6 * max(1.0, float(np.linalg.norm(l_r)))
            ]
            if bad_rows:
                raise ValidationError(
                    f"Contrast '{c_name}' row(s) {bad_rows} are non-estimable in the fitted MANOVA design "
                    "(contrast weights depend on empty/unobserved factor combinations)."
                )
            # 2. Distinguish rank-deficient contrast collection from estimability failures
            r_L = int(np.linalg.matrix_rank(L_mat, tol=1e-8))
            if r_L == 0 or r_L < L_mat.shape[0]:
                raise ValidationError(
                    f"Contrast '{c_name}' contrast collection is rank-deficient or zero-rank (rank={r_L}, rows={L_mat.shape[0]})."
                )

            M_cov = L_mat @ xtx_pinv @ L_mat.T
            if abs(float(np.linalg.det(M_cov))) < 1e-14:
                raise ValidationError(f"Contrast '{c_name}' hypothesis covariance matrix is singular.")
            LB_c = L_mat @ B_hat
            try:
                M_inv = np.linalg.inv(M_cov)
                H_c = LB_c.T @ M_inv @ LB_c
                c_stat_df = _evaluate_sscp_manova(c_name, L_mat, H_c, r_L)
            except Exception as exc:
                raise ValidationError(f"Contrast '{c_name}' MANOVA evaluation failed: {exc}") from exc
            crit_rows = _extract_criteria(c_stat_df, f"Contrast '{c_name}'")
            custom_contrast_results.append(
                {
                    "name": c_name,
                    "factor": c_factor,
                    "levels": lvls,
                    "df_hypothesis": r_L,
                    "df_error": df_e_mv,
                    "rank": r_L,
                    "estimable": True,
                    "matrix": [[float(x) for x in r] for r in raw_mat],
                    "criteria": crit_rows,
                }
            )

    out_manova: dict[str, Any] = {
        "test": "General MANOVA",
        "responses": list(response_names),
        "factors": list(factor_names),
        "n": n,
        "n_missing": n_missing,
        "design_rank": rank_x,
        "design_columns": q_cols,
        "rank_deficient_design": rank_x < q_cols,
        "terms": tests_by_term,
        "residuals": resid_y0.tolist(),
        "diagnostics": {
            "fitted": fitted_y0.tolist(),
            "residuals": resid_y0.tolist(),
            "raw_fitted": _align_raw(fitted_y0, valid_indices, n_raw),
            "raw_residuals": _align_raw(resid_y0, valid_indices, n_raw),
        },
    }
    if custom_contrast_results:
        out_manova["custom_contrasts"] = custom_contrast_results
    return out_manova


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
