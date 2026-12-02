"""OLS Simple and Multiple Linear Regression with Minitab Terms, Stepwise, Box-Cox, WLS, and Diagnostics."""

from __future__ import annotations

import itertools
import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import ValidationError, is_missing


def _solve_wls_stats(
    design: np.ndarray,
    y: np.ndarray,
    w_sqrt: np.ndarray,
    fit_intercept: bool,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, float, np.ndarray, np.ndarray, np.ndarray]:
    """Compute OLS/WLS beta, y_hat, residuals, sse, se_beta, xtx_inv, p_vals via column-scaled QR."""
    n, p = design.shape
    xw = design * w_sqrt[:, None]
    yw = y * w_sqrt
    # Scale columns by L2 norm first, so that the rank test is not fooled by predictors on very
    # different scales (e.g. x and x^10), then test rank on the scaled matrix.
    col_norms = np.linalg.norm(xw, axis=0)
    if np.any(col_norms == 0.0):
        raise ValidationError("A term is identically zero; remove it from the model.")
    xw_scaled = xw / col_norms[None, :]
    rank = int(np.linalg.matrix_rank(xw_scaled))
    if rank < p:
        raise ValidationError(
            "The terms are too highly correlated to estimate separately (exact or near-exact collinearity). "
            "Remove a term, or center/scale the predictors (for polynomials, use coded or centered x)."
        )
    q_mat, r_mat = np.linalg.qr(xw_scaled, mode="reduced")
    if float(np.linalg.cond(xw_scaled)) > 1e14:
        raise ValidationError(
            "Severe ill-conditioning / near-collinearity detected (condition number > 1e14); "
            "model cannot be reliably estimated without centering/orthogonal polynomials."
        )
    if float(np.min(np.abs(np.diag(r_mat)))) < 1e-12:
        raise ValidationError("Design matrix is nearly singular (extreme multicollinearity among terms).")

    beta_scaled = np.linalg.solve(r_mat, q_mat.T @ yw)
    # One step of iterative refinement on the residual recovers digits lost to ill-conditioning
    beta_scaled = beta_scaled + np.linalg.solve(r_mat, q_mat.T @ (yw - xw_scaled @ beta_scaled))
    beta = beta_scaled / col_norms
    r_inv = np.linalg.solve(r_mat, np.eye(p, dtype=np.float64))
    inv_scaled = r_inv @ r_inv.T
    xtx_inv = (inv_scaled / col_norms[:, None]) / col_norms[None, :]

    y_hat = design @ beta
    residuals = y - y_hat
    weighted_res = residuals * w_sqrt
    sse = float(np.sum(weighted_res**2))
    df_err = max(1, n - p)
    mse = sse / df_err
    se_beta = np.sqrt(np.maximum(np.diag(xtx_inv) * mse, 0.0))
    t_vals = np.where(se_beta > 0.0, beta / np.where(se_beta > 0.0, se_beta, 1.0), 0.0)
    p_vals = 2.0 * stats.t.sf(np.abs(t_vals), df_err)
    return beta, y_hat, residuals, sse, se_beta, xtx_inv, p_vals


def _info_criterion(n: int, p: int, sse: float, kind: str) -> float:
    sse_s = max(sse, 1e-18)
    if kind == "bic":
        return n * math.log(sse_s / n) + p * math.log(n)
    # AICc (Minitab default information criterion)
    aic = n * math.log(sse_s / n) + 2.0 * p
    denom = max(1, n - p - 1)
    return aic + (2.0 * p * (p + 1)) / denom


def _run_stepwise(
    candidate_cols: list[np.ndarray],
    candidate_names: list[str],
    candidate_parents: list[set[int]],
    y: np.ndarray,
    w_sqrt: np.ndarray,
    fit_intercept: bool,
    method: str,
    alpha_enter: float,
    alpha_remove: float,
    criterion: str,
    enforce_hierarchy: bool,
) -> tuple[list[int], list[dict[str, Any]]]:
    n = y.size
    m = len(candidate_cols)
    if m == 0:
        return [], []
    const_col = [np.ones(n, dtype=np.float64)] if fit_intercept else []
    offset = 1 if fit_intercept else 0

    def _fit_subset(idxs: list[int]) -> tuple[float, np.ndarray, float]:
        cols = const_col + [candidate_cols[i] for i in idxs]
        if not cols:
            return float(np.sum((y * w_sqrt) ** 2)), np.array([]), float("inf")
        mat = np.column_stack(cols)
        _, _, _, sse, _, _, p_vals = _solve_wls_stats(mat, y, w_sqrt, fit_intercept)
        ic = _info_criterion(n, mat.shape[1] + 1, sse, criterion)
        return sse, p_vals[offset:], ic

    active: list[int] = list(range(m)) if method == "backward" else []
    history: list[dict[str, Any]] = []
    max_steps = max(4, m * 3)

    for step_idx in range(1, max_steps + 1):
        changed = False
        # Forward add check
        if method in ("forward", "stepwise"):
            avail = [
                i for i in range(m)
                if i not in active and (not enforce_hierarchy or candidate_parents[i].issubset(set(active)))
            ]
            best_i = None
            best_metric = float("inf")
            _, _, cur_ic = _fit_subset(active)
            for i in avail:
                try:
                    _, p_sub, ic_cand = _fit_subset(active + [i])
                except ValidationError:
                    continue
                p_new = float(p_sub[-1])
                score = p_new if criterion == "pvalue" else ic_cand
                if score < best_metric:
                    best_metric = score
                    best_i = i
                    best_p = p_new
                    best_ic = ic_cand
            if best_i is not None:
                accept = (best_p <= alpha_enter) if criterion == "pvalue" else (best_ic < cur_ic - 1e-6)
                if accept:
                    active.append(best_i)
                    changed = True
                    history.append({
                        "step": step_idx,
                        "action": "Add",
                        "term": candidate_names[best_i],
                        "p_value": best_p,
                        "ic": best_ic,
                    })

        # Backward removal check
        if method in ("backward", "stepwise") and active:
            if not (method == "stepwise" and changed and criterion != "pvalue"):
                try:
                    _, p_cur, cur_ic = _fit_subset(active)
                except ValidationError:
                    p_cur = np.array([])
                    cur_ic = float("inf")
                worst_pos = None
                worst_score = -float("inf")
                worst_p = 0.0
                best_drop_ic = cur_ic
                for pos, idx in enumerate(active):
                    if enforce_hierarchy and any(idx in candidate_parents[other] for other in active if other != idx):
                        continue
                    if criterion == "pvalue":
                        pval = float(p_cur[pos])
                        if pval > worst_score:
                            worst_score = pval
                            worst_pos = pos
                            worst_p = pval
                    else:
                        rem = [active[j] for j in range(len(active)) if j != pos]
                        try:
                            _, _, ic_rem = _fit_subset(rem)
                        except ValidationError:
                            continue
                        if cur_ic - ic_rem > worst_score:
                            worst_score = cur_ic - ic_rem
                            worst_pos = pos
                            best_drop_ic = ic_rem
                drop = False
                if worst_pos is not None:
                    drop = (worst_p > alpha_remove) if criterion == "pvalue" else (best_drop_ic < cur_ic - 1e-6)
                if drop and worst_pos is not None:
                    removed = active.pop(worst_pos)
                    changed = True
                    history.append({
                        "step": step_idx,
                        "action": "Remove",
                        "term": candidate_names[removed],
                        "p_value": worst_p if criterion == "pvalue" else None,
                        "ic": best_drop_ic,
                    })

        if not changed:
            break

    if not active and m > 0:
        # Keep strongest single main-effect term if empty under strict alpha
        best_single = min(range(m), key=lambda i: float(_fit_subset([i])[1][0]))
        active = [best_single]
    return sorted(active), history


def fit_linear_regression(
    response: Sequence[Any],
    predictors: Sequence[Sequence[Any]] = (),
    response_name: str = "Y",
    predictor_names: Sequence[str] | None = None,
    include_interactions: bool = False,
    include_squares: bool = False,
    enforce_hierarchy: bool = True,
    stepwise_method: Literal["none", "stepwise", "forward", "backward"] = "none",
    alpha_enter: float = 0.15,
    alpha_remove: float = 0.15,
    stepwise_criterion: Literal["pvalue", "aicc", "bic"] = "pvalue",
    weights: Sequence[Any] | None = None,
    confidence: float = 0.95,
    fit_intercept: bool = True,
    boxcox_mode: Literal["none", "optimal", "lambda_0", "lambda_0.5", "custom"] = "none",
    boxcox_lambda: float | None = None,
    categorical_predictors: Sequence[Sequence[Any]] | None = None,
    categorical_names: Sequence[str] | None = None,
    reference_levels: dict[str, str] | None = None,
    _return_internal: bool = False,
) -> dict[str, Any]:
    """Fit OLS/WLS regression with Continuous & Categorical predictors, Terms, Stepwise, Box-Cox, ANOVA, VIF, PRESS, and Diagnostics."""
    cat_cols = list(categorical_predictors or [])
    k = len(predictors)
    k_cat = len(cat_cols)
    if k + k_cat == 0:
        raise ValidationError("Select at least 1 continuous or categorical predictor column.")
    if predictor_names is None:
        predictor_names = [f"X{i+1}" for i in range(k)]
    if len(predictor_names) != k:
        raise ValidationError("predictor_names length must match predictors.")
    if categorical_names is None:
        categorical_names = [f"Factor{i+1}" for i in range(k_cat)]
    if len(categorical_names) != k_cat:
        raise ValidationError("categorical_names length must match categorical_predictors.")

    n_raw = len(response)
    for name, col in zip(predictor_names, predictors):
        if len(col) != n_raw:
            raise ValidationError(f"Predictor '{name}' length ({len(col)}) != response length ({n_raw}).")
    for name, col in zip(categorical_names, cat_cols):
        if len(col) != n_raw:
            raise ValidationError(f"Categorical predictor '{name}' length ({len(col)}) != response length ({n_raw}).")
    if weights is not None and len(weights) != n_raw:
        raise ValidationError("Weights column length must match response length.")

    # Fast vectorized path when all inputs are clean finite numeric values and no categorical columns;
    # fall back to exact row-by-row missing/error handling otherwise.
    use_fast = False
    y_raw_arr = np.empty(0, dtype=np.float64)
    x_base = np.empty((0, k), dtype=np.float64)
    cat_clean_cols: list[list[str]] = [[] for _ in range(k_cat)]
    w_arr = np.empty(0, dtype=np.float64)
    valid_row_indices: list[int] = []
    n_missing = 0
    if n_raw > 0 and k_cat == 0 and k > 0:
        try:
            y_cand = np.asarray(response, dtype=np.float64)
            x_cols_cand = [np.asarray(col, dtype=np.float64) for col in predictors]
            w_cand = np.asarray(weights, dtype=np.float64) if weights is not None else None
            if (
                y_cand.ndim == 1
                and all(xc.ndim == 1 for xc in x_cols_cand)
                and np.all(np.isfinite(y_cand))
                and all(np.all(np.isfinite(xc)) for xc in x_cols_cand)
                and (w_cand is None or (w_cand.ndim == 1 and np.all(np.isfinite(w_cand) & (w_cand > 0.0))))
            ):
                y_raw_arr = y_cand
                x_base = np.column_stack(x_cols_cand)
                w_arr = w_cand if w_cand is not None else np.ones(n_raw, dtype=np.float64)
                valid_row_indices = list(range(n_raw))
                use_fast = True
        except (TypeError, ValueError):
            use_fast = False

    if not use_fast:
        # Listwise deletion on missing values; reject non-numeric values in numeric columns
        y_list: list[float] = []
        x_rows: list[list[float]] = []
        w_list: list[float] = []
        for row_idx in range(n_raw):
            ry = response[row_idx]
            rxs = [col[row_idx] for col in predictors]
            rcs = [col[row_idx] for col in cat_cols]
            rw = weights[row_idx] if weights is not None else 1.0
            if (
                is_missing(ry)
                or any(is_missing(v) for v in rxs)
                or any(is_missing(v) for v in rcs)
                or (weights is not None and is_missing(rw))
            ):
                n_missing += 1
                continue
            try:
                yf = float(ry)
                wf = float(rw) if weights is not None else 1.0
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Response '{response_name}' row {row_idx+1} is non-numeric ('{ry}').") from exc
            if not math.isfinite(yf) or not math.isfinite(wf) or wf <= 0.0:
                raise ValidationError(f"Response/Weight row {row_idx+1} must be finite (and weights > 0).")
            row_nums: list[float] = []
            for pname, rx in zip(predictor_names, rxs):
                try:
                    xf = float(rx)
                except (TypeError, ValueError) as exc:
                    raise ValidationError(f"Predictor '{pname}' row {row_idx+1} is non-numeric ('{rx}').") from exc
                if not math.isfinite(xf):
                    raise ValidationError(f"Predictor '{pname}' row {row_idx+1} is not finite.")
                row_nums.append(xf)
            y_list.append(yf)
            x_rows.append(row_nums)
            for ci, rcv in enumerate(rcs):
                cat_clean_cols[ci].append(str(rcv).strip())
            w_list.append(wf)
            valid_row_indices.append(row_idx)

        y_raw_arr = np.asarray(y_list, dtype=np.float64)
        x_base = np.asarray(x_rows, dtype=np.float64) if k > 0 else np.empty((len(y_list), 0), dtype=np.float64)
        w_arr = np.asarray(w_list, dtype=np.float64)

    w_sqrt = np.sqrt(w_arr)
    n = int(y_raw_arr.size)

    # Candidate model terms (continuous + categorical reference-coded dummies + squares + 2-way interactions)
    cand_cols: list[np.ndarray] = [x_base[:, j] for j in range(k)]
    cand_names: list[str] = list(predictor_names)
    cand_parents: list[set[int]] = [set() for _ in range(k)]
    cand_specs: list[dict[str, Any]] = [{"kind": "cont", "col_idx": j, "name": predictor_names[j]} for j in range(k)]

    ref_map = reference_levels or {}
    cat_meta: list[dict[str, Any]] = []
    cat_dummy_indices: list[list[int]] = []
    for c_idx, cname in enumerate(categorical_names):
        vals = cat_clean_cols[c_idx]
        uniq = sorted(set(vals))
        if len(uniq) < 2:
            raise ValidationError(f"Categorical predictor '{cname}' must have at least 2 distinct levels.")
        ref = ref_map.get(cname, uniq[0])
        if ref not in uniq:
            raise ValidationError(f"Reference level '{ref}' not found in categorical predictor '{cname}' ({uniq}).")
        dummy_idxs: list[int] = []
        non_ref_levels = [lv for lv in uniq if lv != ref]
        for lv in non_ref_levels:
            d_arr = np.array([1.0 if v == lv else 0.0 for v in vals], dtype=np.float64)
            idx_pos = len(cand_cols)
            cand_cols.append(d_arr)
            tname = f"{cname} ({lv})"
            cand_names.append(tname)
            cand_parents.append(set())
            cand_specs.append({"kind": "cat", "cat_idx": c_idx, "level": lv, "name": tname})
            dummy_idxs.append(idx_pos)
        cat_dummy_indices.append(dummy_idxs)
        cat_meta.append({"name": cname, "levels": uniq, "reference": ref})

    if include_squares and k > 0:
        for j in range(k):
            cand_cols.append(x_base[:, j] ** 2)
            tname = f"{predictor_names[j]}*{predictor_names[j]}"
            cand_names.append(tname)
            cand_parents.append({j})
            cand_specs.append({"kind": "sq", "col_idx": j, "name": tname})

    if include_interactions:
        for i, j in itertools.combinations(range(k), 2):
            cand_cols.append(x_base[:, i] * x_base[:, j])
            tname = f"{predictor_names[i]}*{predictor_names[j]}"
            cand_names.append(tname)
            cand_parents.append({i, j})
            cand_specs.append({"kind": "cc", "i": i, "j": j, "name": tname})
        for ci, c_name in enumerate(categorical_names):
            for d_idx in cat_dummy_indices[ci]:
                lv = cand_specs[d_idx]["level"]
                for j in range(k):
                    cand_cols.append(cand_cols[d_idx] * x_base[:, j])
                    tname = f"{predictor_names[j]}*{c_name} ({lv})"
                    cand_names.append(tname)
                    cand_parents.append({j, d_idx})
                    cand_specs.append({"kind": "xc", "cont_idx": j, "cat_idx": ci, "level": lv, "name": tname})
        if k_cat >= 2:
            for ca, cb in itertools.combinations(range(k_cat), 2):
                for da in cat_dummy_indices[ca]:
                    lva = cand_specs[da]["level"]
                    for db in cat_dummy_indices[cb]:
                        lvb = cand_specs[db]["level"]
                        cand_cols.append(cand_cols[da] * cand_cols[db])
                        tname = f"{categorical_names[ca]} ({lva})*{categorical_names[cb]} ({lvb})"
                        cand_names.append(tname)
                        cand_parents.append({da, db})
                        cand_specs.append({"kind": "catcat", "ca": ca, "la": lva, "cb": cb, "lb": lvb, "name": tname})

    # Optional Box-Cox transformation on Y
    y = y_raw_arr
    boxcox_info: dict[str, Any] | None = None
    if boxcox_mode != "none":
        if np.any(y_raw_arr <= 0.0):
            raise ValidationError("Box-Cox response transformation requires strictly positive response values (> 0).")
        if boxcox_mode == "lambda_0":
            lmbda = 0.0
            y = np.log(y_raw_arr)
        elif boxcox_mode == "lambda_0.5":
            lmbda = 0.5
            y = stats.boxcox(y_raw_arr, lmbda=0.5)
        elif boxcox_mode == "custom" and boxcox_lambda is not None:
            lmbda = float(boxcox_lambda)
            y = stats.boxcox(y_raw_arr, lmbda=lmbda)
        else:
            # Estimate optimal Box-Cox lambda on Y using full design matrix residuals
            full_mat = np.column_stack(([np.ones(n)] if fit_intercept else []) + cand_cols)
            _, lmbda_raw = stats.boxcox(y_raw_arr)
            # Refine via profile log-likelihood using geometric mean normalized Box-Cox over [-2, 2]
            gm = float(np.exp(np.mean(np.log(y_raw_arr))))
            best_ll = -float("inf")
            best_l = float(lmbda_raw)
            for l_try in np.linspace(-2.0, 2.0, 41):
                l_val = float(round(l_try, 2))
                yt = np.log(y_raw_arr) * gm if abs(l_val) < 1e-9 else ((y_raw_arr**l_val - 1.0) / (l_val * (gm ** (l_val - 1.0))))
                try:
                    b_try, _, _, _ = np.linalg.lstsq(full_mat * w_sqrt[:, None], yt * w_sqrt, rcond=None)
                    res_try = (yt - full_mat @ b_try) * w_sqrt
                    sse_t = max(1e-18, float(np.sum(res_try**2)))
                    ll_t = -0.5 * n * math.log(sse_t / n)
                    if ll_t > best_ll:
                        best_ll = ll_t
                        best_l = l_val
                except Exception:
                    continue
            lmbda = best_l
            y = np.log(y_raw_arr) if abs(lmbda) < 1e-9 else stats.boxcox(y_raw_arr, lmbda=lmbda)
        boxcox_info = {"mode": boxcox_mode, "lambda": float(lmbda)}

    # Optional Stepwise selection
    stepwise_history: list[dict[str, Any]] = []
    if stepwise_method != "none":
        active_idxs, stepwise_history = _run_stepwise(
            cand_cols,
            cand_names,
            cand_parents,
            y,
            w_sqrt,
            fit_intercept,
            stepwise_method,
            alpha_enter,
            alpha_remove,
            stepwise_criterion,
            enforce_hierarchy,
        )
    else:
        active_idxs = list(range(len(cand_cols)))

    active_names = [cand_names[i] for i in active_idxs]
    x_mat = np.column_stack([cand_cols[i] for i in active_idxs])
    k_act = x_mat.shape[1]
    p = k_act + (1 if fit_intercept else 0)
    if n <= p:
        raise ValidationError(f"Need at least {p + 1} complete observations to fit {k_act} terms; got {n}.")

    design = np.column_stack([np.ones(n, dtype=np.float64), x_mat]) if fit_intercept else x_mat
    beta, y_hat, residuals, ss_error, se_beta, xtx_inv, p_vals = _solve_wls_stats(
        design, y, w_sqrt, fit_intercept
    )

    # Total SS: corrected for the mean when the model has a constant; uncorrected (sum of y^2)
    # for a model through the origin, as in Minitab and the NIST StRD certified values.
    if weights is not None:
        y_mean = float(np.sum(w_arr * y) / np.sum(w_arr))
        y_ref = y_mean if fit_intercept else 0.0
        ss_total = float(np.sum(w_arr * ((y - y_ref) ** 2)))
    else:
        y_mean = float(np.mean(y))
        y_ref = y_mean if fit_intercept else 0.0
        ss_total = float(np.sum((y - y_ref) ** 2))
    ss_reg = max(0.0, ss_total - ss_error)

    df_reg = k_act
    df_err = n - p
    df_tot = n - (1 if fit_intercept else 0)
    ms_reg = ss_reg / max(1, df_reg)
    ms_err = ss_error / df_err
    s = math.sqrt(ms_err)

    f_reg = (ms_reg / ms_err) if ms_err > 0.0 else None
    p_reg = float(stats.f.sf(f_reg, df_reg, df_err)) if f_reg is not None else None

    r_sq = (ss_reg / ss_total) * 100.0 if ss_total > 0.0 else 0.0
    r_sq_adj = (1.0 - (ms_err / (ss_total / max(1, df_tot)))) * 100.0 if ss_total > 0.0 else 0.0

    # Leverage h_ii, PRESS, Cook's Distance
    xw = design * w_sqrt[:, None]
    leverage = np.einsum("ij,jk,ik->i", xw, xtx_inv, xw)
    press_terms = np.where(leverage < 1.0 - 1e-12, (residuals * w_sqrt) / (1.0 - leverage), residuals * w_sqrt)
    press = float(np.sum(press_terms**2))
    r_sq_pred = max(0.0, (1.0 - press / ss_total) * 100.0) if ss_total > 0.0 else 0.0

    # VIFs
    vifs: list[float | None] = ([None] if fit_intercept else [])
    if k_act == 1:
        vifs.append(1.0)
    else:
        for j in range(k_act):
            target_col = x_mat[:, j]
            other_cols = np.delete(x_mat, j, axis=1)
            sub_design = np.column_stack([np.ones(n), other_cols]) if fit_intercept else other_cols
            sub_beta, _, _, _ = np.linalg.lstsq(sub_design, target_col, rcond=None)
            sub_res = target_col - sub_design @ sub_beta
            sub_tot = float(np.sum((target_col - np.mean(target_col)) ** 2)) if fit_intercept else float(np.sum(target_col**2))
            sub_r2 = 1.0 - (float(np.sum(sub_res**2)) / sub_tot) if sub_tot > 0 else 1.0
            vif: float | None = (1.0 / (1.0 - sub_r2)) if sub_r2 < 1.0 - 1e-12 else None
            vifs.append(vif)

    term_names = (["Constant"] if fit_intercept else []) + active_names
    t_crit = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, df_err))
    coef_table = []
    for idx, term in enumerate(term_names):
        b = float(beta[idx])
        se = float(se_beta[idx])
        t_val = (b / se) if se > 0.0 else None
        p_val = float(p_vals[idx]) if t_val is not None else None
        coef_table.append({
            "term": term,
            "coef": b,
            "se_coef": se,
            "ci_low": b - t_crit * se,
            "ci_high": b + t_crit * se,
            "t_value": t_val,
            "p_value": p_val,
            "vif": vifs[idx],
        })

    # Standardized residuals & Cook's distance
    denom = s * np.sqrt(np.maximum(1.0 - leverage, 1e-12))
    std_residuals = (residuals * w_sqrt) / denom
    cook_d = (std_residuals**2 / p) * (leverage / np.maximum(1.0 - leverage, 1e-12))

    # Row-aligned storage vectors (matching n_raw length so worksheet storage aligns cleanly!)
    def _align(vec: np.ndarray) -> list[float | None]:
        if n_missing == 0 and len(valid_row_indices) == n_raw:
            return vec.tolist()
        out: list[float | None] = [None] * n_raw
        for pos, r_i in enumerate(valid_row_indices):
            out[r_i] = float(vec[pos])
        return out

    eq_parts = []
    if fit_intercept:
        eq_parts.append(f"{float(beta[0]):.5g}")
        b_start = 1
    else:
        b_start = 0
    for idx_t, tname in enumerate(active_names):
        b_val = float(beta[b_start + idx_t])
        sign = "+" if b_val >= 0 else "-"
        eq_parts.append(f"{sign} {abs(b_val):.5g}*{tname}")
    equation_str = f"{response_name} = " + " ".join(eq_parts) if eq_parts else f"{response_name} = 0"

    result: dict[str, Any] = {
        "response": response_name,
        "predictors": active_names,
        "categorical_factors": cat_meta,
        "equation": equation_str,
        "n": n,
        "n_missing": n_missing,
        "confidence": confidence,
        "weighted": weights is not None,
        "fit_intercept": fit_intercept,
        "boxcox_info": boxcox_info,
        "stepwise_method": stepwise_method,
        "stepwise_history": stepwise_history,
        "model_summary": {
            "s": s,
            "r_sq": r_sq,
            "r_sq_adj": r_sq_adj,
            "r_sq_pred": r_sq_pred,
        },
        "coefficients": coef_table,
        "anova_table": [
            {"source": "Regression", "df": df_reg, "ss": ss_reg, "ms": ms_reg, "f_value": f_reg, "p_value": p_reg},
            {"source": "Error", "df": df_err, "ss": ss_error, "ms": ms_err, "f_value": None, "p_value": None},
            {"source": "Total", "df": df_tot, "ss": ss_total, "ms": None, "f_value": None, "p_value": None},
        ],
        "diagnostics": {
            "fitted": y_hat.tolist(),
            "residuals": residuals.tolist(),
            "std_residuals": std_residuals.tolist(),
            "leverage": leverage.tolist(),
            "cook_distance": cook_d.tolist(),
            "observed_y": y.tolist(),
            "x_first": x_mat[:, 0].tolist() if k_act == 1 else None,
            "raw_fitted": _align(y_hat),
            "raw_residuals": _align(residuals),
            "raw_std_residuals": _align(std_residuals),
            "raw_leverage": _align(leverage),
            "raw_cook_distance": _align(cook_d),
        },
        "fitted_spec": {
            "response_name": response_name,
            "equation": equation_str,
            "predictor_names": list(predictor_names),
            "predictor_means": [float(np.mean(x_base[:, j])) for j in range(k)],
            "categorical_meta": cat_meta,
            "active_specs": [cand_specs[i] for i in active_idxs],
            "beta": beta.tolist(),
            "xtx_inv": xtx_inv.tolist(),
            "s": float(s),
            "df_err": int(df_err),
            "fit_intercept": bool(fit_intercept),
            "boxcox_info": boxcox_info,
        },
    }
    if _return_internal:
        result["_internal"] = {
            "active_specs": [cand_specs[i] for i in active_idxs],
            "beta": beta,
            "xtx_inv": xtx_inv,
            "s": s,
            "t_crit": t_crit,
            "fit_intercept": fit_intercept,
            "predictor_names": list(predictor_names),
            "categorical_meta": cat_meta,
            "boxcox_info": boxcox_info,
        }
    return result


def predict_linear_regression(
    response: Sequence[Any] | None = None,
    predictors: Sequence[Sequence[Any]] = (),
    new_continuous: Sequence[Sequence[Any]] = (),
    response_name: str = "Y",
    predictor_names: Sequence[str] | None = None,
    categorical_predictors: Sequence[Sequence[Any]] | None = None,
    categorical_names: Sequence[str] | None = None,
    new_categorical: Sequence[Sequence[Any]] | None = None,
    reference_levels: dict[str, str] | None = None,
    include_interactions: bool = False,
    include_squares: bool = False,
    enforce_hierarchy: bool = True,
    stepwise_method: Literal["none", "stepwise", "forward", "backward"] = "none",
    alpha_enter: float = 0.15,
    alpha_remove: float = 0.15,
    stepwise_criterion: Literal["pvalue", "aicc", "bic"] = "pvalue",
    weights: Sequence[Any] | None = None,
    confidence: float = 0.95,
    fit_intercept: bool = True,
    boxcox_mode: Literal["none", "optimal", "lambda_0", "lambda_0.5", "custom"] = "none",
    boxcox_lambda: float | None = None,
    fitted_spec: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Predict response mean CI and individual PI for new predictor settings from fitted OLS/WLS model."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence level must be in [0.50, 1.0).")

    if fitted_spec is not None:
        try:
            beta = np.asarray(fitted_spec["beta"], dtype=np.float64)
            xtx_inv = np.asarray(fitted_spec["xtx_inv"], dtype=np.float64)
            s = float(fitted_spec["s"])
            df_err = int(fitted_spec["df_err"])
            active_specs = list(fitted_spec["active_specs"])
            cat_meta = list(fitted_spec.get("categorical_meta") or [])
            pred_names_eff = list(fitted_spec.get("predictor_names") or [])
            fit_int_eff = bool(fitted_spec.get("fit_intercept", True))
            bc_info = fitted_spec.get("boxcox_info")
            eq_str = str(fitted_spec.get("equation") or "")
            resp_label = str(fitted_spec.get("response_name") or response_name)
        except (KeyError, TypeError, ValueError) as exc:
            raise ValidationError(f"Invalid fitted_spec payload for regression prediction: {exc}") from exc
        if df_err < 1 or not math.isfinite(s) or s < 0.0:
            raise ValidationError("Invalid fitted_spec error degrees of freedom or residual stdev.")
        expected_p = (1 if fit_int_eff else 0) + len(active_specs)
        if beta.shape != (expected_p,) or xtx_inv.shape != (expected_p, expected_p):
            raise ValidationError("Incompatible fitted_spec parameter vector or covariance matrix dimensions.")
        if reference_levels:
            meta_by_name = {str(m["name"]): m for m in cat_meta}
            for fname, r_lvl in reference_levels.items():
                if fname not in meta_by_name:
                    raise ValidationError(f"Reference factor '{fname}' is not present in fitted categorical predictors.")
                meta_f = meta_by_name[fname]
                if r_lvl not in meta_f["levels"]:
                    raise ValidationError(
                        f"Reference level '{r_lvl}' not found in fitted levels for '{fname}' ({meta_f['levels']})."
                    )
                if r_lvl != meta_f.get("reference"):
                    raise ValidationError(
                        f"Requested reference level '{r_lvl}' for '{fname}' differs from fitted model reference '{meta_f.get('reference')}'; re-fit model to change coding."
                    )
        t_crit = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, df_err))
        ctx = {
            "active_specs": active_specs,
            "beta": beta,
            "xtx_inv": xtx_inv,
            "s": s,
            "t_crit": t_crit,
            "fit_intercept": fit_int_eff,
            "predictor_names": pred_names_eff,
            "categorical_meta": cat_meta,
            "boxcox_info": bc_info,
        }
        k_cont = len(pred_names_eff)
        k_cat = len(cat_meta)
    else:
        if response is None:
            raise ValidationError("Provide either fitted_spec or raw response/predictor columns for prediction.")
        fit_res = fit_linear_regression(
            response=response,
            predictors=predictors,
            response_name=response_name,
            predictor_names=predictor_names,
            include_interactions=include_interactions,
            include_squares=include_squares,
            enforce_hierarchy=enforce_hierarchy,
            stepwise_method=stepwise_method,
            alpha_enter=alpha_enter,
            alpha_remove=alpha_remove,
            stepwise_criterion=stepwise_criterion,
            weights=weights,
            confidence=confidence,
            fit_intercept=fit_intercept,
            boxcox_mode=boxcox_mode,
            boxcox_lambda=boxcox_lambda,
            categorical_predictors=categorical_predictors,
            categorical_names=categorical_names,
            reference_levels=reference_levels,
            _return_internal=True,
        )
        ctx = fit_res.pop("_internal")
        eq_str = fit_res["equation"]
        resp_label = response_name
        k_cont = len(predictors)
        k_cat = len(categorical_predictors or [])

    new_cat_cols = list(new_categorical or [])
    if len(new_continuous) != k_cont:
        raise ValidationError(f"Expected {k_cont} continuous prediction columns; got {len(new_continuous)}.")
    if len(new_cat_cols) != k_cat:
        raise ValidationError(f"Expected {k_cat} categorical prediction columns; got {len(new_cat_cols)}.")

    lengths = [len(c) for c in new_continuous] + [len(c) for c in new_cat_cols]
    if not lengths or lengths[0] == 0:
        raise ValidationError("Provide at least 1 prediction observation row.")
    n_pred = lengths[0]
    if any(ln != n_pred for ln in lengths):
        raise ValidationError("All prediction columns must have the same number of rows.")

    rows_out: list[dict[str, Any]] = []
    beta = ctx["beta"]
    xtx_inv = ctx["xtx_inv"]
    s = ctx["s"]
    t_crit = ctx["t_crit"]
    active_specs = ctx["active_specs"]
    cat_meta = ctx["categorical_meta"]
    bc_info = ctx["boxcox_info"]

    def _inv_bc(val: float) -> float | None:
        if not bc_info:
            return None
        lam = float(bc_info["lambda"])
        if abs(lam) < 1e-9:
            return math.exp(val) if val < 700.0 else None
        inner = lam * val + 1.0
        if inner <= 0.0:
            return None
        try:
            out_v = inner ** (1.0 / lam)
        except OverflowError:
            return None
        return out_v if math.isfinite(out_v) else None

    for r in range(n_pred):
        cont_vals: list[float] = []
        for ci, pname in enumerate(ctx["predictor_names"]):
            rv = new_continuous[ci][r]
            if is_missing(rv):
                raise ValidationError(f"Prediction row {r + 1} predictor '{pname}' is missing.")
            try:
                fv = float(rv)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Prediction row {r + 1} predictor '{pname}' is non-numeric ('{rv}').") from exc
            if not math.isfinite(fv):
                raise ValidationError(f"Prediction row {r + 1} predictor '{pname}' is not finite.")
            cont_vals.append(fv)

        cat_vals: list[str] = []
        for ci, meta in enumerate(cat_meta):
            rv = new_cat_cols[ci][r]
            if is_missing(rv):
                raise ValidationError(f"Prediction row {r + 1} factor '{meta['name']}' is missing.")
            sv = str(rv).strip()
            if sv not in meta["levels"]:
                raise ValidationError(
                    f"Prediction row {r + 1} factor level '{sv}' not in fitted levels {meta['levels']}."
                )
            cat_vals.append(sv)

        vec: list[float] = [1.0] if ctx["fit_intercept"] else []
        for sp in active_specs:
            kind = sp["kind"]
            if kind == "cont":
                vec.append(cont_vals[sp["col_idx"]])
            elif kind == "sq":
                v = cont_vals[sp["col_idx"]]
                vec.append(v * v)
            elif kind == "cc":
                vec.append(cont_vals[sp["i"]] * cont_vals[sp["j"]])
            elif kind == "cat":
                vec.append(1.0 if cat_vals[sp["cat_idx"]] == sp["level"] else 0.0)
            elif kind == "xc":
                d = 1.0 if cat_vals[sp["cat_idx"]] == sp["level"] else 0.0
                vec.append(d * cont_vals[sp["cont_idx"]])
            elif kind == "catcat":
                da = 1.0 if cat_vals[sp["ca"]] == sp["la"] else 0.0
                db = 1.0 if cat_vals[sp["cb"]] == sp["lb"] else 0.0
                vec.append(da * db)

        x0 = np.asarray(vec, dtype=np.float64)
        y_pred = float(x0 @ beta)
        lev0 = max(0.0, float(x0 @ xtx_inv @ x0))
        se_fit = s * math.sqrt(lev0)
        ci_lo = y_pred - t_crit * se_fit
        ci_hi = y_pred + t_crit * se_fit
        pi_lo = y_pred - t_crit * s * math.sqrt(1.0 + lev0)
        pi_hi = y_pred + t_crit * s * math.sqrt(1.0 + lev0)

        orig_fit = _inv_bc(y_pred)
        orig_ci_lo = _inv_bc(ci_lo)
        orig_ci_hi = _inv_bc(ci_hi)
        orig_pi_lo = _inv_bc(pi_lo)
        orig_pi_hi = _inv_bc(pi_hi)

        if bc_info:
            if orig_ci_lo is not None and orig_ci_hi is not None and orig_ci_lo > orig_ci_hi:
                orig_ci_lo, orig_ci_hi = None, None
            if orig_pi_lo is not None and orig_pi_hi is not None and orig_pi_lo > orig_pi_hi:
                orig_pi_lo, orig_pi_hi = None, None

        row_dict: dict[str, Any] = {
            "row": r + 1,
            "fit": y_pred,
            "se_fit": se_fit,
            "ci_low": ci_lo,
            "ci_high": ci_hi,
            "pi_low": pi_lo,
            "pi_high": pi_hi,
            "original_scale_fit": orig_fit,
        }
        if bc_info:
            row_dict["original_scale_median_ci_low"] = (
                orig_ci_lo if (orig_ci_lo is not None and orig_ci_hi is not None) else None
            )
            row_dict["original_scale_median_ci_high"] = (
                orig_ci_hi if (orig_ci_lo is not None and orig_ci_hi is not None) else None
            )
            row_dict["original_scale_pi_low"] = (
                orig_pi_lo if (orig_pi_lo is not None and orig_pi_hi is not None) else None
            )
            row_dict["original_scale_pi_high"] = (
                orig_pi_hi if (orig_pi_lo is not None and orig_pi_hi is not None) else None
            )
            row_dict["original_scale_valid_intervals"] = (
                row_dict["original_scale_pi_low"] is not None
                and row_dict["original_scale_median_ci_low"] is not None
            )
        rows_out.append(row_dict)

    out_pred: dict[str, Any] = {
        "response": resp_label,
        "equation": eq_str,
        "confidence": confidence,
        "boxcox_info": bc_info,
        "predictions": rows_out,
    }
    if bc_info:
        out_pred["original_scale_note"] = (
            "Box-Cox original-scale Fit and CI represent the monotonic inverse of the transformed "
            "conditional median (g^-1), not the arithmetic mean (Jensen's inequality). Original-scale PI "
            "uses exact monotone quantile inversion and is omitted (*) if a bound exits the valid domain (lambda*y + 1 > 0)."
        )
    return out_pred
