"""Deterministic engines for Hotelling T2, 2x2 Crossover TOST, Factor Analysis, LDA/QDA, CA, VarCluster."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import ValidationError, is_missing


def _clean_multivariate_with_optional_group(
    columns: Sequence[Sequence[Any]],
    labels: Sequence[str],
    group_col: Sequence[Any] | None = None,
    group_name: str = "Group",
) -> tuple[np.ndarray, list[str] | None, int]:
    k = len(columns)
    if k < 2 or len(labels) != k:
        raise ValidationError("Select at least 2 numeric variables.")
    n_raw = len(columns[0])
    if any(len(c) != n_raw for c in columns):
        raise ValidationError("All selected columns must have equal row counts.")
    if group_col is not None and len(group_col) != n_raw:
        raise ValidationError(f"Column '{group_name}' must match predictor row count.")

    rows: list[list[float]] = []
    groups: list[str] | None = [] if group_col is not None else None
    n_missing = 0

    for r in range(n_raw):
        raw_vals = [c[r] for c in columns]
        rg = group_col[r] if group_col is not None else None
        if any(is_missing(v) for v in raw_vals) or (group_col is not None and is_missing(rg)):
            n_missing += 1
            continue
        parsed: list[float] = []
        for c_idx, v in enumerate(raw_vals):
            if isinstance(v, bool):
                raise ValidationError(f"Column '{labels[c_idx]}' row {r + 1} contains boolean.")
            try:
                fv = float(v)
            except (TypeError, ValueError) as exc:
                raise ValidationError(
                    f"Column '{labels[c_idx]}' row {r + 1} contains non-numeric '{v}'."
                ) from exc
            if not math.isfinite(fv):
                raise ValidationError(f"Column '{labels[c_idx]}' row {r + 1} is not finite.")
            parsed.append(fv)
        rows.append(parsed)
        if groups is not None:
            groups.append(str(rg).strip())

    if not rows:
        raise ValidationError("No complete valid rows found.")
    mat = np.asarray(rows, dtype=np.float64)
    for j in range(k):
        if float(np.ptp(mat[:, j])) == 0.0:
            raise ValidationError(f"Variable '{labels[j]}' has zero variance.")
    return mat, groups, n_missing


# ---------------------------------------------------------------------------
# 1. HOTELLING'S T^2 MULTIVARIATE CONTROL CHART
# ---------------------------------------------------------------------------


def hotelling_t2_chart(
    columns: Sequence[Sequence[Any]],
    labels: Sequence[str],
    subgroup_col: Sequence[Any] | None = None,
    alpha: float = 0.0027,
) -> dict[str, Any]:
    """Minitab Stat > Control Charts > Multivariate Charts > T^2 (Exact Beta / F UCL)."""
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5) (default = 0.0027).")

    mat, groups, n_missing = _clean_multivariate_with_optional_group(
        columns, labels, group_col=subgroup_col, group_name="Subgroup"
    )
    n_obs, p = mat.shape

    if groups is None:
        # Individual observations (Phase I Tracy, Young, & Mason Beta UCL)
        m = n_obs
        if m <= p + 1:
            raise ValidationError(
                f"Hotelling T^2 (Individuals) requires m > p + 1 observations; have m={m}, p={p}."
            )
        mean_vec = np.mean(mat, axis=0)
        cov = np.cov(mat, rowvar=False, ddof=1)
        if np.linalg.matrix_rank(cov) < p or float(np.linalg.cond(cov)) > 1e12:
            raise ValidationError("Sample covariance matrix is singular or ill-conditioned (collinear variables).")
        cov_inv = np.linalg.inv(cov)

        diffs = mat - mean_vec
        t2_vals = [float(d @ cov_inv @ d) for d in diffs]
        # Exact Phase I Beta UCL: ((m - 1)^2 / m) * Beta_{1-alpha}(p/2, (m - p - 1)/2)
        b_quant = float(stats.beta.ppf(1.0 - alpha, p / 2.0, (m - p - 1) / 2.0))
        ucl = ((m - 1) ** 2 / m) * b_quant
        cl = float(np.median(t2_vals))
        mode = "Individuals (Beta UCL)"
        sub_labels = [str(i + 1) for i in range(m)]
    else:
        # Subgrouped Hotelling T^2 (Exact Phase I F UCL)
        order: list[str] = []
        sub_map: dict[str, list[np.ndarray]] = {}
        for row_vec, sg in zip(mat, groups):
            if sg not in sub_map:
                order.append(sg)
                sub_map[sg] = []
            sub_map[sg].append(row_vec)
        k = len(order)
        sizes = {len(v) for v in sub_map.values()}
        if k < 3:
            raise ValidationError("Subgrouped Hotelling T^2 requires at least 3 subgroups.")
        if len(sizes) != 1 or next(iter(sizes)) < 2:
            raise ValidationError(
                f"Subgrouped Hotelling T^2 requires constant subgroup size n >= 2; got sizes {sorted(sizes)}."
            )
        n_sub = next(iter(sizes))
        denom_df = k * n_sub - k - p + 1
        if denom_df < 1:
            raise ValidationError(
                f"Insufficient within-subgroup degrees of freedom (kn - k - p + 1 = {denom_df} < 1)."
            )

        sub_means = np.array([np.mean(sub_map[sg], axis=0) for sg in order], dtype=np.float64)
        grand_mean = np.mean(sub_means, axis=0)
        # Pooled within-subgroup covariance matrix
        s_pooled = np.zeros((p, p), dtype=np.float64)
        for sg in order:
            arr_sg = np.asarray(sub_map[sg], dtype=np.float64)
            s_pooled += np.cov(arr_sg, rowvar=False, ddof=1)
        s_pooled /= k

        if np.linalg.matrix_rank(s_pooled) < p or float(np.linalg.cond(s_pooled)) > 1e12:
            raise ValidationError("Pooled within-subgroup covariance matrix is singular (collinear variables).")
        cov_inv = np.linalg.inv(s_pooled)

        t2_vals = [float(n_sub * ((m_vec - grand_mean) @ cov_inv @ (m_vec - grand_mean))) for m_vec in sub_means]
        f_quant = float(stats.f.ppf(1.0 - alpha, p, denom_df))
        ucl = (p * (k - 1) * (n_sub - 1) / denom_df) * f_quant
        cl = float(np.median(t2_vals))
        cov = s_pooled
        mean_vec = grand_mean
        mode = f"Subgroups (n={n_sub}, F UCL)"
        sub_labels = order

    violations = [
        {"index": i, "point": i + 1, "tests": [1], "descriptions": [f"T^2 = {val:.4g} > UCL ({ucl:.4g})"]}
        for i, val in enumerate(t2_vals)
        if val > ucl
    ]

    return {
        "chart_type": f"Hotelling T² Chart — {mode}",
        "variables": list(labels),
        "n_obs": n_obs,
        "n_points": len(t2_vals),
        "n_missing": n_missing,
        "alpha": alpha,
        "points": list(range(1, len(t2_vals) + 1)),
        "point_labels": sub_labels,
        "values": t2_vals,
        "cl": cl,
        "ucl": float(ucl),
        "lcl": 0.0,
        "mean_vector": mean_vec.tolist(),
        "covariance_matrix": cov.tolist(),
        "violations": violations,
    }


# ---------------------------------------------------------------------------
# 2. 2x2 CROSSOVER EQUIVALENCE TEST (TOST)
# ---------------------------------------------------------------------------


def equivalence_tost_2x2_crossover(
    response: Sequence[Any],
    subject: Sequence[Any],
    period: Sequence[Any],
    sequence: Sequence[Any],
    treatment: Sequence[Any],
    lower_bound: float,
    upper_bound: float,
    alpha: float = 0.05,
    response_name: str = "Response",
) -> dict[str, Any]:
    """Minitab 2x2 Crossover Equivalence Test (TOST for Treatment + Period & Sequence effects)."""
    if lower_bound >= upper_bound:
        raise ValidationError("Lower equivalence bound must be strictly < Upper equivalence bound.")
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")
    n_raw = len(response)
    if not (len(subject) == len(period) == len(sequence) == len(treatment) == n_raw):
        raise ValidationError("Response, Subject, Period, Sequence, and Treatment columns must have equal length.")

    # Parse complete records
    records: list[tuple[str, str, str, str, float]] = []
    n_missing = 0
    for idx in range(n_raw):
        ry, rsub, rper, rseq, rtrt = response[idx], subject[idx], period[idx], sequence[idx], treatment[idx]
        if any(is_missing(x) for x in (ry, rsub, rper, rseq, rtrt)):
            n_missing += 1
            continue
        try:
            yf = float(ry)
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Response row {idx + 1} is non-numeric.") from exc
        if not math.isfinite(yf):
            raise ValidationError(f"Response row {idx + 1} is not finite.")
        records.append((str(rsub).strip(), str(rper).strip(), str(rseq).strip(), str(rtrt).strip(), yf))

    seqs = sorted({r[2] for r in records})
    pers = sorted({r[1] for r in records}, key=lambda x: (0, float(x)) if x.replace(".", "", 1).isdigit() else (1, x))
    trts = sorted({r[3] for r in records})
    if len(seqs) != 2 or len(pers) != 2 or len(trts) != 2:
        raise ValidationError(
            f"2x2 Crossover requires exactly 2 sequences, 2 periods, and 2 treatments; "
            f"found seq={len(seqs)}, per={len(pers)}, trt={len(trts)}."
        )

    # Group by subject
    subj_data: dict[str, dict[str, Any]] = {}
    for sub, per, seq, trt, yf in records:
        entry = subj_data.setdefault(sub, {"seq": seq, "periods": {}, "trts": {}})
        if entry["seq"] != seq:
            raise ValidationError(f"Subject '{sub}' appears in multiple sequences.")
        entry["periods"][per] = (trt, yf)
        entry["trts"][trt] = yf

    # Verify crossover structure: sequence 0 has pers[0]->trts[1], sequence 1 has pers[0]->trts[0] etc.
    p1, p2 = pers[0], pers[1]
    # Identify which sequence gets which treatment in Period 1
    s1_vals, s2_vals = [], []
    seq0_name, seq1_name = seqs[0], seqs[1]
    seq_trts: dict[str, tuple[str, str]] = {}

    for sub, info in subj_data.items():
        if p1 not in info["periods"] or p2 not in info["periods"]:
            continue  # incomplete crossover subject excluded listwise
        t_p1, y1 = info["periods"][p1]
        t_p2, y2 = info["periods"][p2]
        if t_p1 == t_p2:
            raise ValidationError(f"Subject '{sub}' received the same treatment '{t_p1}' in both periods.")
        seq_trts[info["seq"]] = (t_p1, t_p2)
        if info["seq"] == seq0_name:
            s1_vals.append((y1, y2))
        else:
            s2_vals.append((y1, y2))

    if len(s1_vals) < 2 or len(s2_vals) < 2:
        raise ValidationError("Each crossover sequence requires at least 2 complete subjects with both periods.")
    if seq_trts.get(seq0_name) == seq_trts.get(seq1_name):
        raise ValidationError("Both sequences have identical treatment order; not a valid 2x2 crossover.")

    # Define Test vs Reference from sequence 0 period 1 treatment (T = seq0 period 1, R = seq0 period 2)
    test_trt, ref_trt = seq_trts[seq0_name]
    y1_s1 = np.array([v[0] for v in s1_vals], dtype=np.float64)
    y2_s1 = np.array([v[1] for v in s1_vals], dtype=np.float64)
    y1_s2 = np.array([v[0] for v in s2_vals], dtype=np.float64)
    y2_s2 = np.array([v[1] for v in s2_vals], dtype=np.float64)

    n1, n2 = len(s1_vals), len(s2_vals)
    df = float(n1 + n2 - 2)

    # Crossover differences D_i = y_{i1} - y_{i2} (for Test-Ref and Period effects)
    d1 = y1_s1 - y2_s1  # E[d1] = (T - R) + (P1 - P2)
    d2 = y1_s2 - y2_s2  # E[d2] = -(T - R) + (P1 - P2)
    var_d_pool = (((n1 - 1) * float(np.var(d1, ddof=1))) + ((n2 - 1) * float(np.var(d2, ddof=1)))) / df
    if var_d_pool <= 0.0:
        raise ValidationError("Within-subject crossover difference variance is zero.")
    se_diff = 0.5 * math.sqrt(var_d_pool * (1.0 / n1 + 1.0 / n2))

    # Treatment effect (Test - Reference) = 0.5 * (mean(d1) - mean(d2))
    trt_effect = 0.5 * (float(np.mean(d1)) - float(np.mean(d2)))
    # Period effect (Period 1 - Period 2) = 0.5 * (mean(d1) + mean(d2))
    period_effect = 0.5 * (float(np.mean(d1)) + float(np.mean(d2)))
    t_period = period_effect / se_diff
    p_period = float(2.0 * stats.t.sf(abs(t_period), df))

    # Sequence / Carryover effect using subject sums U_i = y_{i1} + y_{i2}
    u1 = y1_s1 + y2_s1
    u2 = y1_s2 + y2_s2
    var_u_pool = (((n1 - 1) * float(np.var(u1, ddof=1))) + ((n2 - 1) * float(np.var(u2, ddof=1)))) / df
    seq_effect = float(np.mean(u1) - np.mean(u2))
    if var_u_pool > 0.0:
        se_seq = math.sqrt(var_u_pool * (1.0 / n1 + 1.0 / n2))
        t_seq = seq_effect / se_seq
        p_seq = float(2.0 * stats.t.sf(abs(t_seq), df))
    else:
        se_seq, t_seq, p_seq = 0.0, 0.0, 1.0

    # TOST on Treatment Effect (Test - Reference)
    t1 = (trt_effect - lower_bound) / se_diff
    p1_tost = float(stats.t.sf(t1, df))
    t2 = (trt_effect - upper_bound) / se_diff
    p2_tost = float(stats.t.cdf(t2, df))
    p_tost = max(p1_tost, p2_tost)

    t_crit = float(stats.t.ppf(1.0 - alpha, df))
    ci_low = trt_effect - t_crit * se_diff
    ci_high = trt_effect + t_crit * se_diff
    equivalent = p_tost < alpha

    return {
        "test": "2x2 Crossover Equivalence Test (TOST)",
        "response": response_name,
        "test_treatment": test_trt,
        "reference_treatment": ref_trt,
        "sequences": seqs,
        "n_seq1": n1,
        "n_seq2": n2,
        "n_missing": n_missing,
        "df": int(df),
        "estimate": trt_effect,
        "se": se_diff,
        "lower_bound": lower_bound,
        "upper_bound": upper_bound,
        "alpha": alpha,
        "ci_level": 1.0 - 2.0 * alpha,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "t_lower": float(t1),
        "p_lower": p1_tost,
        "t_upper": float(t2),
        "p_upper": p2_tost,
        "p_value": p_tost,
        "equivalent": equivalent,
        "period_effect": {"estimate": period_effect, "se": se_diff, "t_value": float(t_period), "p_value": p_period},
        "sequence_effect": {"estimate": seq_effect, "se": se_seq, "t_value": float(t_seq), "p_value": p_seq},
        "h0": f"Diff({test_trt} - {ref_trt}) <= {lower_bound:g} or >= {upper_bound:g}",
        "h1": f"{lower_bound:g} < Diff({test_trt} - {ref_trt}) < {upper_bound:g}",
        "decision": "Reject H0 (Equivalence claimed)" if equivalent else "Fail to reject H0 (Cannot claim equivalence)",
    }


# ---------------------------------------------------------------------------
# 3. FACTOR ANALYSIS (PC & MLE WITH VARIMAX / QUARTIMAX ROTATION)
# ---------------------------------------------------------------------------


def _ortho_rotation(loadings: np.ndarray, kind: Literal["varimax", "quartimax"], max_iter: int = 200, tol: float = 1e-6) -> np.ndarray:
    """Kaiser-normalized orthogonal Varimax / Quartimax rotation via Lawley-Maxwell SVD iterations."""
    p, k = loadings.shape
    if k < 2:
        return loadings.copy()
    gamma = 1.0 if kind == "varimax" else 0.0  # gamma=1 -> Varimax, gamma=0 -> Quartimax
    # Kaiser row normalization
    h = np.sqrt(np.sum(loadings ** 2, axis=1, keepdims=True))
    h_safe = np.where(h > 1e-12, h, 1.0)
    norm_l = loadings / h_safe

    R = np.eye(k)
    d_prev = 0.0
    for _ in range(max_iter):
        lam = norm_l @ R
        u, s, vt = np.linalg.svd(
            norm_l.T @ (lam ** 3 - (gamma / p) * lam @ np.diag(np.sum(lam ** 2, axis=0)))
        )
        R = u @ vt
        d = float(np.sum(s))
        if abs(d - d_prev) < tol:
            break
        d_prev = d

    rotated = (norm_l @ R) * h_safe
    # Deterministic sign flip: largest magnitude loading per factor positive
    for j in range(k):
        idx = int(np.argmax(np.abs(rotated[:, j])))
        if rotated[idx, j] < 0:
            rotated[:, j] = -rotated[:, j]
    return rotated


def factor_analysis(
    columns: Sequence[Sequence[Any]],
    labels: Sequence[str],
    n_factors: int | None = None,
    method: Literal["pc", "ml"] = "pc",
    rotation: Literal["none", "varimax", "quartimax"] = "varimax",
) -> dict[str, Any]:
    """Minitab Factor Analysis (Principal Components or Maximum Likelihood with Varimax/Quartimax)."""
    mat, _, n_missing = _clean_multivariate_with_optional_group(columns, labels)
    n, p = mat.shape
    if n < p + 2:
        raise ValidationError(f"Factor Analysis requires more observations than variables (n={n}, p={p}).")

    # Standardize to Correlation Matrix
    z_mat = (mat - np.mean(mat, axis=0)) / np.std(mat, axis=0, ddof=1)
    corr = np.corrcoef(z_mat, rowvar=False)
    eigvals, eigvecs = np.linalg.eigh(corr)
    order = np.argsort(eigvals)[::-1]
    eigvals = np.maximum(eigvals[order], 0.0)
    eigvecs = eigvecs[:, order]

    m = int(np.sum(eigvals >= 1.0)) if n_factors is None else int(n_factors)
    m = max(1, m)
    if m > p:
        raise ValidationError(f"Number of factors ({m}) cannot exceed number of variables ({p}).")

    if method == "pc":
        raw_loadings = eigvecs[:, :m] * np.sqrt(eigvals[:m])
    elif method == "ml":
        if np.linalg.matrix_rank(corr) < p or float(np.linalg.det(corr)) <= 1e-12:
            raise ValidationError("Correlation matrix is singular; Maximum Likelihood Factor Analysis requires invertible R.")
        # Ledermann degrees-of-freedom check: 0.5*((p - m)^2 - p - m) >= 0
        df_ml = 0.5 * ((p - m) ** 2 - p - m)
        if df_ml < 0:
            raise ValidationError(
                f"Too many factors (m={m}) for ML extraction with p={p} variables (df={df_ml:.0f} < 0)."
            )
        # Minimize Joreskog discrepancy wrt uniquenesses psi > 0.005
        def _ml_obj(psi: np.ndarray) -> float:
            psi_c = np.clip(psi, 0.005, 0.995)
            inv_half = 1.0 / np.sqrt(psi_c)
            s_star = (corr * inv_half[:, None]) * inv_half[None, :]
            vals, _ = np.linalg.eigh(s_star)
            vals_asc = np.sort(vals)
            # Smallest (p - m) eigenvalues of Psi^{-1/2} R Psi^{-1/2}
            tail = np.maximum(vals_asc[: p - m], 1e-10)
            return float(np.sum(tail - np.log(tail) - 1.0))

        # Initial uniqueness = 1 - SMC (1 / diag(R^{-1}))
        inv_r_diag = np.diag(np.linalg.inv(corr))
        psi0 = np.clip(1.0 / inv_r_diag, 0.05, 0.9)
        from scipy import optimize

        res = optimize.minimize(_ml_obj, psi0, method="L-BFGS-B", bounds=[(0.005, 0.995)] * p)
        psi_hat = np.asarray(res.x, dtype=np.float64)
        inv_half = 1.0 / np.sqrt(psi_hat)
        s_star = (corr * inv_half[:, None]) * inv_half[None, :]
        s_vals, s_vecs = np.linalg.eigh(s_star)
        ord_s = np.argsort(s_vals)[::-1]
        theta = np.maximum(s_vals[ord_s[:m]] - 1.0, 0.0)
        raw_loadings = (np.sqrt(psi_hat)[:, None]) * s_vecs[:, ord_s[:m]] * np.sqrt(theta)
    else:
        raise ValidationError(f"Unsupported extraction method '{method}'.")

    if rotation in ("varimax", "quartimax") and m >= 2:
        loadings = _ortho_rotation(raw_loadings, rotation)
    else:
        loadings = raw_loadings.copy()
        for j in range(m):
            idx = int(np.argmax(np.abs(loadings[:, j])))
            if loadings[idx, j] < 0:
                loadings[:, j] = -loadings[:, j]

    communalities = np.sum(loadings ** 2, axis=1)
    variances = np.sum(loadings ** 2, axis=0)
    pct_vars = (variances / p) * 100.0
    cum_vars = np.cumsum(pct_vars)

    # Regression factor scores: Z @ R^{-1} @ L
    try:
        score_coefs = np.linalg.solve(corr, loadings)
    except np.linalg.LinAlgError:
        score_coefs = np.linalg.pinv(corr) @ loadings
    scores = z_mat @ score_coefs

    return {
        "test": f"Factor Analysis ({'Principal Components' if method == 'pc' else 'Maximum Likelihood'}, {rotation.title()})",
        "method": method,
        "rotation": rotation,
        "n": n,
        "n_missing": n_missing,
        "p_variables": p,
        "n_factors": m,
        "variables": list(labels),
        "loadings": [
            {
                "variable": labels[i],
                "loadings": [float(loadings[i, j]) for j in range(m)],
                "communality": float(communalities[i]),
            }
            for i in range(p)
        ],
        "factor_summary": [
            {
                "factor": f"Factor {j + 1}",
                "variance": float(variances[j]),
                "pct_var": float(pct_vars[j]),
                "cum_pct_var": float(cum_vars[j]),
            }
            for j in range(m)
        ],
        "scores_f1": scores[:, 0].tolist(),
        "scores_f2": scores[:, 1].tolist() if m >= 2 else [0.0] * n,
    }


# ---------------------------------------------------------------------------
# 4. DISCRIMINANT ANALYSIS (LINEAR & QUADRATIC)
# ---------------------------------------------------------------------------


def discriminant_analysis(
    group_col: Sequence[Any],
    predictor_columns: Sequence[Sequence[Any]],
    predictor_names: Sequence[str] | None = None,
    group_name: str = "Group",
    method: Literal["linear", "quadratic"] = "linear",
) -> dict[str, Any]:
    """Minitab Discriminant Analysis (Linear / Quadratic) with Resubstitution & LOO-CV Matrix."""
    k = len(predictor_columns)
    if k < 1:
        raise ValidationError("Select at least 1 continuous predictor.")
    if predictor_names is None or len(predictor_names) != k:
        predictor_names = [f"X{i + 1}" for i in range(k)]

    # Allow 1+ predictors (slightly generalize helper validation)
    n_raw = len(group_col)
    if any(len(c) != n_raw for c in predictor_columns):
        raise ValidationError("All predictor and group columns must have equal length.")

    rows: list[list[float]] = []
    groups: list[str] = []
    n_missing = 0
    for r in range(n_raw):
        rg = group_col[r]
        rxs = [c[r] for c in predictor_columns]
        if is_missing(rg) or any(is_missing(v) for v in rxs):
            n_missing += 1
            continue
        parsed: list[float] = []
        for idx_c, v in enumerate(rxs):
            try:
                fv = float(v)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Predictor '{predictor_names[idx_c]}' row {r + 1} is non-numeric.") from exc
            if not math.isfinite(fv):
                raise ValidationError(f"Predictor '{predictor_names[idx_c]}' row {r + 1} is not finite.")
            parsed.append(fv)
        rows.append(parsed)
        groups.append(str(rg).strip())

    X = np.asarray(rows, dtype=np.float64)
    y = np.asarray(groups)
    n = int(X.shape[0])
    for idx_c, pname in enumerate(predictor_names):
        if float(np.ptp(X[:, idx_c])) == 0.0:
            raise ValidationError(f"Predictor '{pname}' has zero variance.")
    classes = sorted(set(groups))
    if len(classes) < 2:
        raise ValidationError("Discriminant Analysis requires at least 2 distinct groups.")
    for c in classes:
        cnt = int(np.sum(y == c))
        min_req = k + 2 if method == "quadratic" else 2
        if cnt < min_req:
            raise ValidationError(
                f"Group '{c}' has {cnt} observation(s); requires at least {min_req} for {method.title()} Discriminant Analysis."
            )

    from sklearn.discriminant_analysis import LinearDiscriminantAnalysis, QuadraticDiscriminantAnalysis
    from sklearn.model_selection import LeaveOneOut

    def _build_model():
        return (
            LinearDiscriminantAnalysis()
            if method == "linear"
            else QuadraticDiscriminantAnalysis(reg_param=0.0, tol=1e-12)
        )

    clf = _build_model()
    try:
        clf.fit(X, y)
    except Exception as exc:
        raise ValidationError(f"Discriminant Analysis fit failed (check collinearity): {exc}") from exc

    pred_resub = clf.predict(X)
    # Leave-One-Out Cross-Validation
    loo = LeaveOneOut()
    pred_cv = np.empty_like(y)
    try:
        for tr_idx, te_idx in loo.split(X):
            cv_clf = _build_model()
            cv_clf.fit(X[tr_idx], y[tr_idx])
            pred_cv[te_idx] = cv_clf.predict(X[te_idx])
    except Exception as exc:
        raise ValidationError(
            f"Discriminant Analysis cross-validation failed (near-singular within-group covariance): {exc}"
        ) from exc

    cls_list = list(clf.classes_)

    def _conf_matrix(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, Any]:
        mat = []
        correct_total = 0
        for tc in cls_list:
            mask = y_true == tc
            n_tc = int(np.sum(mask))
            counts = {pc: int(np.sum(y_pred[mask] == pc)) for pc in cls_list}
            corr = counts[tc]
            correct_total += corr
            mat.append(
                {
                    "true_group": tc,
                    "n": n_tc,
                    "n_correct": corr,
                    "pct_correct": 100.0 * corr / n_tc if n_tc > 0 else 0.0,
                    "predicted_counts": counts,
                }
            )
        return {
            "rows": mat,
            "n_total": int(y_true.size),
            "n_correct": correct_total,
            "accuracy_pct": 100.0 * correct_total / int(y_true.size),
        }

    lin_funcs = []
    if method == "linear":
        coefs = np.asarray(clf.coef_, dtype=np.float64)
        inters = np.asarray(clf.intercept_, dtype=np.float64)
        # In sklearn binary LDA, coef_ is shape (1, p); for >=3 classes shape (J, p)
        if coefs.shape[0] == len(cls_list):
            for idx, c_name in enumerate(cls_list):
                lin_funcs.append(
                    {
                        "group": c_name,
                        "constant": float(inters[idx]),
                        "coefs": {predictor_names[j]: float(coefs[idx, j]) for j in range(k)},
                    }
                )

    return {
        "test": f"{'Linear' if method == 'linear' else 'Quadratic'} Discriminant Analysis",
        "method": method,
        "group_name": group_name,
        "predictors": list(predictor_names),
        "classes": cls_list,
        "n": n,
        "n_missing": n_missing,
        "resubstitution": _conf_matrix(y, pred_resub),
        "cross_validation": _conf_matrix(y, pred_cv),
        "linear_functions": lin_funcs,
    }


# ---------------------------------------------------------------------------
# 5. SIMPLE CORRESPONDENCE ANALYSIS (SVD ON CONTINGENCY RESIDUALS)
# ---------------------------------------------------------------------------


def correspondence_analysis(
    rows_col: Sequence[Any],
    cols_col: Sequence[Any],
    rows_name: str = "Rows",
    cols_name: str = "Columns",
    counts_col: Sequence[Any] | None = None,
) -> dict[str, Any]:
    """Minitab Simple Correspondence Analysis via SVD on standardized Pearson residuals."""
    n_raw = len(rows_col)
    if len(cols_col) != n_raw or (counts_col is not None and len(counts_col) != n_raw):
        raise ValidationError("Row, Column, and optional Count columns must have equal length.")

    row_cats: list[str] = []
    col_cats: list[str] = []
    table: dict[tuple[str, str], float] = {}
    n_missing = 0

    for idx in range(n_raw):
        rr, rc = rows_col[idx], cols_col[idx]
        rcnt = counts_col[idx] if counts_col is not None else 1.0
        if is_missing(rr) or is_missing(rc) or (counts_col is not None and is_missing(rcnt)):
            n_missing += 1
            continue
        try:
            w = float(rcnt)
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Count row {idx + 1} is non-numeric.") from exc
        if w < 0 or not math.isfinite(w):
            raise ValidationError("Contingency counts must be finite and >= 0.")
        rk, ck = str(rr).strip(), str(rc).strip()
        if rk not in row_cats:
            row_cats.append(rk)
        if ck not in col_cats:
            col_cats.append(ck)
        table[(rk, ck)] = table.get((rk, ck), 0.0) + w

    I, J = len(row_cats), len(col_cats)
    if I < 2 or J < 2 or min(I, J) < 2:
        raise ValidationError("Correspondence Analysis requires at least 2 row categories and 2 column categories.")

    N = np.array([[table.get((r, c), 0.0) for c in col_cats] for r in row_cats], dtype=np.float64)
    total = float(np.sum(N))
    if total <= 0:
        raise ValidationError("Total contingency table count must be > 0.")

    P = N / total
    r_mass = np.sum(P, axis=1)
    c_mass = np.sum(P, axis=0)
    if np.any(r_mass <= 0) or np.any(c_mass <= 0):
        raise ValidationError("All row and column totals must be > 0.")

    dr_inv_half = 1.0 / np.sqrt(r_mass)
    dc_inv_half = 1.0 / np.sqrt(c_mass)
    expected = np.outer(r_mass, c_mass)
    S = (dr_inv_half[:, None] * (P - expected)) * dc_inv_half[None, :]

    U, s, Vt = np.linalg.svd(S, full_matrices=False)
    n_comp = min(I - 1, J - 1)
    s = s[:n_comp]
    U = U[:, :n_comp]
    V = Vt[:n_comp, :].T

    # Deterministic SVD sign orientation: largest magnitude entry per left singular vector positive
    for axis_idx in range(n_comp):
        max_r = int(np.argmax(np.abs(U[:, axis_idx])))
        if U[max_r, axis_idx] < 0.0:
            U[:, axis_idx] = -U[:, axis_idx]
            V[:, axis_idx] = -V[:, axis_idx]

    inertias = s ** 2
    tot_inertia = float(np.sum(inertias))
    if tot_inertia <= 0:
        raise ValidationError("Total inertia is zero (rows and columns are perfectly independent with identical profiles).")

    chi2_stat = total * tot_inertia
    df = (I - 1) * (J - 1)
    p_val = float(stats.chi2.sf(chi2_stat, df))

    row_coords = dr_inv_half[:, None] * U * s[None, :]
    col_coords = dc_inv_half[:, None] * V * s[None, :]

    # Row and column inertias
    row_tot_in = np.sum(row_coords ** 2, axis=1) * r_mass
    col_tot_in = np.sum(col_coords ** 2, axis=1) * c_mass

    comp_table = []
    cum = 0.0
    for k_i in range(n_comp):
        prop = float(inertias[k_i] / tot_inertia)
        cum += prop
        comp_table.append(
            {
                "axis": f"Axis {k_i + 1}",
                "singular_value": float(s[k_i]),
                "inertia": float(inertias[k_i]),
                "chi_square": float(total * inertias[k_i]),
                "proportion": prop,
                "cumulative": cum,
            }
        )

    row_profiles = []
    for i, rk in enumerate(row_cats):
        qlt = float(np.sum(row_coords[i, : min(2, n_comp)] ** 2) * r_mass[i] / row_tot_in[i]) if row_tot_in[i] > 0 else 0.0
        row_profiles.append(
            {
                "label": rk,
                "mass": float(r_mass[i]),
                "quality": qlt,
                "inertia": float(row_tot_in[i]),
                "coord1": float(row_coords[i, 0]),
                "coord2": float(row_coords[i, 1]) if n_comp >= 2 else 0.0,
            }
        )

    col_profiles = []
    for j, ck in enumerate(col_cats):
        qlt = float(np.sum(col_coords[j, : min(2, n_comp)] ** 2) * c_mass[j] / col_tot_in[j]) if col_tot_in[j] > 0 else 0.0
        col_profiles.append(
            {
                "label": ck,
                "mass": float(c_mass[j]),
                "quality": qlt,
                "inertia": float(col_tot_in[j]),
                "coord1": float(col_coords[j, 0]),
                "coord2": float(col_coords[j, 1]) if n_comp >= 2 else 0.0,
            }
        )

    return {
        "test": "Simple Correspondence Analysis",
        "rows_name": rows_name,
        "cols_name": cols_name,
        "total_count": total,
        "n_missing": n_missing,
        "total_inertia": tot_inertia,
        "chi_square": chi2_stat,
        "df": df,
        "p_value": p_val,
        "inertia_table": comp_table,
        "row_profiles": row_profiles,
        "col_profiles": col_profiles,
    }


# ---------------------------------------------------------------------------
# 6. HIERARCHICAL VARIABLE CLUSTERING (1 - |r| or 1 - r)
# ---------------------------------------------------------------------------


def variable_clustering(
    columns: Sequence[Sequence[Any]],
    labels: Sequence[str],
    distance: Literal["abs_corr", "corr"] = "abs_corr",
    linkage_method: Literal["average", "complete", "single", "ward"] = "average",
    n_clusters: int = 2,
) -> dict[str, Any]:
    """Minitab Stat > Multivariate > Cluster Variables using correlation distance & linkage."""
    mat, _, n_missing = _clean_multivariate_with_optional_group(columns, labels)
    n, p = mat.shape
    if n < 3:
        raise ValidationError("Variable Clustering requires at least 3 complete rows.")
    if not (1 <= n_clusters <= p):
        raise ValidationError(f"Number of clusters must be between 1 and {p} (number of variables).")

    corr = np.corrcoef(mat, rowvar=False)
    corr = np.clip(corr, -1.0, 1.0)
    if distance == "abs_corr":
        dist_mat = 1.0 - np.abs(corr)
        dist_label = "Absolute Correlation (1 - |r|)"
    else:
        dist_mat = 1.0 - corr
        dist_label = "Correlation (1 - r)"
    np.fill_diagonal(dist_mat, 0.0)
    dist_mat = np.maximum(0.0, 0.5 * (dist_mat + dist_mat.T))

    from scipy.cluster.hierarchy import dendrogram, fcluster, linkage
    from scipy.spatial.distance import squareform

    condensed = squareform(dist_mat)
    Z = linkage(condensed, method=linkage_method)
    assignments = fcluster(Z, t=n_clusters, criterion="maxclust")
    ddata = dendrogram(Z, labels=list(labels), no_plot=True)

    # Amalgamation steps
    steps = []
    # Track cluster membership size & representative min label
    for step_idx, row in enumerate(Z, start=1):
        c1, c2, dist_val, cnt = int(row[0]), int(row[1]), float(row[2]), int(row[3])
        if distance == "abs_corr":
            sim_pct = 100.0 * (1.0 - dist_val)
        else:
            sim_pct = 50.0 * (2.0 - dist_val)  # Minitab correlation similarity: 100*(1 - d/2) = 50*(1+r)
        steps.append(
            {
                "step": step_idx,
                "cluster1": labels[c1] if c1 < p else f"Cluster {c1 - p + 1}*",
                "cluster2": labels[c2] if c2 < p else f"Cluster {c2 - p + 1}*",
                "distance": dist_val,
                "similarity_pct": max(0.0, min(100.0, sim_pct)),
                "n_vars_joined": cnt,
            }
        )

    var_rows = [
        {"variable": labels[i], "cluster": int(assignments[i])}
        for i in range(p)
    ]

    return {
        "test": "Hierarchical Variable Clustering",
        "n": n,
        "n_missing": n_missing,
        "p_variables": p,
        "distance": dist_label,
        "linkage": linkage_method.title(),
        "n_clusters": n_clusters,
        "variables": var_rows,
        "amalgamation_steps": steps,
        "dendrogram": {
            "ivl": ddata["ivl"],
            "icoord": ddata["icoord"],
            "dcoord": ddata["dcoord"],
        },
    }
