"""DOE Generators (2-Level Factorial/Fractional, CCD, Box-Behnken), Analysis, & Optimizer.

Follows Box-Hunter-Hunter / Montgomery / Minitab coded design conventions.
"""

from __future__ import annotations

import itertools
import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import ValidationError, is_missing
from stat_engine.data_calc.rng_state import get_rng

# Standard minimum-aberration Box-Hunter-Hunter generators keyed by (k_factors, p_fraction)
# Base factors are A=0, B=1, ...; tuples give factor indices multiplied to form generated col
FRACTIONAL_GENERATORS: dict[tuple[int, int], tuple[int, dict[int, tuple[int, ...]]]] = {
    (3, 1): (3, {2: (0, 1)}),  # C = AB (Res III)
    (4, 1): (4, {3: (0, 1, 2)}),  # D = ABC (Res IV)
    (5, 1): (5, {4: (0, 1, 2, 3)}),  # E = ABCD (Res V)
    (5, 2): (3, {3: (0, 1), 4: (0, 2)}),  # D = AB, E = AC (Res III)
    (6, 1): (6, {5: (0, 1, 2, 3, 4)}),  # F = ABCDE (Res VI)
    (6, 2): (4, {4: (0, 1, 2), 5: (1, 2, 3)}),  # E = ABC, F = BCD (Res IV)
    (6, 3): (3, {3: (0, 1), 4: (0, 2), 5: (1, 2)}),  # D=AB, E=AC, F=BC (Res III)
    (7, 3): (4, {4: (0, 1, 2), 5: (1, 2, 3), 6: (0, 2, 3)}),  # E=ABC, F=BCD, G=ACD (Res IV)
    (7, 4): (3, {3: (0, 1), 4: (0, 2), 5: (1, 2), 6: (0, 1, 2)}),  # 2^(7-4) Res III
}


def create_factorial_design(
    factor_names: Sequence[str],
    lows: Sequence[float],
    highs: Sequence[float],
    fraction_p: int = 0,
    replicates: int = 1,
    center_points: int = 0,
    randomize: bool = False,
    seed: int | None = None,
) -> dict[str, Any]:
    """Create a 2-level full or fractional factorial worksheet."""
    k = len(factor_names)
    if k < 2 or k > 7:
        raise ValidationError("2-level factorial design supports 2 to 7 factors.")
    if len(lows) != k or len(highs) != k:
        raise ValidationError("lows and highs must match factor_names length.")
    for name, lo, hi in zip(factor_names, lows, highs):
        if hi <= lo:
            raise ValidationError(f"Factor '{name}': high ({hi}) must be > low ({lo}).")
    if replicates < 1 or center_points < 0:
        raise ValidationError("Replicates must be >= 1 and center_points >= 0.")

    if fraction_p == 0:
        base_k = k
        gen_map: dict[int, tuple[int, ...]] = {}
        resolution = None
    else:
        if (k, fraction_p) not in FRACTIONAL_GENERATORS:
            raise ValidationError(
                f"No standard 2^({k}-{fraction_p}) fractional design configured."
            )
        resolution, gen_map = FRACTIONAL_GENERATORS[(k, fraction_p)]
        base_k = k - fraction_p

    # Standard Yates order (-1/+1)
    base_rows = []
    for run in range(2**base_k):
        row = [1.0 if ((run >> b) & 1) else -1.0 for b in range(base_k)]
        full_row = list(row)
        for gen_idx in range(base_k, k):
            prod = 1.0
            for src in gen_map[gen_idx]:
                prod *= row[src]
            full_row.append(prod)
        base_rows.append(full_row)

    coded_runs: list[list[float]] = []
    for _rep in range(replicates):
        coded_runs.extend([list(r) for r in base_rows])
    for _cp in range(center_points):
        coded_runs.append([0.0] * k)

    n_runs = len(coded_runs)
    std_order = list(range(1, n_runs + 1))
    order_idx = list(range(n_runs))
    if randomize:
        rng = get_rng(seed)
        rng.shuffle(order_idx)

    actual_cols: dict[str, list[float]] = {name: [] for name in factor_names}
    run_order = list(range(1, n_runs + 1))
    std_out = []
    pt_type = []

    for idx in order_idx:
        std_out.append(std_order[idx])
        c_row = coded_runs[idx]
        pt_type.append(0 if all(v == 0.0 for v in c_row) else 1)
        for j, name in enumerate(factor_names):
            lo, hi = float(lows[j]), float(highs[j])
            mid = 0.5 * (lo + hi)
            half = 0.5 * (hi - lo)
            actual_cols[name].append(mid + half * c_row[j])

    letters = "ABCDEFG"
    generators = [
        f"{letters[g]} = {''.join(letters[s] for s in srcs)}"
        for g, srcs in sorted(gen_map.items())
    ]

    return {
        "design_type": f"2^{k}" if fraction_p == 0 else f"2^({k}-{fraction_p})",
        "resolution": resolution,
        "generators": generators,
        "n_runs": n_runs,
        "columns": [
            {"name": "StdOrder", "type": "numeric", "values": std_out},
            {"name": "RunOrder", "type": "numeric", "values": run_order},
            {"name": "PtType", "type": "numeric", "values": pt_type},
            *[
                {"name": name, "type": "numeric", "values": actual_cols[name]}
                for name in factor_names
            ],
        ],
    }


def create_rsm_design(
    design_kind: Literal["CCD", "Box-Behnken"],
    factor_names: Sequence[str],
    lows: Sequence[float],
    highs: Sequence[float],
    alpha_mode: Literal["rotatable", "face-centered"] = "rotatable",
    center_points: int = 4,
    randomize: bool = False,
    seed: int | None = None,
) -> dict[str, Any]:
    """Create a Central Composite Design (CCD) or Box-Behnken Design (BBD)."""
    k = len(factor_names)
    if design_kind == "CCD" and not (2 <= k <= 5):
        raise ValidationError("CCD supports 2 to 5 factors.")
    if design_kind == "Box-Behnken" and not (3 <= k <= 5):
        raise ValidationError("Box-Behnken design supports 3 to 5 factors.")
    for name, lo, hi in zip(factor_names, lows, highs):
        if hi <= lo:
            raise ValidationError(f"Factor '{name}': high must be > low.")
    if center_points < 1:
        raise ValidationError("RSM design requires at least 1 center point.")

    coded_runs: list[list[float]] = []
    pt_types: list[int] = []

    if design_kind == "CCD":
        # 1. Cube points (PtType = 1)
        for run in range(2**k):
            coded_runs.append([1.0 if ((run >> b) & 1) else -1.0 for b in range(k)])
            pt_types.append(1)
        # 2. Axial / Star points (PtType = -1)
        alpha = 1.0 if alpha_mode == "face-centered" else (2.0**k) ** 0.25
        for j in range(k):
            for sign in (-1.0, 1.0):
                row = [0.0] * k
                row[j] = sign * alpha
                coded_runs.append(row)
                pt_types.append(-1)
    else:
        # Box-Behnken: all pairs of factors at +/-1, others at 0
        for i in range(k):
            for j in range(i + 1, k):
                for si in (-1.0, 1.0):
                    for sj in (-1.0, 1.0):
                        row = [0.0] * k
                        row[i] = si
                        row[j] = sj
                        coded_runs.append(row)
                        pt_types.append(2)

    for _ in range(center_points):
        coded_runs.append([0.0] * k)
        pt_types.append(0)

    n_runs = len(coded_runs)
    order_idx = list(range(n_runs))
    if randomize:
        get_rng(seed).shuffle(order_idx)

    actual_cols: dict[str, list[float]] = {name: [] for name in factor_names}
    std_out = []
    pt_out = []
    for idx in order_idx:
        std_out.append(idx + 1)
        pt_out.append(pt_types[idx])
        for j, name in enumerate(factor_names):
            lo, hi = float(lows[j]), float(highs[j])
            mid = 0.5 * (lo + hi)
            half = 0.5 * (hi - lo)
            actual_cols[name].append(round(mid + half * coded_runs[idx][j], 8))

    return {
        "design_type": design_kind,
        "n_runs": n_runs,
        "columns": [
            {"name": "StdOrder", "type": "numeric", "values": std_out},
            {"name": "RunOrder", "type": "numeric", "values": list(range(1, n_runs + 1))},
            {"name": "PtType", "type": "numeric", "values": pt_out},
            *[
                {"name": name, "type": "numeric", "values": actual_cols[name]}
                for name in factor_names
            ],
        ],
    }


def analyze_doe_design(
    response: Sequence[Any],
    factors: Sequence[Sequence[Any]],
    response_name: str = "Response",
    factor_names: Sequence[str] | None = None,
    include_interactions: bool = True,
    include_squares: bool = False,
    include_3way: bool = False,
    stepwise_method: Literal["none", "stepwise", "forward", "backward"] = "none",
    alpha_enter: float = 0.15,
    alpha_remove: float = 0.15,
    alpha: float = 0.05,
    confidence: float = 0.95,
    optimize_goal: Literal["none", "maximize", "minimize", "target"] = "none",
    optimize_target: float | None = None,
) -> dict[str, Any]:
    """Analyze a DOE dataset in coded [-1, +1] units, compute effects/Pareto/ANOVA, and optimize."""
    k = len(factors)
    if k < 2:
        raise ValidationError("DOE analysis requires at least 2 factors.")
    if factor_names is None:
        factor_names = [f"F{i+1}" for i in range(k)]

    n_raw = len(response)
    if any(len(col) != n_raw for col in factors):
        raise ValidationError("All factor columns must match response length.")

    y_vals: list[float] = []
    x_rows: list[list[float]] = []
    n_missing = 0
    for r in range(n_raw):
        ry = response[r]
        rfs = [c[r] for c in factors]
        if is_missing(ry) or any(is_missing(v) for v in rfs):
            n_missing += 1
            continue
        try:
            yf = float(ry)
            row_f = [float(v) for v in rfs]
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Row {r+1} contains non-numeric value.") from exc
        y_vals.append(yf)
        x_rows.append(row_f)

    n = len(y_vals)
    if n < k + 2:
        raise ValidationError(f"Insufficient valid runs ({n}) for {k} factors.")

    y = np.asarray(y_vals, dtype=np.float64)
    x_raw = np.asarray(x_rows, dtype=np.float64)

    # Code each factor to [-1, +1] based on min/max observed levels
    mids = np.zeros(k, dtype=np.float64)
    halfs = np.zeros(k, dtype=np.float64)
    x_coded = np.zeros_like(x_raw)
    for j in range(k):
        lo, hi = float(np.min(x_raw[:, j])), float(np.max(x_raw[:, j]))
        if hi <= lo:
            raise ValidationError(f"Factor '{factor_names[j]}' has constant value {lo}.")
        mids[j] = 0.5 * (lo + hi)
        halfs[j] = 0.5 * (hi - lo)
        x_coded[:, j] = (x_raw[:, j] - mids[j]) / halfs[j]

    # Build coded model matrix
    term_names = ["Constant"]
    term_specs: list[tuple[str, tuple[int, ...]]] = [("const", ())]
    cols = [np.ones(n, dtype=np.float64)]

    for j in range(k):
        term_names.append(factor_names[j])
        term_specs.append(("linear", (j,)))
        cols.append(x_coded[:, j])

    if include_squares:
        for j in range(k):
            if np.unique(np.round(x_coded[:, j], 6)).size >= 3:
                term_names.append(f"{factor_names[j]}*{factor_names[j]}")
                term_specs.append(("square", (j,)))
                cols.append(x_coded[:, j] ** 2)

    if include_interactions:
        for i, j in itertools.combinations(range(k), 2):
            term_names.append(f"{factor_names[i]}*{factor_names[j]}")
            term_specs.append(("inter", (i, j)))
            cols.append(x_coded[:, i] * x_coded[:, j])

    if include_3way and k >= 3:
        for i, j, m in itertools.combinations(range(k), 3):
            term_names.append(f"{factor_names[i]}*{factor_names[j]}*{factor_names[m]}")
            term_specs.append(("inter3", (i, j, m)))
            cols.append(x_coded[:, i] * x_coded[:, j] * x_coded[:, m])

    stepwise_history: list[dict[str, Any]] = []
    if stepwise_method != "none" and len(cols) > 1:
        from stat_engine.regression.linear import _run_stepwise
        cand_cols = cols[1:]
        cand_names = term_names[1:]
        cand_specs = term_specs[1:]
        cand_parents: list[set[int]] = []
        # Map linear term index for each factor
        lin_idx_map = {spec[1][0]: idx for idx, spec in enumerate(cand_specs) if spec[0] == "linear"}
        for spec in cand_specs:
            if spec[0] == "linear":
                cand_parents.append(set())
            else:
                cand_parents.append({lin_idx_map[fi] for fi in spec[1] if fi in lin_idx_map})
        w_ones = np.ones(n, dtype=np.float64)
        active_idxs, stepwise_history = _run_stepwise(
            cand_cols,
            cand_names,
            cand_parents,
            y,
            w_ones,
            True,
            stepwise_method,
            alpha_enter,
            alpha_remove,
            "pvalue",
            True,
        )
        cols = [cols[0]] + [cand_cols[i] for i in active_idxs]
        term_names = [term_names[0]] + [cand_names[i] for i in active_idxs]
        term_specs = [term_specs[0]] + [cand_specs[i] for i in active_idxs]

    design = np.column_stack(cols)
    p = design.shape[1]
    if np.linalg.matrix_rank(design) < p:
        raise ValidationError(
            "Design matrix is rank-deficient (aliased terms). Uncheck higher-order interactions or squares."
        )

    xtx_inv = np.linalg.inv(design.T @ design)
    beta = xtx_inv @ (design.T @ y)
    y_hat = design @ beta
    residuals = y - y_hat

    ss_total = float(np.sum((y - np.mean(y)) ** 2))
    ss_error = float(np.sum(residuals**2))
    ss_model = ss_total - ss_error
    df_model = p - 1
    df_err = n - p
    df_tot = n - 1

    ms_err = (ss_error / df_err) if df_err > 0 else None
    s = math.sqrt(ms_err) if ms_err is not None else None
    r_sq = (ss_model / ss_total) * 100.0 if ss_total > 0 else 0.0
    r_sq_adj = (
        (1.0 - (ms_err / (ss_total / df_tot))) * 100.0
        if (ms_err is not None and ss_total > 0)
        else None
    )

    if df_err > 0 and ms_err is not None:
        leverage = np.einsum("ij,jk,ik->i", design, xtx_inv, design)
        press_terms = np.where(leverage < 1.0 - 1e-12, residuals / (1.0 - leverage), residuals)
        press = float(np.sum(press_terms**2))
        r_sq_pred = max(0.0, (1.0 - press / ss_total) * 100.0) if ss_total > 0 else 0.0
        se_beta = np.sqrt(np.diag(xtx_inv) * ms_err)
        t_crit = float(stats.t.ppf(1.0 - alpha / 2.0, df_err))
    else:
        r_sq_pred = None
        se_beta = np.full(p, np.nan)
        t_crit = None

    # Lenth's PSE when saturated (df_err == 0) for effect significance
    lenth_me = None
    if df_err == 0 and p > 1:
        effects = np.abs(2.0 * beta[1:])
        s0 = 1.5 * float(np.median(effects))
        trimmed = effects[effects < 2.5 * s0]
        pse = 1.5 * float(np.median(trimmed)) if trimmed.size > 0 else s0
        # Minitab critical t for Lenth pseudo-t uses df = m / 3
        df_lenth = max(1.0, (p - 1) / 3.0)
        lenth_me = float(stats.t.ppf(1.0 - alpha / 2.0, df_lenth)) * pse

    coef_rows = []
    pareto_effects = []
    for idx, name in enumerate(term_names):
        b = float(beta[idx])
        eff = 2.0 * b if idx > 0 and term_specs[idx][0] != "square" else None
        if df_err > 0 and ms_err is not None:
            se = float(se_beta[idx])
            t_val = (b / se) if se > 0 else None
            p_val = float(2.0 * stats.t.sf(abs(t_val), df_err)) if t_val is not None else None
        else:
            se = None
            t_val = None
            p_val = None
        coef_rows.append(
            {
                "term": name,
                "effect": eff,
                "coef": b,
                "se_coef": se,
                "t_value": t_val,
                "p_value": p_val,
            }
        )
        if idx > 0:
            mag = abs(t_val) if t_val is not None else abs(2.0 * b)
            pareto_effects.append({"term": name, "magnitude": mag})

    pareto_effects.sort(key=lambda r: -r["magnitude"])

    # Main Effects means (at low -1 and high +1 coded levels)
    main_effects = []
    for j, fname in enumerate(factor_names):
        low_mask = x_coded[:, j] < -0.5
        high_mask = x_coded[:, j] > 0.5
        main_effects.append(
            {
                "factor": fname,
                "low_level": float(mids[j] - halfs[j]),
                "high_level": float(mids[j] + halfs[j]),
                "low_mean": float(np.mean(y[low_mask])) if np.any(low_mask) else None,
                "high_mean": float(np.mean(y[high_mask])) if np.any(high_mask) else None,
            }
        )

    # Desirability-based Response Optimizer over coded [-1, +1]^k
    opt_result = None
    if optimize_goal != "none":
        def _predict_coded(c_vec: np.ndarray) -> float:
            val = float(beta[0])
            for idx in range(1, p):
                kind, inds = term_specs[idx]
                if kind == "linear":
                    val += float(beta[idx]) * float(c_vec[inds[0]])
                elif kind == "square":
                    val += float(beta[idx]) * float(c_vec[inds[0]] ** 2)
                elif kind == "inter3":
                    val += float(beta[idx]) * float(c_vec[inds[0]] * c_vec[inds[1]] * c_vec[inds[2]])
                else:
                    val += float(beta[idx]) * float(c_vec[inds[0]] * c_vec[inds[1]])
            return val

        if optimize_goal == "maximize":
            obj = lambda v: -_predict_coded(v)
        elif optimize_goal == "minimize":
            obj = lambda v: _predict_coded(v)
        else:
            if optimize_target is None:
                raise ValidationError("Provide target value when optimize_goal is 'target'.")
            obj = lambda v: (_predict_coded(v) - optimize_target) ** 2

        bounds = [(-1.0, 1.0)] * k
        from scipy import optimize

        best_res = optimize.minimize(obj, x0=np.zeros(k), method="L-BFGS-B", bounds=bounds)
        opt_coded = best_res.x
        opt_actual = {
            factor_names[j]: float(mids[j] + halfs[j] * opt_coded[j])
            for j in range(k)
        }
        opt_result = {
            "goal": optimize_goal,
            "target": optimize_target,
            "predicted_response": _predict_coded(opt_coded),
            "optimal_settings": opt_actual,
        }

    std_res_list: list[float] | None = None
    lev_list: list[float] | None = None
    cook_list: list[float] | None = None
    if df_err > 0 and ms_err is not None and s is not None and s > 0:
        denom_d = s * np.sqrt(np.maximum(1.0 - leverage, 1e-12))
        sres = residuals / denom_d
        cook = (sres**2 / p) * (leverage / np.maximum(1.0 - leverage, 1e-12))
        std_res_list = sres.tolist()
        lev_list = leverage.tolist()
        cook_list = cook.tolist()

    return {
        "response": response_name,
        "factors": list(factor_names),
        "n": n,
        "n_missing": n_missing,
        "confidence": confidence,
        "saturated": df_err == 0,
        "stepwise_method": stepwise_method,
        "stepwise_history": stepwise_history,
        "model_summary": {
            "s": s,
            "r_sq": r_sq,
            "r_sq_adj": r_sq_adj,
            "r_sq_pred": r_sq_pred,
        },
        "coefficients": coef_rows,
        "anova_table": [
            {
                "source": "Model",
                "df": df_model,
                "ss": ss_model,
                "ms": ss_model / df_model,
                "f_value": (ss_model / df_model) / ms_err if (ms_err and ms_err > 0) else None,
                "p_value": float(stats.f.sf((ss_model / df_model) / ms_err, df_model, df_err))
                if (ms_err and ms_err > 0 and df_err > 0)
                else None,
            },
            {"source": "Error", "df": df_err, "ss": ss_error, "ms": ms_err, "f_value": None, "p_value": None},
            {"source": "Total", "df": df_tot, "ss": ss_total, "ms": None, "f_value": None, "p_value": None},
        ],
        "pareto_effects": {
            "metric": "Standardized Effect |t|" if df_err > 0 else "Absolute Effect (Lenth)",
            "critical_line": t_crit if df_err > 0 else lenth_me,
            "bars": pareto_effects,
        },
        "main_effects": main_effects,
        "optimizer": opt_result,
        "diagnostics": {
            "fitted": y_hat.tolist(),
            "residuals": residuals.tolist(),
            "std_residuals": std_res_list,
            "leverage": lev_list,
            "cook_distance": cook_list,
        },
    }
