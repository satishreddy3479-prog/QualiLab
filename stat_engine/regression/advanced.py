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


def fitted_line_plot(
    x_vals: Sequence[Any],
    y_vals: Sequence[Any],
    x_name: str = "X",
    y_name: str = "Y",
    degree: Literal[1, 2, 3] = 1,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Fitted Line Plot (Linear, Quadratic, Cubic) with 95% CI & PI bands."""
    if degree not in (1, 2, 3):
        raise ValidationError("Polynomial degree must be 1, 2, or 3.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    x, y, n_missing = parse_paired_series(x_vals, y_vals, x_name, y_name, min_valid=degree + 2)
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
    }


def _safe_exp_val(x: float) -> float | None:
    if not math.isfinite(x) or abs(x) > 700.0:
        return None
    return math.exp(x)


def _extract_complete_matrix(
    response: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
) -> tuple[list[Any], np.ndarray, int]:
    k = len(predictors)
    n_raw = len(response)
    if k == 0 or any(len(c) != n_raw for c in predictors):
        raise ValidationError("Select at least 1 predictor matching response length.")
    y_out: list[Any] = []
    x_rows: list[list[float]] = []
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
    return y_out, np.asarray(x_rows, dtype=np.float64), n_missing


def binary_logistic_regression(
    response: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
    response_name: str = "Response",
    predictor_names: Sequence[str] | None = None,
) -> dict[str, Any]:
    """Binary Logistic Regression with Odds Ratios, Deviance R-sq, and AUC."""
    k = len(predictors)
    if predictor_names is None:
        predictor_names = [f"X{i+1}" for i in range(k)]
    y_raw, x_mat, n_missing = _extract_complete_matrix(response, predictors)
    if len(y_raw) < k + 5:
        raise ValidationError("Insufficient complete observations for Binary Logistic Regression.")

    for j, pname in enumerate(predictor_names):
        if float(np.ptp(x_mat[:, j])) == 0.0:
            raise ValidationError(f"Predictor '{pname}' has zero variance.")

    # Convert binary response (0/1 or 2 distinct categories sorted alphabetically -> event is 2nd/1)
    distinct = sorted({str(v).strip() for v in y_raw})
    if len(distinct) != 2:
        raise ValidationError(f"Binary Logistic Regression requires exactly 2 distinct response levels; found {len(distinct)}.")
    if set(distinct) == {"0", "1"} or set(distinct) == {"0.0", "1.0"}:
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
        model = sm.Logit(y, design).fit(disp=False, maxiter=200)
    except Exception as exc:
        raise ValidationError(f"Logistic model failed to converge (check separation/collinearity): {exc}") from exc

    params = np.asarray(model.params, dtype=np.float64)
    bse = np.asarray(model.bse, dtype=np.float64)
    zvals = np.asarray(model.tvalues, dtype=np.float64)
    pvals = np.asarray(model.pvalues, dtype=np.float64)
    x_sds = np.std(x_mat, axis=0, ddof=1)
    max_std_slope = float(np.max(np.abs(params[1:]) * x_sds)) if k > 0 else 0.0
    max_std_bse = float(np.max(bse[1:] * x_sds)) if k > 0 else 0.0
    mle_ret = getattr(model, "mle_retvals", {}) or {}

    if (
        not bool(mle_ret.get("converged", True))
        or not (np.all(np.isfinite(params)) and np.all(np.isfinite(bse)) and np.all(np.isfinite(zvals)) and np.all(np.isfinite(pvals)))
        or max_std_bse > 500.0
        or max_std_slope > 15.0
        or float(model.llf) > -1e-4
    ):
        raise ValidationError(
            "Binary Logistic model encountered complete or quasi-complete separation (estimates diverge to infinity)."
        )

    terms = ["Constant", *predictor_names]
    coefs = []
    for idx, term in enumerate(terms):
        b = float(params[idx])
        se = float(bse[idx])
        z = float(zvals[idx])
        p = float(pvals[idx])
        odds = _safe_exp_val(b) if idx > 0 else None
        ci_low = _safe_exp_val(b - 1.96 * se) if idx > 0 else None
        ci_high = _safe_exp_val(b + 1.96 * se) if idx > 0 else None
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

    # Exact ROC AUC via Mann-Whitney rank statistic
    probs = np.asarray(model.predict(design), dtype=np.float64)
    pos = probs[y == 1.0]
    neg = probs[y == 0.0]
    if pos.size > 0 and neg.size > 0 and float(np.ptp(probs)) > 0.0:
        u_stat, _ = stats.mannwhitneyu(pos, neg, alternative="greater")
        auc = float(u_stat / (len(pos) * len(neg)))
    else:
        auc = 0.5

    return {
        "model": "Binary Logistic Regression",
        "response": response_name,
        "event_level": event_label,
        "n": int(y.size),
        "n_events": int(np.sum(y)),
        "n_missing": n_missing,
        "deviance_r_sq": float(model.prsquared) * 100.0,
        "aic": float(model.aic),
        "log_likelihood": float(model.llf),
        "roc_auc": auc,
        "coefficients": coefs,
    }


def poisson_regression(
    response: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
    response_name: str = "Count",
    predictor_names: Sequence[str] | None = None,
) -> dict[str, Any]:
    """Poisson GLM regression for count outcomes."""
    k = len(predictors)
    if predictor_names is None:
        predictor_names = [f"X{i+1}" for i in range(k)]
    y_raw, x_mat, n_missing = _extract_complete_matrix(response, predictors)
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

    terms = ["Constant", *predictor_names]
    coefs = [
        {
            "term": term,
            "coef": float(params[i]),
            "se_coef": float(bse[i]),
            "z_value": float(zvals[i]),
            "p_value": float(pvals[i]),
        }
        for i, term in enumerate(terms)
    ]
    r2_dev = (1.0 - float(res.deviance / res.null_deviance)) * 100.0 if res.null_deviance > 0 else 0.0
    return {
        "model": "Poisson Regression",
        "response": response_name,
        "n": int(y.size),
        "n_missing": n_missing,
        "deviance": float(res.deviance),
        "deviance_r_sq": r2_dev,
        "aic": float(res.aic),
        "coefficients": coefs,
    }


def two_way_anova(
    response: Sequence[Any],
    factor_a: Sequence[Any],
    factor_b: Sequence[Any],
    response_name: str = "Response",
    a_name: str = "Factor A",
    b_name: str = "Factor B",
) -> dict[str, Any]:
    """Balanced Two-Way ANOVA (A, B, A*B, Error, Total)."""
    if not (len(response) == len(factor_a) == len(factor_b)):
        raise ValidationError("Response, Factor A, and Factor B must have equal length.")

    a_levels: list[str] = []
    b_levels: list[str] = []
    cells: dict[tuple[str, str], list[float]] = {}
    n_missing = 0

    for idx, (ry, ra, rb) in enumerate(zip(response, factor_a, factor_b), start=1):
        if is_missing(ry) or is_missing(ra) or is_missing(rb):
            n_missing += 1
            continue
        try:
            yf = float(ry)
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Response row {idx} is non-numeric.") from exc
        if not math.isfinite(yf):
            raise ValidationError(f"Response row {idx} is not finite.")
        ak, bk = str(ra).strip(), str(rb).strip()
        if ak not in a_levels:
            a_levels.append(ak)
        if bk not in b_levels:
            b_levels.append(bk)
        cells.setdefault((ak, bk), []).append(yf)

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
    ss_err = float(np.sum((arr - ab_means[:, :, None]) ** 2))
    ss_tot = ss_a + ss_b + ss_ab + ss_err

    df_a, df_b, df_ab = a_cnt - 1, b_cnt - 1, (a_cnt - 1) * (b_cnt - 1)
    df_err = a_cnt * b_cnt * (r - 1)
    df_tot = n_tot - 1
    if df_err <= 0:
        raise ValidationError("Need >= 2 replicates per cell to test interaction with Error term.")

    ms_a, ms_b, ms_ab, ms_err = ss_a / df_a, ss_b / df_b, ss_ab / df_ab, ss_err / df_err
    if ms_err <= 0:
        raise ValidationError("Within-cell error variance is 0.")

    return {
        "test": "Two-Way ANOVA (Balanced)",
        "response": response_name,
        "factor_a": a_name,
        "factor_b": b_name,
        "n": n_tot,
        "n_missing": n_missing,
        "model_summary": {
            "s": math.sqrt(ms_err),
            "r_sq": ((ss_tot - ss_err) / ss_tot) * 100.0 if ss_tot > 0 else 0.0,
            "r_sq_adj": (1.0 - (ms_err / (ss_tot / df_tot))) * 100.0 if ss_tot > 0 else 0.0,
        },
        "anova_table": [
            {"source": a_name, "df": df_a, "ss": ss_a, "ms": ms_a, "f_value": ms_a / ms_err, "p_value": float(stats.f.sf(ms_a / ms_err, df_a, df_err))},
            {"source": b_name, "df": df_b, "ss": ss_b, "ms": ms_b, "f_value": ms_b / ms_err, "p_value": float(stats.f.sf(ms_b / ms_err, df_b, df_err))},
            {"source": f"{a_name} * {b_name}", "df": df_ab, "ss": ss_ab, "ms": ms_ab, "f_value": ms_ab / ms_err, "p_value": float(stats.f.sf(ms_ab / ms_err, df_ab, df_err))},
            {"source": "Error", "df": df_err, "ss": ss_err, "ms": ms_err, "f_value": None, "p_value": None},
            {"source": "Total", "df": df_tot, "ss": ss_tot, "ms": None, "f_value": None, "p_value": None},
        ],
    }


def equal_variances_test(
    response: Sequence[Any],
    factor: Sequence[Any],
    response_name: str = "Response",
    factor_name: str = "Factor",
) -> dict[str, Any]:
    """Minitab Test for Equal Variances (Bartlett + Levene/Brown-Forsythe)."""
    grouped, n_missing = parse_grouped_series(response, factor, response_name, factor_name, min_per_group=2)
    if len(grouped) < 2:
        raise ValidationError("Need at least 2 factor levels.")
    arrays = list(grouped.values())
    if any(float(np.std(a, ddof=1)) == 0.0 for a in arrays):
        raise ValidationError("At least one factor level has zero variance.")

    b_stat, b_p = stats.bartlett(*arrays)
    l_stat, l_p = stats.levene(*arrays, center="median")
    return {
        "test": "Test for Equal Variances",
        "response": response_name,
        "factor": factor_name,
        "n_missing": n_missing,
        "groups": [
            {"level": k, "n": int(v.size), "stdev": float(np.std(v, ddof=1)), "variance": float(np.var(v, ddof=1))}
            for k, v in grouped.items()
        ],
        "bartlett_stat": float(b_stat),
        "bartlett_p": float(b_p),
        "levene_stat": float(l_stat),
        "levene_p": float(l_p),
    }
