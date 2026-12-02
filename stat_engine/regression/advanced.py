"""Fitted Line Plot, Binary Logistic & Poisson Regression, Two-Way ANOVA, Equal Variances."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import (
    ValidationError,
    is_missing,
    parse_grouped_series,
    parse_paired_series,
)


def _align_to_raw(values: Sequence[float] | np.ndarray, valid_indices: list[int], n_raw: int) -> list[float | None]:
    if len(valid_indices) == n_raw:
        return [float(v) for v in values]
    out: list[float | None] = [None] * n_raw
    for pos, r_i in enumerate(valid_indices):
        out[r_i] = float(values[pos])
    return out


def fitted_line_plot(
    x_vals: Sequence[Any],
    y_vals: Sequence[Any],
    x_name: str = "X",
    y_name: str = "Y",
    degree: Literal[1, 2, 3] = 1,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Fitted Line Plot (Linear, Quadratic, Cubic) with CI, PI bands, and Residual Diagnostics."""
    if degree not in (1, 2, 3):
        raise ValidationError("Polynomial degree must be 1, 2, or 3.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    x, y, n_missing = parse_paired_series(x_vals, y_vals, x_name, y_name, min_valid=degree + 2)
    valid_indices = [idx for idx, (rx, ry) in enumerate(zip(x_vals, y_vals)) if not (is_missing(rx) or is_missing(ry))]
    n = int(x.size)
    design = np.column_stack([x**d for d in range(degree + 1)])
    if np.linalg.matrix_rank(design) < degree + 1:
        raise ValidationError("X values do not have enough distinct points for chosen polynomial degree.")

    col_norms = np.linalg.norm(design, axis=0)
    col_norms = np.where(col_norms > 0.0, col_norms, 1.0)
    q_mat, r_mat = np.linalg.qr(design / col_norms[None, :], mode="reduced")
    if float(np.min(np.abs(np.diag(r_mat)))) < 1e-12:
        raise ValidationError("Polynomial design matrix is numerically singular for the chosen degree.")
    beta = np.linalg.solve(r_mat, q_mat.T @ y) / col_norms
    r_inv = np.linalg.solve(r_mat, np.eye(degree + 1, dtype=np.float64))
    xtx_inv = ((r_inv @ r_inv.T) / col_norms[:, None]) / col_norms[None, :]
    y_hat = design @ beta
    res = y - y_hat
    df_err = n - (degree + 1)
    ss_tot = float(np.sum((y - np.mean(y)) ** 2))
    ss_err = float(np.sum(res**2))
    ss_reg = ss_tot - ss_err
    ms_err = ss_err / df_err
    s = math.sqrt(ms_err)
    r_sq = (ss_reg / ss_tot) * 100.0 if ss_tot > 0 else 0.0
    r_sq_adj = (1.0 - (ms_err / (ss_tot / (n - 1)))) * 100.0 if ss_tot > 0 else 0.0

    lev_obs = np.einsum("ij,jk,ik->i", design, xtx_inv, design)
    std_res = res / (s * np.sqrt(np.maximum(1.0 - lev_obs, 1e-12))) if s > 0 else np.zeros_like(res)

    x_grid = np.linspace(float(np.min(x)), float(np.max(x)), 80)
    g_design = np.column_stack([x_grid**d for d in range(degree + 1)])
    g_fit = g_design @ beta
    t_crit = float(stats.t.ppf(1.0 - (1.0 - confidence) / 2.0, df_err))
    lev_grid = np.einsum("ij,jk,ik->i", g_design, xtx_inv, g_design)
    ci_half = t_crit * s * np.sqrt(np.maximum(lev_grid, 0.0))
    pi_half = t_crit * s * np.sqrt(1.0 + np.maximum(lev_grid, 0.0))

    terms = ["Constant", x_name]
    if degree >= 2:
        terms.append(f"{x_name}^2")
    if degree == 3:
        terms.append(f"{x_name}^3")

    return {
        "x_name": x_name,
        "y_name": y_name,
        "degree": degree,
        "confidence": confidence,
        "n": n,
        "n_missing": n_missing,
        "s": s,
        "r_sq": r_sq,
        "r_sq_adj": r_sq_adj,
        "coefficients": [{"term": t, "coef": float(b)} for t, b in zip(terms, beta)],
        "points": {"x": x.tolist(), "y": y.tolist()},
        "curve": {
            "x": x_grid.tolist(),
            "fit": g_fit.tolist(),
            "ci_low": (g_fit - ci_half).tolist(),
            "ci_high": (g_fit + ci_half).tolist(),
            "pi_low": (g_fit - pi_half).tolist(),
            "pi_high": (g_fit + pi_half).tolist(),
        },
        "diagnostics": {
            "fitted": y_hat.tolist(),
            "residuals": res.tolist(),
            "std_residuals": std_res.tolist(),
            "raw_fitted": _align_to_raw(y_hat, valid_indices, len(x_vals)),
            "raw_residuals": _align_to_raw(res, valid_indices, len(x_vals)),
            "raw_std_residuals": _align_to_raw(std_res, valid_indices, len(x_vals)),
        },
    }


def _safe_exp_val(x: float) -> float | None:
    if not math.isfinite(x) or abs(x) > 700.0:
        return None
    return math.exp(x)


def _extract_complete_matrix(
    response: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
) -> tuple[list[Any], np.ndarray, int, list[int]]:
    k = len(predictors)
    n_raw = len(response)
    if k == 0 or any(len(c) != n_raw for c in predictors):
        raise ValidationError("Select at least 1 predictor matching response length.")
    y_out: list[Any] = []
    x_rows: list[list[float]] = []
    valid_indices: list[int] = []
    n_missing = 0
    for r in range(n_raw):
        ry = response[r]
        rxs = [c[r] for c in predictors]
        if is_missing(ry) or any(is_missing(v) for v in rxs):
            n_missing += 1
            continue
        try:
            row_f = [float(v) for v in rxs]
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Predictor row {r+1} is non-numeric.") from exc
        if not all(math.isfinite(v) for v in row_f):
            raise ValidationError(f"Predictor row {r+1} contains non-finite value.")
        y_out.append(ry)
        x_rows.append(row_f)
        valid_indices.append(r)
    return y_out, np.asarray(x_rows, dtype=np.float64), n_missing, valid_indices


def binary_logistic_regression(
    response: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
    response_name: str = "Response",
    predictor_names: Sequence[str] | None = None,
    link: Literal["logit", "probit", "cloglog"] = "logit",
    event_level: str | None = None,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Binary Logistic Regression with Link Function, Event Level, Odds Ratios, Deviance R-sq, Goodness-of-Fit, and AUC."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    k = len(predictors)
    if predictor_names is None:
        predictor_names = [f"X{i+1}" for i in range(k)]
    n_raw = len(response)
    y_raw, x_mat, n_missing, valid_indices = _extract_complete_matrix(response, predictors)
    if len(y_raw) < k + 5:
        raise ValidationError("Insufficient complete observations for Binary Logistic Regression.")

    for j, pname in enumerate(predictor_names):
        if float(np.ptp(x_mat[:, j])) == 0.0:
            raise ValidationError(f"Predictor '{pname}' has zero variance.")

    distinct = sorted({str(v).strip() for v in y_raw})
    if len(distinct) != 2:
        raise ValidationError(f"Binary Logistic Regression requires exactly 2 distinct response levels; found {len(distinct)}.")
    if event_level and event_level.strip():
        ev_req = event_level.strip()
        if ev_req not in distinct:
            raise ValidationError(f"Requested event level '{ev_req}' not found in response levels {distinct}.")
        event_label = ev_req
        y = np.array([1.0 if str(v).strip() == event_label else 0.0 for v in y_raw], dtype=np.float64)
    elif set(distinct) == {"0", "1"} or set(distinct) == {"0.0", "1.0"}:
        y = np.array([1.0 if float(v) == 1.0 else 0.0 for v in y_raw], dtype=np.float64)
        event_label = "1"
    else:
        event_label = distinct[1]
        y = np.array([1.0 if str(v).strip() == event_label else 0.0 for v in y_raw], dtype=np.float64)

    import statsmodels.api as sm

    design = sm.add_constant(x_mat, has_constant="add")
    if np.linalg.matrix_rank(design) < design.shape[1]:
        raise ValidationError("Predictor matrix is rank-deficient (exact collinearity).")

    try:
        if link == "logit":
            model = sm.Logit(y, design).fit(disp=False, maxiter=200)
            llf = float(model.llf)
            prsquared = float(model.prsquared)
            aic = float(model.aic)
            probs = np.asarray(model.predict(design), dtype=np.float64)
            mle_ret = getattr(model, "mle_retvals", {}) or {}
            converged = bool(mle_ret.get("converged", True))
            # Deviance residuals & Pearson chi-square for logit
            p_clip = np.clip(probs, 1e-12, 1.0 - 1e-12)
            dev_res = np.where(y == 1.0, np.sqrt(-2.0 * np.log(p_clip)), -np.sqrt(-2.0 * np.log(1.0 - p_clip)))
            deviance_val = float(-2.0 * np.sum(y * np.log(p_clip) + (1.0 - y) * np.log(1.0 - p_clip)))
            pearson_chi2 = float(np.sum(((y - p_clip) ** 2) / (p_clip * (1.0 - p_clip))))
        else:
            link_obj = sm.families.links.Probit() if link == "probit" else sm.families.links.CLogLog()
            model = sm.GLM(y, design, family=sm.families.Binomial(link=link_obj)).fit(maxiter=200)
            llf = float(model.llf)
            prsquared = float(1.0 - (model.deviance / model.null_deviance)) if model.null_deviance > 0 else 0.0
            aic = float(model.aic)
            probs = np.asarray(model.predict(design), dtype=np.float64)
            converged = bool(getattr(model, "converged", True))
            dev_res = np.asarray(model.resid_deviance, dtype=np.float64)
            deviance_val = float(model.deviance)
            pearson_chi2 = float(model.pearson_chi2)
    except Exception as exc:
        raise ValidationError(f"Logistic model failed to converge (check separation/collinearity): {exc}") from exc

    params = np.asarray(model.params, dtype=np.float64)
    bse = np.asarray(model.bse, dtype=np.float64)
    zvals = np.asarray(model.tvalues, dtype=np.float64)
    pvals = np.asarray(model.pvalues, dtype=np.float64)
    x_sds = np.std(x_mat, axis=0, ddof=1)
    max_std_slope = float(np.max(np.abs(params[1:]) * x_sds)) if k > 0 else 0.0
    max_std_bse = float(np.max(bse[1:] * x_sds)) if k > 0 else 0.0

    if (
        not converged
        or not (np.all(np.isfinite(params)) and np.all(np.isfinite(bse)) and np.all(np.isfinite(zvals)) and np.all(np.isfinite(pvals)))
        or max_std_bse > 500.0
        or max_std_slope > 15.0
        or llf > -1e-4
    ):
        raise ValidationError(
            "Binary Logistic model encountered complete or quasi-complete separation (estimates diverge to infinity)."
        )

    z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
    terms = ["Constant", *predictor_names]
    coefs = []
    for idx, term in enumerate(terms):
        b = float(params[idx])
        se = float(bse[idx])
        z = float(zvals[idx])
        p = float(pvals[idx])
        odds = _safe_exp_val(b) if (idx > 0 and link == "logit") else None
        ci_low = _safe_exp_val(b - z_crit * se) if (idx > 0 and link == "logit") else None
        ci_high = _safe_exp_val(b + z_crit * se) if (idx > 0 and link == "logit") else None
        coefs.append(
            {
                "term": term,
                "coef": b,
                "se_coef": se,
                "z_value": z,
                "p_value": p,
                "odds_ratio": odds,
                "or_ci_low": ci_low,
                "or_ci_high": ci_high,
            }
        )

    pos = probs[y == 1.0]
    neg = probs[y == 0.0]
    if pos.size > 0 and neg.size > 0 and float(np.ptp(probs)) > 0.0:
        u_stat, _ = stats.mannwhitneyu(pos, neg, alternative="greater")
        auc = float(u_stat / (len(pos) * len(neg)))
    else:
        auc = 0.5

    pred_y = np.where(probs >= 0.5, 1.0, 0.0)
    accuracy_pct = float(np.mean(pred_y == y) * 100.0)
    df_gof = max(1, int(y.size) - int(design.shape[1]))

    return {
        "model": f"Binary Logistic Regression ({link})",
        "link": link,
        "response": response_name,
        "event_level": event_label,
        "confidence": confidence,
        "n": int(y.size),
        "n_events": int(np.sum(y)),
        "n_missing": n_missing,
        "deviance": deviance_val,
        "deviance_p": float(stats.chi2.sf(deviance_val, df_gof)),
        "pearson_chi2": pearson_chi2,
        "pearson_p": float(stats.chi2.sf(pearson_chi2, df_gof)),
        "df_gof": df_gof,
        "deviance_r_sq": prsquared * 100.0,
        "aic": aic,
        "log_likelihood": llf,
        "roc_auc": auc,
        "accuracy_pct": accuracy_pct,
        "coefficients": coefs,
        "event_prob": probs.tolist(),
        "deviance_res": dev_res.tolist(),
        "raw_event_prob": _align_to_raw(probs, valid_indices, n_raw),
        "raw_deviance_res": _align_to_raw(dev_res, valid_indices, n_raw),
    }


def poisson_regression(
    response: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
    response_name: str = "Count",
    predictor_names: Sequence[str] | None = None,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Poisson GLM regression for count outcomes with goodness-of-fit & residual storage."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    k = len(predictors)
    if predictor_names is None:
        predictor_names = [f"X{i+1}" for i in range(k)]
    n_raw = len(response)
    y_raw, x_mat, n_missing, valid_indices = _extract_complete_matrix(response, predictors)
    try:
        y = np.array([float(v) for v in y_raw], dtype=np.float64)
    except (TypeError, ValueError) as exc:
        raise ValidationError("Poisson response must be numeric.") from exc
    if not np.all(np.isfinite(y)):
        raise ValidationError("Poisson response contains non-finite value.")
    if np.any(y < 0):
        raise ValidationError("Poisson response counts cannot be negative.")
    if y.size < k + 3:
        raise ValidationError("Insufficient observations for Poisson Regression.")
    for j, pname in enumerate(predictor_names):
        if float(np.ptp(x_mat[:, j])) == 0.0:
            raise ValidationError(f"Predictor '{pname}' has zero variance.")

    import statsmodels.api as sm

    design = sm.add_constant(x_mat, has_constant="add")
    if np.linalg.matrix_rank(design) < design.shape[1]:
        raise ValidationError("Predictor matrix is rank-deficient (exact collinearity).")
    try:
        res = sm.GLM(y, design, family=sm.families.Poisson()).fit()
    except Exception as exc:
        raise ValidationError(f"Poisson GLM failed to fit: {exc}") from exc

    params = np.asarray(res.params, dtype=np.float64)
    bse = np.asarray(res.bse, dtype=np.float64)
    zvals = np.asarray(res.tvalues, dtype=np.float64)
    pvals = np.asarray(res.pvalues, dtype=np.float64)
    if (
        not bool(getattr(res, "converged", True))
        or not (np.all(np.isfinite(params)) and np.all(np.isfinite(bse)) and np.all(np.isfinite(zvals)) and np.all(np.isfinite(pvals)))
        or not (math.isfinite(float(res.deviance)) and math.isfinite(float(res.aic)))
    ):
        raise ValidationError("Poisson GLM failed to converge cleanly or produced non-finite estimates.")

    z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
    terms = ["Constant", *predictor_names]
    coefs = [
        {
            "term": term,
            "coef": float(params[i]),
            "se_coef": float(bse[i]),
            "ci_low": float(params[i] - z_crit * bse[i]),
            "ci_high": float(params[i] + z_crit * bse[i]),
            "z_value": float(zvals[i]),
            "p_value": float(pvals[i]),
        }
        for i, term in enumerate(terms)
    ]
    r2_dev = (1.0 - float(res.deviance / res.null_deviance)) * 100.0 if res.null_deviance > 0 else 0.0
    fitted = np.asarray(res.predict(design), dtype=np.float64)
    dev_res = np.asarray(res.resid_deviance, dtype=np.float64)
    df_gof = max(1, int(y.size) - int(design.shape[1]))
    pearson_chi2 = float(res.pearson_chi2)
    return {
        "model": "Poisson Regression",
        "response": response_name,
        "confidence": confidence,
        "n": int(y.size),
        "n_missing": n_missing,
        "deviance": float(res.deviance),
        "deviance_p": float(stats.chi2.sf(float(res.deviance), df_gof)),
        "pearson_chi2": pearson_chi2,
        "pearson_p": float(stats.chi2.sf(pearson_chi2, df_gof)),
        "df_gof": df_gof,
        "deviance_r_sq": r2_dev,
        "aic": float(res.aic),
        "coefficients": coefs,
        "diagnostics": {
            "fitted": fitted.tolist(),
            "residuals": dev_res.tolist(),
            "std_residuals": np.asarray(res.resid_pearson, dtype=np.float64).tolist(),
            "raw_fitted": _align_to_raw(fitted, valid_indices, n_raw),
            "raw_residuals": _align_to_raw(dev_res, valid_indices, n_raw),
        },
    }


def two_way_anova(
    response: Sequence[Any],
    factor_a: Sequence[Any],
    factor_b: Sequence[Any],
    response_name: str = "Response",
    a_name: str = "Factor A",
    b_name: str = "Factor B",
    include_interaction: bool = True,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Balanced Two-Way ANOVA (A, B, optional A*B, Error, Total) with Diagnostics."""
    if not (len(response) == len(factor_a) == len(factor_b)):
        raise ValidationError("Response, Factor A, and Factor B must have equal length.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    n_raw = len(response)
    a_levels: list[str] = []
    b_levels: list[str] = []
    cells: dict[tuple[str, str], list[float]] = {}
    valid_rows: list[tuple[int, float, str, str]] = []
    n_missing = 0

    for idx, (ry, ra, rb) in enumerate(zip(response, factor_a, factor_b)):
        if is_missing(ry) or is_missing(ra) or is_missing(rb):
            n_missing += 1
            continue
        try:
            yf = float(ry)
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Response row {idx + 1} is non-numeric.") from exc
        if not math.isfinite(yf):
            raise ValidationError(f"Response row {idx + 1} is not finite.")
        ak, bk = str(ra).strip(), str(rb).strip()
        if ak not in a_levels:
            a_levels.append(ak)
        if bk not in b_levels:
            b_levels.append(bk)
        cells.setdefault((ak, bk), []).append(yf)
        valid_rows.append((idx, yf, ak, bk))

    a_cnt, b_cnt = len(a_levels), len(b_levels)
    if a_cnt < 2 or b_cnt < 2:
        raise ValidationError("Two-Way ANOVA requires at least 2 levels for both Factor A and Factor B.")
    cell_sizes = {len(cells.get((ak, bk), [])) for ak in a_levels for bk in b_levels}
    if 0 in cell_sizes or len(cell_sizes) != 1:
        raise ValidationError(f"Balanced Two-Way ANOVA requires equal replicates in every cell; got cell sizes {sorted(cell_sizes)}.")
    r = next(iter(cell_sizes))

    arr = np.array([[cells[(ak, bk)] for bk in b_levels] for ak in a_levels], dtype=np.float64)
    n_tot = a_cnt * b_cnt * r
    grand = float(np.mean(arr))
    a_means = np.mean(arr, axis=(1, 2))
    b_means = np.mean(arr, axis=(0, 2))
    ab_means = np.mean(arr, axis=2)

    ss_a = float(b_cnt * r * np.sum((a_means - grand) ** 2))
    ss_b = float(a_cnt * r * np.sum((b_means - grand) ** 2))
    ss_cells = float(r * np.sum((ab_means - grand) ** 2))
    ss_ab = ss_cells - ss_a - ss_b
    ss_pure_err = float(np.sum((arr - ab_means[:, :, None]) ** 2))
    ss_tot = ss_a + ss_b + ss_ab + ss_pure_err

    df_a, df_b = a_cnt - 1, b_cnt - 1
    df_ab = df_a * df_b
    df_tot = n_tot - 1
    if include_interaction:
        df_err = a_cnt * b_cnt * (r - 1)
        ss_err = ss_pure_err
        if df_err <= 0:
            raise ValidationError("Need >= 2 replicates per cell to test interaction with Error term (or disable interaction).")
    else:
        df_err = df_tot - df_a - df_b
        ss_err = ss_tot - ss_a - ss_b
        if df_err <= 0:
            raise ValidationError("Insufficient error degrees of freedom for Additive Two-Way ANOVA.")

    ms_a, ms_b, ms_err = ss_a / df_a, ss_b / df_b, ss_err / df_err
    if ms_err <= 0:
        raise ValidationError("Error variance is 0.")
    s = math.sqrt(ms_err)

    a_map = {ak: i for i, ak in enumerate(a_levels)}
    b_map = {bk: j for j, bk in enumerate(b_levels)}
    fitted_list: list[float] = []
    res_list: list[float] = []
    sres_list: list[float] = []
    valid_indices: list[int] = []
    p_terms = 1 + df_a + df_b + (df_ab if include_interaction else 0)
    h_const = p_terms / n_tot
    for orig_idx, yf, ak, bk in valid_rows:
        ia, ib = a_map[ak], b_map[bk]
        fit_v = float(ab_means[ia, ib]) if include_interaction else float(a_means[ia] + b_means[ib] - grand)
        res_v = yf - fit_v
        sres_v = res_v / (s * math.sqrt(max(1e-12, 1.0 - h_const)))
        valid_indices.append(orig_idx)
        fitted_list.append(fit_v)
        res_list.append(res_v)
        sres_list.append(sres_v)

    anova_rows = [
        {"source": a_name, "df": df_a, "ss": ss_a, "ms": ms_a, "f_value": ms_a / ms_err, "p_value": float(stats.f.sf(ms_a / ms_err, df_a, df_err))},
        {"source": b_name, "df": df_b, "ss": ss_b, "ms": ms_b, "f_value": ms_b / ms_err, "p_value": float(stats.f.sf(ms_b / ms_err, df_b, df_err))},
    ]
    if include_interaction:
        ms_ab = ss_ab / df_ab
        anova_rows.append(
            {"source": f"{a_name} * {b_name}", "df": df_ab, "ss": ss_ab, "ms": ms_ab, "f_value": ms_ab / ms_err, "p_value": float(stats.f.sf(ms_ab / ms_err, df_ab, df_err))}
        )
    anova_rows.extend([
        {"source": "Error", "df": df_err, "ss": ss_err, "ms": ms_err, "f_value": None, "p_value": None},
        {"source": "Total", "df": df_tot, "ss": ss_tot, "ms": None, "f_value": None, "p_value": None},
    ])

    return {
        "test": "Two-Way ANOVA (Balanced)" if include_interaction else "Two-Way ANOVA (Additive)",
        "response": response_name,
        "factor_a": a_name,
        "factor_b": b_name,
        "include_interaction": include_interaction,
        "confidence": confidence,
        "n": n_tot,
        "n_missing": n_missing,
        "model_summary": {
            "s": s,
            "r_sq": ((ss_tot - ss_err) / ss_tot) * 100.0 if ss_tot > 0 else 0.0,
            "r_sq_adj": (1.0 - (ms_err / (ss_tot / df_tot))) * 100.0 if ss_tot > 0 else 0.0,
        },
        "anova_table": anova_rows,
        "diagnostics": {
            "fitted": fitted_list,
            "residuals": res_list,
            "std_residuals": sres_list,
            "raw_fitted": _align_to_raw(fitted_list, valid_indices, n_raw),
            "raw_residuals": _align_to_raw(res_list, valid_indices, n_raw),
            "raw_std_residuals": _align_to_raw(sres_list, valid_indices, n_raw),
        },
    }


def equal_variances_test(
    response: Sequence[Any],
    factor: Sequence[Any],
    response_name: str = "Response",
    factor_name: str = "Factor",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Test for Equal Variances (Bartlett + Levene/Brown-Forsythe + Bonferroni CIs)."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    grouped, n_missing = parse_grouped_series(response, factor, response_name, factor_name, min_per_group=2)
    k = len(grouped)
    if k < 2:
        raise ValidationError("Need at least 2 factor levels.")
    arrays = list(grouped.values())
    if any(float(np.std(a, ddof=1)) == 0.0 for a in arrays):
        raise ValidationError("At least one factor level has zero variance.")

    b_stat, b_p = stats.bartlett(*arrays)
    l_stat, l_p = stats.levene(*arrays, center="median")
    alpha_ind = (1.0 - confidence) / k
    groups_rows = []
    for lvl, v in grouped.items():
        n_g = int(v.size)
        sd_g = float(np.std(v, ddof=1))
        var_g = float(np.var(v, ddof=1))
        df_g = n_g - 1
        chi_lo = float(stats.chi2.ppf(1.0 - alpha_ind / 2.0, df_g))
        chi_hi = float(stats.chi2.ppf(alpha_ind / 2.0, df_g))
        groups_rows.append({
            "level": lvl,
            "n": n_g,
            "stdev": sd_g,
            "variance": var_g,
            "ci_low": sd_g * math.sqrt(df_g / chi_lo),
            "ci_high": sd_g * math.sqrt(df_g / chi_hi),
        })

    return {
        "test": "Test for Equal Variances",
        "response": response_name,
        "factor": factor_name,
        "confidence": confidence,
        "individual_confidence": 1.0 - alpha_ind,
        "n_missing": n_missing,
        "groups": groups_rows,
        "bartlett_stat": float(b_stat),
        "bartlett_p": float(b_p),
        "levene_stat": float(l_stat),
        "levene_p": float(l_p),
    }
