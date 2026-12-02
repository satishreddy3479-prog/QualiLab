"""Mixture Designs (Simplex Lattice / Centroid, Scheffe Analysis) & Constrained D-Optimal DOE."""

from __future__ import annotations

import itertools
import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import ValidationError, is_missing
from stat_engine.data_calc.rng_state import get_rng


# ---------------------------------------------------------------------------
# 1. MIXTURE DESIGN CREATION (SIMPLEX LATTICE & SIMPLEX CENTROID)
# ---------------------------------------------------------------------------


def _compositions(q: int, degree: int) -> list[tuple[int, ...]]:
    """All non-negative integer tuples of length q summing to degree."""
    if q == 1:
        return [(degree,)]
    out: list[tuple[int, ...]] = []
    for k in range(degree, -1, -1):
        for tail in _compositions(q - 1, degree - k):
            out.append((k, *tail))
    return out


def create_mixture_design(
    component_names: Sequence[str],
    design_kind: Literal["simplex-lattice", "simplex-centroid"] = "simplex-centroid",
    lattice_degree: int = 2,
    total_amount: float = 1.0,
    replicates: int = 1,
    augment_axial: bool = False,
    center_points: int = 0,
    randomize: bool = False,
    seed: int | None = None,
) -> dict[str, Any]:
    """Create a Minitab Simplex Lattice or Simplex Centroid Mixture Design worksheet."""
    q = len(component_names)
    if q < 2 or q > 8:
        raise ValidationError("Mixture design supports 2 to 8 components.")
    if total_amount <= 0.0 or not math.isfinite(total_amount):
        raise ValidationError("Mixture total amount must be > 0.")
    if replicates < 1 or center_points < 0:
        raise ValidationError("Replicates must be >= 1 and center_points >= 0.")

    base_points: list[tuple[int, list[float]]] = []  # (pt_type, fractions)
    if design_kind == "simplex-lattice":
        if not (1 <= lattice_degree <= 4):
            raise ValidationError("Simplex Lattice degree must be between 1 and 4.")
        for tup in _compositions(q, lattice_degree):
            nz = sum(1 for v in tup if v > 0)
            pt_t = 0 if nz == q else nz
            base_points.append((pt_t, [v / lattice_degree for v in tup]))
    elif design_kind == "simplex-centroid":
        for r in range(1, q + 1):
            for combo in itertools.combinations(range(q), r):
                fracs = [0.0] * q
                for idx in combo:
                    fracs[idx] = 1.0 / r
                pt_t = 0 if r == q else r
                base_points.append((pt_t, fracs))
    else:
        raise ValidationError(f"Unsupported mixture design kind '{design_kind}'.")

    if augment_axial and q >= 3:
        # Minitab axial check blends: 0.5*(vertex + centroid) -> (q+1)/(2q) for i, 1/(2q) for j != i
        for i in range(q):
            fracs = [1.0 / (2.0 * q)] * q
            fracs[i] = (q + 1.0) / (2.0 * q)
            base_points.append((-1, fracs))

    all_points: list[tuple[int, list[float]]] = []
    for _ in range(replicates):
        all_points.extend([(pt, list(fr)) for pt, fr in base_points])
    for _ in range(center_points):
        all_points.append((0, [1.0 / q] * q))

    n_runs = len(all_points)
    order_idx = list(range(n_runs))
    if randomize:
        rng = get_rng(seed)
        rng.shuffle(order_idx)

    std_out = [idx + 1 for idx in order_idx]
    run_out = list(range(1, n_runs + 1))
    pt_types = [all_points[idx][0] for idx in order_idx]
    comp_cols: dict[str, list[float]] = {name: [] for name in component_names}
    for idx in order_idx:
        fracs = all_points[idx][1]
        for j, name in enumerate(component_names):
            comp_cols[name].append(round(fracs[j] * total_amount, 6))

    columns = [
        {"name": "StdOrder", "type": "numeric", "values": std_out},
        {"name": "RunOrder", "type": "numeric", "values": run_out},
        {"name": "PtType", "type": "numeric", "values": pt_types},
    ] + [{"name": name, "type": "numeric", "values": comp_cols[name]} for name in component_names]

    label = (
        f"Simplex Lattice (deg={lattice_degree})"
        if design_kind == "simplex-lattice"
        else "Simplex Centroid"
    )
    return {
        "design_type": f"Mixture {label}",
        "q_components": q,
        "total_amount": total_amount,
        "n_runs": n_runs,
        "columns": columns,
    }


# ---------------------------------------------------------------------------
# 2. SCHEFFE CANONICAL POLYNOMIAL MIXTURE REGRESSION & OPTIMIZER
# ---------------------------------------------------------------------------


def _scheffe_row(
    x: np.ndarray,
    model: Literal["linear", "quadratic", "special-cubic", "full-cubic"],
) -> np.ndarray:
    q = x.size
    feats: list[float] = list(x)
    if model in ("quadratic", "special-cubic", "full-cubic"):
        for i in range(q):
            for j in range(i + 1, q):
                feats.append(float(x[i] * x[j]))
    if model in ("special-cubic", "full-cubic"):
        for i in range(q):
            for j in range(i + 1, q):
                for k in range(j + 1, q):
                    feats.append(float(x[i] * x[j] * x[k]))
    if model == "full-cubic":
        for i in range(q):
            for j in range(i + 1, q):
                feats.append(float(x[i] * x[j] * (x[i] - x[j])))
    return np.asarray(feats, dtype=np.float64)


def _scheffe_terms(
    names: Sequence[str],
    model: Literal["linear", "quadratic", "special-cubic", "full-cubic"],
) -> list[tuple[str, str]]:
    """Return list of (term_name, order_group)."""
    q = len(names)
    terms: list[tuple[str, str]] = [(nm, "Linear") for nm in names]
    if model in ("quadratic", "special-cubic", "full-cubic"):
        for i in range(q):
            for j in range(i + 1, q):
                terms.append((f"{names[i]}*{names[j]}", "Quadratic"))
    if model in ("special-cubic", "full-cubic"):
        for i in range(q):
            for j in range(i + 1, q):
                for k in range(j + 1, q):
                    terms.append((f"{names[i]}*{names[j]}*{names[k]}", "Special Cubic"))
    if model == "full-cubic":
        for i in range(q):
            for j in range(i + 1, q):
                terms.append((f"{names[i]}*{names[j]}*({names[i]}-{names[j]})", "Full Cubic"))
    return terms


def analyze_mixture_design(
    response: Sequence[Any],
    components: Sequence[Sequence[Any]],
    component_names: Sequence[str],
    response_name: str = "Response",
    model: Literal["linear", "quadratic", "special-cubic", "full-cubic"] = "quadratic",
    optimize_goal: Literal["none", "maximize", "minimize", "target"] = "maximize",
    optimize_target: float | None = None,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Analyze a Mixture DOE using Scheffe canonical polynomial regression (no intercept)."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence level must be in [0.50, 1.0).")
    q = len(components)
    if q < 2 or len(component_names) != q:
        raise ValidationError("Mixture analysis requires at least 2 component columns.")
    n_raw = len(response)
    if any(len(c) != n_raw for c in components):
        raise ValidationError("Response and all component columns must have equal row count.")

    y_list: list[float] = []
    x_rows: list[list[float]] = []
    valid_indices: list[int] = []
    n_missing = 0
    for r in range(n_raw):
        ry = response[r]
        rxs = [c[r] for c in components]
        if is_missing(ry) or any(is_missing(v) for v in rxs):
            n_missing += 1
            continue
        try:
            yf = float(ry)
            xrow = [float(v) for v in rxs]
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Row {r + 1} contains non-numeric entry.") from exc
        if not math.isfinite(yf) or not all(math.isfinite(v) for v in xrow):
            raise ValidationError(f"Row {r + 1} contains non-finite value.")
        if any(v < -1e-9 for v in xrow):
            raise ValidationError(f"Row {r + 1}: mixture component proportions cannot be negative.")
        y_list.append(yf)
        x_rows.append([max(0.0, v) for v in xrow])
        valid_indices.append(r)

    n = len(y_list)
    if n < q + 1:
        raise ValidationError(f"Insufficient complete runs (n={n}) for {q} mixture components.")

    X_comp = np.asarray(x_rows, dtype=np.float64)
    row_sums = np.sum(X_comp, axis=1)
    total_amt = float(np.median(row_sums))
    if total_amt <= 0.0:
        raise ValidationError("Mixture component sum must be > 0.")
    if np.any(np.abs(row_sums - total_amt) > max(1e-3, 1e-3 * total_amt)):
        raise ValidationError(
            f"All mixture rows must sum to the same total ({total_amt:g}); "
            f"observed sums span [{float(np.min(row_sums)):g}, {float(np.max(row_sums)):g}]."
        )
    # Normalize to exact pseudo-proportions [0, 1] for numerically clean Scheffe polynomial
    X_prop = X_comp / row_sums[:, None]
    y = np.asarray(y_list, dtype=np.float64)
    if float(np.ptp(y)) == 0.0:
        raise ValidationError(f"Response '{response_name}' has zero variance.")

    terms = _scheffe_terms(component_names, model)
    p = len(terms)
    if n <= p:
        raise ValidationError(
            f"Mixture '{model}' model has {p} terms requiring > {p} runs; found {n}."
        )

    X_des = np.vstack([_scheffe_row(X_prop[i], model) for i in range(n)])
    if np.linalg.matrix_rank(X_des) < p:
        raise ValidationError(
            f"Design matrix is rank-deficient for '{model}' Scheffe model (add axial/blend points or use simpler model)."
        )

    xtx_inv = np.linalg.inv(X_des.T @ X_des)
    beta = xtx_inv @ (X_des.T @ y)
    y_hat = X_des @ beta
    resid = y - y_hat

    df_err = n - p
    ss_err = float(np.sum(resid ** 2))
    ms_err = ss_err / df_err
    s_val = math.sqrt(ms_err)

    ss_tot = float(np.sum((y - np.mean(y)) ** 2))
    ss_reg = max(0.0, ss_tot - ss_err)
    df_reg = p - 1
    ms_reg = ss_reg / df_reg if df_reg > 0 else 0.0
    f_reg = ms_reg / ms_err if (ms_err > 0 and df_reg > 0) else None
    p_reg = float(stats.f.sf(f_reg, df_reg, df_err)) if f_reg is not None else None

    r_sq = (ss_reg / ss_tot) * 100.0 if ss_tot > 0 else 0.0
    r_sq_adj = (1.0 - (ms_err / (ss_tot / (n - 1)))) * 100.0 if ss_tot > 0 else 0.0

    # PRESS -> R-sq(pred)
    h = np.einsum("ij,jk,ik->i", X_des, xtx_inv, X_des)
    if np.any(1.0 - h <= 1e-12):
        r_sq_pred = None
    else:
        press = float(np.sum((resid / (1.0 - h)) ** 2))
        r_sq_pred = max(0.0, (1.0 - press / ss_tot) * 100.0) if ss_tot > 0 else 0.0

    # Coefficients table (linear terms test vs 0? Minitab omits t/P for pure Scheffe linear terms or tests vs mean; keep SE + t/P for interactions & SE for linear)
    se_vec = np.sqrt(np.maximum(np.diag(xtx_inv) * ms_err, 0.0))
    t_crit = float(stats.t.ppf(0.5 + confidence / 2.0, df_err))
    coef_rows = []
    for idx, (tname, grp) in enumerate(terms):
        b = float(beta[idx])
        se = float(se_vec[idx])
        t_v = b / se if (grp != "Linear" and se > 0) else None
        p_v = float(2.0 * stats.t.sf(abs(t_v), df_err)) if t_v is not None else None
        coef_rows.append(
            {
                "term": tname,
                "order": grp,
                "coef": b,
                "se_coef": se,
                "ci_low": float(b - t_crit * se),
                "ci_high": float(b + t_crit * se),
                "t_value": t_v,
                "p_value": p_v,
            }
        )

    if s_val > 0.0:
        std_res = np.where(1.0 - h > 1e-12, resid / (s_val * np.sqrt(np.maximum(1.0 - h, 1e-12))), 0.0)
    else:
        std_res = np.zeros_like(resid)
    raw_fitted: list[float | None] = [None] * n_raw
    raw_residuals: list[float | None] = [None] * n_raw
    raw_std_residuals: list[float | None] = [None] * n_raw
    for i, orig_idx in enumerate(valid_indices):
        raw_fitted[orig_idx] = float(y_hat[i])
        raw_residuals[orig_idx] = float(resid[i])
        raw_std_residuals[orig_idx] = float(std_res[i])

    # Sequential ANOVA breakdown by order group (Linear, Quadratic, Special Cubic, Full Cubic)
    anova_table: list[dict[str, Any]] = [
        {"source": "Regression", "df": df_reg, "ss": ss_reg, "ms": ms_reg, "f_value": f_reg, "p_value": p_reg}
    ]
    prev_ss = 0.0
    prev_cols = 0
    for grp_name, sub_model in (
        ("Linear", "linear"),
        ("Quadratic", "quadratic"),
        ("Special Cubic", "special-cubic"),
        ("Full Cubic", "full-cubic"),
    ):
        cols_in_sub = [i for i, (_, g) in enumerate(terms) if g == grp_name]
        if not cols_in_sub:
            continue
        end_c = max(cols_in_sub) + 1
        X_sub = X_des[:, :end_c]
        b_sub, *_ = np.linalg.lstsq(X_sub, y, rcond=None)
        sse_sub = float(np.sum((y - X_sub @ b_sub) ** 2))
        ss_reg_sub = max(0.0, ss_tot - sse_sub)
        seq_ss = max(0.0, ss_reg_sub - prev_ss)
        seq_df = (end_c - 1) if prev_cols == 0 else (end_c - prev_cols)
        if seq_df > 0:
            seq_ms = seq_ss / seq_df
            f_seq = seq_ms / ms_err if ms_err > 0 else None
            p_seq = float(stats.f.sf(f_seq, seq_df, df_err)) if f_seq is not None else None
            anova_table.append(
                {"source": f"  {grp_name}", "df": seq_df, "ss": seq_ss, "ms": seq_ms, "f_value": f_seq, "p_value": p_seq}
            )
        prev_ss = ss_reg_sub
        prev_cols = end_c

    anova_table.append({"source": "Residual Error", "df": df_err, "ss": ss_err, "ms": ms_err, "f_value": None, "p_value": None})
    anova_table.append({"source": "Total", "df": n - 1, "ss": ss_tot, "ms": None, "f_value": None, "p_value": None})

    # Simplex Response Optimizer
    optimizer = None
    if optimize_goal != "none":
        if optimize_goal == "target" and optimize_target is None:
            raise ValidationError("Provide target value when optimize_goal is 'target'.")

        def _pred(x_p: np.ndarray) -> float:
            return float(_scheffe_row(x_p, model) @ beta)

        def _obj(x_p: np.ndarray) -> float:
            val = _pred(x_p)
            if optimize_goal == "maximize":
                return -val
            if optimize_goal == "minimize":
                return val
            return (val - float(optimize_target)) ** 2

        cons = {"type": "eq", "fun": lambda x_p: np.sum(x_p) - 1.0}
        bnds = [(0.0, 1.0)] * q
        from scipy import optimize

        starts = [np.full(q, 1.0 / q)]
        for v_i in range(q):
            e = np.zeros(q, dtype=np.float64)
            e[v_i] = 1.0
            starts.append(e)
        best_start = min(starts + list(X_prop), key=_obj)
        best_cand = best_start
        best_val = _obj(best_start)
        for x0 in (np.full(q, 1.0 / q), best_start):
            res_opt = optimize.minimize(_obj, x0, method="SLSQP", bounds=bnds, constraints=cons)
            cand = np.maximum(0.0, res_opt.x)
            s_c = float(np.sum(cand))
            if s_c > 0:
                cand = cand / s_c
                val = _obj(cand)
                if val < best_val:
                    best_val = val
                    best_cand = cand
        optimizer = {
            "goal": optimize_goal,
            "optimal_blend": {component_names[i]: float(best_cand[i] * total_amt) for i in range(q)},
            "predicted_response": _pred(best_cand),
        }

    return {
        "model": f"Mixture Design Analysis (Scheffe {model.title()})",
        "response": response_name,
        "components": list(component_names),
        "total_amount": total_amt,
        "n": n,
        "n_missing": n_missing,
        "confidence": confidence,
        "model_summary": {"s": s_val, "r_sq": r_sq, "r_sq_adj": r_sq_adj, "r_sq_pred": r_sq_pred},
        "anova_table": anova_table,
        "coefficients": coef_rows,
        "optimizer": optimizer,
        "diagnostics": {
            "fitted": y_hat.tolist(),
            "residuals": resid.tolist(),
            "std_residuals": std_res.tolist(),
            "raw_fitted": raw_fitted,
            "raw_residuals": raw_residuals,
            "raw_std_residuals": raw_std_residuals,
        },
    }


# ---------------------------------------------------------------------------
# 3. CONSTRAINED D-OPTIMAL DOE (FEDOROV / COORDINATE EXCHANGE)
# ---------------------------------------------------------------------------


def _design_row(x_coded: np.ndarray, model: Literal["linear", "interactions", "quadratic"]) -> np.ndarray:
    k = x_coded.size
    feats: list[float] = [1.0] + list(x_coded)
    if model in ("interactions", "quadratic"):
        for i in range(k):
            for j in range(i + 1, k):
                feats.append(float(x_coded[i] * x_coded[j]))
    if model == "quadratic":
        for i in range(k):
            feats.append(float(x_coded[i] ** 2))
    return np.asarray(feats, dtype=np.float64)


def create_optimal_doe(
    factor_names: Sequence[str],
    lows: Sequence[float],
    highs: Sequence[float],
    n_runs: int,
    model: Literal["linear", "interactions", "quadratic"] = "interactions",
    constraints: Sequence[dict[str, Any]] = (),
    seed: int | None = 42,
) -> dict[str, Any]:
    """Generate a Constrained D-Optimal Design using Fedorov's exact exchange algorithm."""
    k = len(factor_names)
    if k < 2 or k > 6:
        raise ValidationError("Constrained D-Optimal DOE supports 2 to 6 continuous factors.")
    if len(lows) != k or len(highs) != k:
        raise ValidationError("Factor bounds lows and highs must match factor_names length.")
    for nm, lo, hi in zip(factor_names, lows, highs):
        if hi <= lo:
            raise ValidationError(f"Factor '{nm}': high ({hi}) must be > low ({lo}).")

    # Validate linear constraints: each has coefs (len k), sense ('<=' or '>='), rhs (float)
    parsed_cons: list[tuple[np.ndarray, str, float]] = []
    for idx, c in enumerate(constraints):
        coefs = c.get("coefs")
        sense = str(c.get("sense", "<=")).strip()
        rhs = c.get("rhs")
        if not isinstance(coefs, (list, tuple)) or len(coefs) != k:
            raise ValidationError(f"Constraint {idx + 1} must provide {k} factor coefficients.")
        if sense not in ("<=", ">="):
            raise ValidationError(f"Constraint {idx + 1} sense must be '<=' or '>='.")
        parsed_cons.append((np.asarray([float(v) for v in coefs], dtype=np.float64), sense, float(rhs)))

    # Model parameter count p
    p = 1 + k
    if model in ("interactions", "quadratic"):
        p += (k * (k - 1)) // 2
    if model == "quadratic":
        p += k
    if n_runs < p:
        raise ValidationError(f"D-Optimal design requires n_runs >= {p} model parameters (requested {n_runs}).")

    # Build candidate grid in coded [-1, +1] (levels per factor based on k and model)
    n_levels = 5 if (model == "quadratic" and k <= 3) else (3 if k <= 4 else 2)
    if model == "quadratic" and n_levels < 3:
        n_levels = 3
    grid_1d = np.linspace(-1.0, 1.0, n_levels)
    all_coded = np.array(list(itertools.product(*([grid_1d] * k))), dtype=np.float64)

    if seed is not None:
        rng = get_rng(seed)
        rng_cand = get_rng(seed + 101)
    else:
        parent_rng = get_rng(None)
        rng, rng_cand = parent_rng.spawn(2)

    # Also add denser random interior/boundary feasible candidates when linear constraints exist
    if parsed_cons:
        extra_c = rng_cand.uniform(-1.0, 1.0, size=(1500, k))
        all_coded = np.vstack([all_coded, extra_c])

    # Map coded -> actual and filter strictly by constraints
    lows_arr = np.asarray(lows, dtype=np.float64)
    highs_arr = np.asarray(highs, dtype=np.float64)
    mids = 0.5 * (lows_arr + highs_arr)
    halfs = 0.5 * (highs_arr - lows_arr)

    all_actual = mids + all_coded * halfs
    feasible_mask = np.ones(all_actual.shape[0], dtype=bool)
    for a_vec, sense, rhs in parsed_cons:
        lhs = all_actual @ a_vec
        if sense == "<=":
            feasible_mask &= lhs <= rhs + 1e-9
        else:
            feasible_mask &= lhs >= rhs - 1e-9

    cand_coded = all_coded[feasible_mask]
    cand_actual = all_actual[feasible_mask]
    n_cand = int(cand_coded.shape[0])
    if n_cand < p:
        raise ValidationError(
            f"Feasible constrained design region contains only {n_cand} candidate points (< {p} model parameters). Relax constraints."
        )

    F_cand = np.vstack([_design_row(cand_coded[i], model) for i in range(n_cand)])

    # Fedorov's Algorithm with multi-start greedy + exact exchange maximizing log det(X^T X)
    best_idx: np.ndarray | None = None
    best_logdet = -1e18

    for start_try in range(4):
        if start_try == 0:
            # Sequential greedy D-optimal construction from zero+ridge
            chosen: list[int] = []
            M = 1e-6 * np.eye(p)
            for _ in range(n_runs):
                M_inv = np.linalg.inv(M)
                # Prediction variance d(x) = f(x)^T M^{-1} f(x)
                d_vals = np.einsum("ij,jk,ik->i", F_cand, M_inv, F_cand)
                best_c = int(np.argmax(d_vals))
                chosen.append(best_c)
                f_c = F_cand[best_c]
                M = M + np.outer(f_c, f_c)
            curr_idx = np.array(chosen, dtype=int)
        else:
            curr_idx = rng.choice(n_cand, size=n_runs, replace=(n_cand < n_runs))

        # Fedorov exchange refinement
        X_cur = F_cand[curr_idx]
        M = X_cur.T @ X_cur
        sign, cur_ld = np.linalg.slogdet(M + 1e-10 * np.eye(p))
        for _it in range(40):
            improved = False
            try:
                M_inv = np.linalg.inv(M + 1e-10 * np.eye(p))
            except np.linalg.LinAlgError:
                break
            d_cand = np.einsum("ij,jk,ik->i", F_cand, M_inv, F_cand)
            d_cur = np.einsum("ij,jk,ik->i", X_cur, M_inv, X_cur)
            # Vectorized Fedorov delta for swapping row i with candidate j:
            # Delta(i, j) = (1 + d_cand[j])*(1 - d_cur[i]) + (f_cur_i^T M^{-1} f_cand_j)^2
            cross = X_cur @ M_inv @ F_cand.T  # shape (n_runs, n_cand)
            delta_mat = np.outer(1.0 - d_cur, 1.0 + d_cand) + (cross ** 2)
            i_best, j_best = np.unravel_index(int(np.argmax(delta_mat)), delta_mat.shape)
            if float(delta_mat[i_best, j_best]) > 1.0 + 1e-7:
                old_row = F_cand[curr_idx[i_best]]
                new_row = F_cand[j_best]
                M = M - np.outer(old_row, old_row) + np.outer(new_row, new_row)
                curr_idx[i_best] = j_best
                X_cur = F_cand[curr_idx]
                improved = True
            if not improved:
                break

        sign_f, final_ld = np.linalg.slogdet(X_cur.T @ X_cur)
        if sign_f > 0 and final_ld > best_logdet:
            best_logdet = float(final_ld)
            best_idx = curr_idx.copy()

    if best_idx is None or best_logdet < -50.0:
        raise ValidationError("Could not find a non-singular constrained D-Optimal design; increase runs or relax constraints.")

    X_opt = F_cand[best_idx]
    M_opt = X_opt.T @ X_opt
    M_inv_opt = np.linalg.inv(M_opt)
    d_all = np.einsum("ij,jk,ik->i", F_cand, M_inv_opt, F_cand)
    max_pred_var = float(np.max(d_all))
    g_efficiency = (100.0 * p) / (n_runs * max_pred_var) if max_pred_var > 0 else 0.0
    a_efficiency = (100.0 * p) / (n_runs * float(np.trace(M_inv_opt)))
    d_criterion = math.exp(best_logdet / p)

    selected_actual = cand_actual[best_idx]
    columns = [
        {"name": "StdOrder", "type": "numeric", "values": list(range(1, n_runs + 1))},
        {"name": "RunOrder", "type": "numeric", "values": list(range(1, n_runs + 1))},
    ] + [
        {"name": factor_names[j], "type": "numeric", "values": [round(float(selected_actual[r, j]), 5) for r in range(n_runs)]}
        for j in range(k)
    ]

    return {
        "design_type": f"Constrained D-Optimal ({model.title()})",
        "n_runs": n_runs,
        "n_parameters": p,
        "n_candidates": n_cand,
        "log_det_xtx": best_logdet,
        "d_criterion": d_criterion,
        "g_efficiency_pct": min(100.0, g_efficiency),
        "a_efficiency_pct": min(100.0, a_efficiency),
        "max_prediction_variance": max_pred_var,
        "condition_number": float(np.linalg.cond(X_opt)),
        "columns": columns,
    }
