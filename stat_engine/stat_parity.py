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
    min_dim = min(table.shape[0] - 1, table.shape[1] - 1)
    cramers_v = math.sqrt(float(chi2) / (len(pairs) * min_dim)) if min_dim > 0 else 0.0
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
        "cramers_v": round(cramers_v, 4),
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


def compute_cluster_observations(
    columns: Sequence[dict[str, Any]],
    linkage_method: str = "complete",
    distance_metric: str = "euclidean",
    n_clusters: int = 3,
    standardize: bool = False,
) -> dict[str, Any]:
    from scipy.cluster.hierarchy import fcluster, linkage

    if len(columns) < 1:
        raise ValidationError("Cluster Observations requires at least 1 numeric column.")
    names = [str(c.get("name") or f"C{i + 1}") for i, c in enumerate(columns)]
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
        raise ValidationError("Cluster Observations requires at least 3 complete rows.")
    mat = np.asarray(rows, dtype=np.float64)
    if standardize:
        stds = np.std(mat, axis=0, ddof=1)
        stds = np.where(stds == 0, 1.0, stds)
        mat = (mat - np.mean(mat, axis=0)) / stds
    allowed_methods = {"average", "centroid", "complete", "median", "single", "ward"}
    lm = linkage_method.lower().strip()
    if lm not in allowed_methods:
        raise ValidationError(f"Unsupported linkage method '{linkage_method}'.")
    metric = "euclidean" if lm in {"ward", "centroid", "median"} else ("cityblock" if distance_metric.lower() == "manhattan" else "euclidean")
    Z = linkage(mat, method=lm, metric=metric)
    k = max(1, min(len(rows), int(n_clusters)))
    labels = fcluster(Z, t=k, criterion="maxclust")
    clusters_out: list[dict[str, Any]] = []
    for c_id in sorted(set(int(x) for x in labels)):
        mask = labels == c_id
        centroid = np.mean(mat[mask], axis=0)
        clusters_out.append({
            "cluster": c_id,
            "n_obs": int(np.sum(mask)),
            "centroid": {names[j]: round(float(centroid[j]), 4) for j in range(len(names))},
        })
    return {
        "n": len(rows),
        "n_clusters": k,
        "linkage": lm,
        "metric": metric,
        "standardized": standardize,
        "clusters": clusters_out,
        "memberships": [int(x) for x in labels],
    }


def compute_multiple_correspondence(
    columns: Sequence[dict[str, Any]],
    n_components: int = 2,
) -> dict[str, Any]:
    if len(columns) < 2:
        raise ValidationError("Multiple Correspondence Analysis requires at least 2 categorical columns.")
    names = [str(c.get("name") or f"V{i + 1}") for i, c in enumerate(columns)]
    raw_lists = [c.get("values") or [] for c in columns]
    n_rows = min(len(v) for v in raw_lists)
    clean_rows: list[list[str]] = []
    for r in range(n_rows):
        row = ["" if arr[r] is None else str(arr[r]).strip() for arr in raw_lists]
        if all(val != "" and val != "*" for val in row):
            clean_rows.append(row)
    if len(clean_rows) < 3:
        raise ValidationError("MCA requires at least 3 complete categorical rows.")
    cat_labels: list[str] = []
    col_blocks: list[np.ndarray] = []
    n = len(clean_rows)
    q = len(columns)
    for j in range(q):
        levels = sorted({clean_rows[r][j] for r in range(n)})
        if len(levels) < 2:
            raise ValidationError(f"Column '{names[j]}' must have at least 2 distinct categories.")
        idx_map = {lv: i for i, lv in enumerate(levels)}
        Z_j = np.zeros((n, len(levels)), dtype=np.float64)
        for r in range(n):
            Z_j[r, idx_map[clean_rows[r][j]]] = 1.0
        col_blocks.append(Z_j)
        for lv in levels:
            cat_labels.append(f"{names[j]}:{lv}")
    Z = np.hstack(col_blocks)
    N_total = float(np.sum(Z))
    P = Z / N_total
    r_mass = np.sum(P, axis=1, keepdims=True)
    c_mass = np.sum(P, axis=0, keepdims=True)
    S = (P - r_mass @ c_mass) / np.sqrt(np.maximum(r_mass @ c_mass, 1e-12))
    _, s_vals, vt = np.linalg.svd(S, full_matrices=False)
    eigvals = s_vals ** 2
    total_inertia = float(np.sum(eigvals)) if np.sum(eigvals) > 0 else 1.0
    k = max(1, min(int(n_components), len(eigvals)))
    col_coords = (vt[:k, :].T * s_vals[:k]) / np.sqrt(np.maximum(c_mass.T, 1e-12))
    return {
        "n": n,
        "n_variables": q,
        "total_inertia": round(total_inertia, 4),
        "axes": [
            {
                "axis": i + 1,
                "eigenvalue": round(float(eigvals[i]), 5),
                "inertia_pct": round(float(eigvals[i]) / total_inertia * 100.0, 2),
            }
            for i in range(k)
        ],
        "categories": [
            {
                "category": cat_labels[idx],
                "mass": round(float(c_mass[0, idx]), 4),
                "coords": [round(float(col_coords[idx, d]), 4) for d in range(k)],
            }
            for idx in range(len(cat_labels))
        ],
    }


def compute_ts_differences(values: Sequence[Any], lag: int = 1) -> dict[str, Any]:
    series = _to_float_list(values, "Series")
    k = max(1, int(lag))
    if len(series) <= k:
        raise ValidationError(f"Series length ({len(series)}) must exceed lag ({k}).")
    diffs = [round(series[i] - series[i - k], 6) for i in range(k, len(series))]
    return {
        "lag": k,
        "n_original": len(series),
        "n_diff": len(diffs),
        "mean": round(float(np.mean(diffs)), 5),
        "stdev": round(float(np.std(diffs, ddof=1)), 5) if len(diffs) > 1 else 0.0,
        "values": diffs,
    }


def compute_ts_lag(values: Sequence[Any], lag: int = 1) -> dict[str, Any]:
    series = _to_float_list(values, "Series")
    k = max(1, int(lag))
    if len(series) <= k:
        raise ValidationError(f"Series length ({len(series)}) must exceed lag ({k}).")
    lagged = [None] * k + [round(v, 6) for v in series[:-k]]
    return {
        "lag": k,
        "n": len(series),
        "values": lagged,
    }


def compute_ts_boxcox(values: Sequence[Any], lam: float | None = None) -> dict[str, Any]:
    series = _to_float_list(values, "Series")
    if len(series) < 3:
        raise ValidationError("Box-Cox Transformation requires at least 3 numeric observations.")
    if any(v <= 0 for v in series):
        raise ValidationError("Box-Cox Transformation requires strictly positive values (> 0).")
    arr = np.asarray(series, dtype=np.float64)
    if lam is None:
        transformed, best_lam = stats.boxcox(arr)
        used_lam = float(best_lam)
    else:
        used_lam = float(lam)
        transformed = stats.boxcox(arr, lmbda=used_lam)
    return {
        "n": len(series),
        "lambda_used": round(used_lam, 4),
        "mean_transformed": round(float(np.mean(transformed)), 5),
        "stdev_transformed": round(float(np.std(transformed, ddof=1)), 5),
        "values": [round(float(v), 5) for v in transformed],
    }


def compute_table_descriptive(
    rows: Sequence[Any],
    cols: Sequence[Any],
    assoc_vals: Sequence[Any] | None = None,
    assoc_name: str = "Value",
) -> dict[str, Any]:
    n_pairs = min(len(rows), len(cols))
    records: list[tuple[str, str, float | None]] = []
    for i in range(n_pairs):
        r = "" if rows[i] is None else str(rows[i]).strip()
        c = "" if cols[i] is None else str(cols[i]).strip()
        if not r or not c or r == "*" or c == "*":
            continue
        av: float | None = None
        if assoc_vals is not None and i < len(assoc_vals):
            s = "" if assoc_vals[i] is None else str(assoc_vals[i]).strip()
            if s and s != "*":
                v = float(s)
                if math.isfinite(v):
                    av = v
        records.append((r, c, av))
    if len(records) < 2:
        raise ValidationError("Table of Descriptive Statistics requires at least 2 valid observations.")
    r_levels = sorted({x[0] for x in records})
    c_levels = sorted({x[1] for x in records})
    cells: list[dict[str, Any]] = []
    total_n = len(records)
    for rl in r_levels:
        for cl in c_levels:
            sub = [x[2] for x in records if x[0] == rl and x[1] == cl]
            nums = [v for v in sub if v is not None]
            cells.append({
                "row": rl,
                "col": cl,
                "count": len(sub),
                "total_pct": round(len(sub) / total_n * 100.0, 2),
                "mean": round(float(np.mean(nums)), 4) if nums else None,
                "stdev": round(float(np.std(nums, ddof=1)), 4) if len(nums) > 1 else None,
                "median": round(float(np.median(nums)), 4) if nums else None,
            })
    return {
        "n": total_n,
        "assoc_name": assoc_name if assoc_vals is not None else None,
        "row_levels": r_levels,
        "col_levels": c_levels,
        "cells": cells,
    }
