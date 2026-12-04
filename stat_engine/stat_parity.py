"""Minitab Stat Studio parity computations (Covariance, Best Subsets, ANOM, Item Analysis, Cross-Tab, Pairwise, Best ARIMA)."""

from __future__ import annotations

import itertools
import math
from typing import Any, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import ValidationError


def _to_float_list(vals: Sequence[Any], name: str) -> list[float]:
    out: list[float] = []
    for raw in vals:
        s = "" if raw is None else str(raw).strip()
        if not s or s in ("*", "NA", "N/A", "#N/A"):
            continue
        try:
            v = float(s)
        except ValueError:
            raise ValidationError(f"Column '{name}' contains non-numeric value '{s}'.")
        if math.isfinite(v):
            out.append(v)
    return out


def compute_covariance_matrix(columns: Sequence[dict[str, Any]]) -> dict[str, Any]:
    if len(columns) < 2:
        raise ValidationError("Select at least 2 numeric columns for Covariance.")
    names = [str(c.get("name") or f"C{i + 1}") for i, c in enumerate(columns)]
    raw_lists = [c.get("values") or [] for c in columns]
    n_rows = min(len(v) for v in raw_lists)
    rows: list[list[float]] = []
    for r in range(n_rows):
        parsed: list[float] = []
        ok = True
        for c_idx, arr in enumerate(raw_lists):
            s = "" if arr[r] is None else str(arr[r]).strip()
            if not s or s in ("*", "NA", "N/A", "#N/A"):
                ok = False
                break
            try:
                v = float(s)
            except ValueError:
                raise ValidationError(f"Column '{names[c_idx]}' has non-numeric value '{s}' at row {r + 1}.")
            if not math.isfinite(v):
                ok = False
                break
            parsed.append(v)
        if ok:
            rows.append(parsed)
    if len(rows) < 2:
        raise ValidationError("Need at least 2 complete numeric rows for Covariance.")
    mat = np.asarray(rows, dtype=np.float64)
    cov = np.cov(mat, rowvar=False, ddof=1)
    return {
        "names": names,
        "n": len(rows),
        "matrix": [[round(float(cov[i, j]), 6) for j in range(len(names))] for i in range(len(names))],
    }


def compute_best_subsets(
    y_vals: Sequence[Any],
    y_name: str,
    xs: Sequence[dict[str, Any]],
) -> dict[str, Any]:
    if not xs or len(xs) > 8:
        raise ValidationError("Best Subsets requires between 1 and 8 predictor columns.")
    x_names = [str(x.get("name") or f"X{i + 1}") for i, x in enumerate(xs)]
    n_rows = min(len(y_vals), *(len(x.get("values") or []) for x in xs))
    clean_y: list[float] = []
    clean_x: list[list[float]] = []
    for r in range(n_rows):
        sy = "" if y_vals[r] is None else str(y_vals[r]).strip()
        if not sy or sy in ("*", "NA", "N/A"):
            continue
        yv = float(sy)
        if not math.isfinite(yv):
            continue
        row_x: list[float] = []
        ok = True
        for x in xs:
            sx = "" if (x.get("values") or [])[r] is None else str((x.get("values") or [])[r]).strip()
            if not sx or sx in ("*", "NA", "N/A"):
                ok = False
                break
            xv = float(sx)
            if not math.isfinite(xv):
                ok = False
                break
            row_x.append(xv)
        if ok:
            clean_y.append(yv)
            clean_x.append(row_x)
    n = len(clean_y)
    p_full = len(xs)
    if n <= p_full + 1:
        raise ValidationError(f"Need at least {p_full + 2} complete rows for Best Subsets (got {n}).")

    Y = np.asarray(clean_y, dtype=np.float64)
    X_all = np.asarray(clean_x, dtype=np.float64)
    tss = float(np.sum((Y - np.mean(Y)) ** 2))
    if tss <= 0:
        raise ValidationError("Response column has zero variance.")

    X_full_des = np.column_stack([np.ones(n), X_all])
    beta_full, *_ = np.linalg.lstsq(X_full_des, Y, rcond=None)
    sse_full = float(np.sum((Y - X_full_des @ beta_full) ** 2))
    mse_full = max(sse_full / max(1, n - p_full - 1), 1e-12)

    subsets: list[dict[str, Any]] = []
    for k in range(1, p_full + 1):
        scored_k: list[dict[str, Any]] = []
        for comb in itertools.combinations(range(p_full), k):
            Xk = np.column_stack([np.ones(n), X_all[:, comb]])
            beta, *_ = np.linalg.lstsq(Xk, Y, rcond=None)
            sse = float(np.sum((Y - Xk @ beta) ** 2))
            r_sq = max(0.0, 1.0 - sse / tss)
            adj_r_sq = 1.0 - (1.0 - r_sq) * (n - 1) / max(1, n - k - 1)
            s_err = math.sqrt(max(0.0, sse / max(1, n - k - 1)))
            cp = (sse / mse_full) - (n - 2 * (k + 1))
            bic = n * math.log(max(sse / n, 1e-12)) + (k + 1) * math.log(n)
            scored_k.append({
                "vars_count": k,
                "predictors": [x_names[i] for i in comb],
                "r_sq_pct": round(r_sq * 100.0, 2),
                "adj_r_sq_pct": round(adj_r_sq * 100.0, 2),
                "mallows_cp": round(cp, 2),
                "s": round(s_err, 5),
                "bic": round(bic, 2),
            })
        scored_k.sort(key=lambda d: -d["r_sq_pct"])
        subsets.extend(scored_k[:2])

    return {"response": y_name, "n": n, "models": subsets}


def compute_anom_normal(
    response_vals: Sequence[Any],
    factor_vals: Sequence[Any],
    alpha: float = 0.05,
) -> dict[str, Any]:
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be strictly between 0 and 0.5.")
    groups: dict[str, list[float]] = {}
    for r, f in zip(response_vals, factor_vals):
        sr = "" if r is None else str(r).strip()
        sf = "" if f is None else str(f).strip()
        if not sr or sr in ("*", "NA") or not sf:
            continue
        v = float(sr)
        if math.isfinite(v):
            groups.setdefault(sf, []).append(v)
    if len(groups) < 2:
        raise ValidationError("ANOM requires at least 2 factor levels with numeric data.")

    k = len(groups)
    n_total = sum(len(v) for v in groups.values())
    df_err = n_total - k
    if df_err < 1:
        raise ValidationError("Need more observations than factor levels for ANOM.")

    grand_mean = sum(sum(v) for v in groups.values()) / n_total
    ss_err = sum(sum((x - (sum(v) / len(v))) ** 2 for x in v) for v in groups.values())
    s_pooled = math.sqrt(ss_err / df_err)
    # Sidak-adjusted two-sided t critical bound for ANOM decision lines
    alpha_adj = 1.0 - (1.0 - alpha) ** (1.0 / k)
    h_crit = float(stats.t.ppf(1.0 - alpha_adj / 2.0, df_err))

    levels_out: list[dict[str, Any]] = []
    for lvl, vals in groups.items():
        n_i = len(vals)
        mean_i = sum(vals) / n_i
        se_dev = s_pooled * math.sqrt(max(0.0, (n_total - n_i) / (n_total * n_i)))
        udl = grand_mean + h_crit * se_dev
        ldl = grand_mean - h_crit * se_dev
        levels_out.append({
            "level": lvl,
            "n": n_i,
            "mean": round(mean_i, 5),
            "ldl": round(ldl, 5),
            "udl": round(udl, 5),
            "outside_limits": bool(mean_i > udl or mean_i < ldl),
        })
    return {
        "grand_mean": round(grand_mean, 5),
        "s_pooled": round(s_pooled, 5),
        "alpha": alpha,
        "df_error": df_err,
        "levels": levels_out,
    }


def compute_item_analysis(columns: Sequence[dict[str, Any]]) -> dict[str, Any]:
    if len(columns) < 2:
        raise ValidationError("Item Analysis requires at least 2 item columns.")
    names = [str(c.get("name") or f"Item{i + 1}") for i, c in enumerate(columns)]
    raw_lists = [c.get("values") or [] for c in columns]
    n_rows = min(len(v) for v in raw_lists)
    rows: list[list[float]] = []
    for r in range(n_rows):
        parsed: list[float] = []
        ok = True
        for arr in raw_lists:
            s = "" if arr[r] is None else str(arr[r]).strip()
            if not s or s in ("*", "NA"):
                ok = False
                break
            v = float(s)
            if not math.isfinite(v):
                ok = False
                break
            parsed.append(v)
        if ok:
            rows.append(parsed)
    if len(rows) < 3:
        raise ValidationError("Item Analysis requires at least 3 complete rows.")
    mat = np.asarray(rows, dtype=np.float64)
    k = mat.shape[1]
    item_vars = np.var(mat, axis=0, ddof=1)
    totals = np.sum(mat, axis=1)
    total_var = float(np.var(totals, ddof=1))
    if total_var <= 0:
        raise ValidationError("Total score variance is zero; cannot compute Cronbach's Alpha.")
    alpha = (k / (k - 1)) * (1.0 - float(np.sum(item_vars)) / total_var)

    items_out: list[dict[str, Any]] = []
    for j in range(k):
        rest = totals - mat[:, j]
        corr = float(np.corrcoef(mat[:, j], rest)[0, 1]) if np.std(rest) > 0 and np.std(mat[:, j]) > 0 else 0.0
        alpha_omit = 0.0
        if k > 2:
            rest_var = float(np.var(rest, ddof=1))
            if rest_var > 0:
                sum_other_vars = float(np.sum(item_vars) - item_vars[j])
                alpha_omit = ((k - 1) / (k - 2)) * (1.0 - sum_other_vars / rest_var)
        items_out.append({
            "item": names[j],
            "mean": round(float(np.mean(mat[:, j])), 4),
            "stdev": round(float(np.std(mat[:, j], ddof=1)), 4),
            "adj_total_corr": round(corr, 4),
            "alpha_if_deleted": round(alpha_omit, 4),
        })
    return {
        "n": len(rows),
        "k_items": k,
        "cronbach_alpha": round(float(alpha), 4),
        "total_mean": round(float(np.mean(totals)), 4),
        "total_stdev": round(float(np.std(totals, ddof=1)), 4),
        "items": items_out,
    }


def compute_pairwise_nonparam(
    x_vals: Sequence[Any],
    y_vals: Sequence[Any] | None = None,
    mode: str = "averages",
) -> dict[str, Any]:
    xs = _to_float_list(x_vals, "X")
    if len(xs) < 2:
        raise ValidationError("Need at least 2 numeric values.")
    m = mode.lower().strip()
    if m == "averages":
        vals = sorted((xs[i] + xs[j]) / 2.0 for i in range(len(xs)) for j in range(i, len(xs)))
        return {"mode": "Pairwise Averages (Walsh)", "count": len(vals), "median": round(float(np.median(vals)), 5), "values": [round(v, 5) for v in vals[:500]]}
    if not y_vals:
        raise ValidationError(f"Mode '{mode}' requires a second numeric column.")
    ys = _to_float_list(y_vals, "Y")
    if len(ys) < 2:
        raise ValidationError("Second column needs at least 2 numeric values.")
    if m == "differences":
        vals = sorted(x - y for x in xs for y in ys)
        return {"mode": "Pairwise Differences", "count": len(vals), "median": round(float(np.median(vals)), 5), "values": [round(v, 5) for v in vals[:500]]}
    if m == "slopes":
        n = min(len(xs), len(ys))
        slopes = sorted(
            (ys[j] - ys[i]) / (xs[j] - xs[i])
            for i in range(n)
            for j in range(i + 1, n)
            if abs(xs[j] - xs[i]) > 1e-12
        )
        if not slopes:
            raise ValidationError("Cannot compute Pairwise Slopes: all X values are identical.")
        med_slope = float(np.median(slopes))
        med_int = float(np.median([ys[i] - med_slope * xs[i] for i in range(n)]))
        return {"mode": "Pairwise Slopes (Theil-Sen)", "count": len(slopes), "median_slope": round(med_slope, 5), "median_intercept": round(med_int, 5), "values": [round(v, 5) for v in slopes[:500]]}
    raise ValidationError(f"Unsupported pairwise mode '{mode}'.")


def compute_cross_tabulation(row_vals: Sequence[Any], col_vals: Sequence[Any]) -> dict[str, Any]:
    pairs = [
        (str(r).strip(), str(c).strip())
        for r, c in zip(row_vals, col_vals)
        if r is not None and c is not None and str(r).strip() and str(c).strip()
    ]
    if len(pairs) < 2:
        raise ValidationError("Cross Tabulation requires at least 2 paired observations.")
    rows_lbl = sorted({p[0] for p in pairs})
    cols_lbl = sorted({p[1] for p in pairs})
    r_idx = {k: i for i, k in enumerate(rows_lbl)}
    c_idx = {k: i for i, k in enumerate(cols_lbl)}
    table = np.zeros((len(rows_lbl), len(cols_lbl)), dtype=int)
    for r, c in pairs:
        table[r_idx[r], c_idx[c]] += 1
    chi2, p_val, dof, expected = stats.chi2_contingency(table, correction=False)
    fisher_p = None
    if table.shape == (2, 2):
        _, fp = stats.fisher_exact(table)
        fisher_p = round(float(fp), 6)
    return {
        "row_levels": rows_lbl,
        "col_levels": cols_lbl,
        "counts": table.tolist(),
        "expected": [[round(float(v), 2) for v in row] for row in expected],
        "n": len(pairs),
        "pearson_chi2": round(float(chi2), 4),
        "df": int(dof),
        "p_value": round(float(p_val), 6),
        "fisher_exact_p": fisher_p,
    }


def compute_best_arima(values: Sequence[Any], forecast_horizon: int = 6) -> dict[str, Any]:
    from statsmodels.tsa.arima.model import ARIMA

    series = _to_float_list(values, "Series")
    if len(series) < 12:
        raise ValidationError("Best ARIMA selection requires at least 12 observations.")
    best_aicc = float("inf")
    best_order = (0, 1, 0)
    best_fit = None
    n = len(series)
    for p in (0, 1, 2):
        for d in (0, 1):
            for q in (0, 1, 2):
                try:
                    fit = ARIMA(series, order=(p, d, q)).fit()
                    k_par = p + q + 1
                    denom = max(1, n - d - k_par - 1)
                    aicc = float(fit.aic) + (2 * k_par * (k_par + 1)) / denom
                    if math.isfinite(aicc) and aicc < best_aicc:
                        best_aicc = aicc
                        best_order = (p, d, q)
                        best_fit = fit
                except Exception:
                    continue
    if best_fit is None:
        raise ValidationError("Could not fit any candidate ARIMA(p,d,q) model to the data.")
    fc = best_fit.get_forecast(steps=max(1, min(60, forecast_horizon)))
    mean_fc = [round(float(v), 4) for v in fc.predicted_mean]
    return {
        "best_order": list(best_order),
        "aicc": round(best_aicc, 3),
        "aic": round(float(best_fit.aic), 3),
        "bic": round(float(best_fit.bic), 3),
        "n": n,
        "forecasts": mean_fc,
    }
