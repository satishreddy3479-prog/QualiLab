"""Batched PCG64 Monte Carlo Simulation, Distribution Suggester, CRN Optimization & Sensitivity."""

from __future__ import annotations

import ast
import math
from typing import Any

import numpy as np
from scipy import optimize, stats

from stat_engine.core.validation import ValidationError
from stat_engine.data_calc.rng_state import get_rng

_MAX_SIMULATIONS = 200_000
_CHUNK_SIZE = 25_000


# ---------------------------------------------------------------------------
# Safe Vectorized AST Transfer Equation Evaluator
# ---------------------------------------------------------------------------

_VEC_FUNCS: dict[str, Any] = {
    "abs": np.abs,
    "sqrt": lambda x: np.sqrt(np.maximum(0.0, x)),
    "exp": np.exp,
    "log": lambda x: np.log(np.maximum(1e-15, x)),
    "ln": lambda x: np.log(np.maximum(1e-15, x)),
    "log10": lambda x: np.log10(np.maximum(1e-15, x)),
    "sin": np.sin,
    "cos": np.cos,
    "tan": np.tan,
    "min": np.minimum,
    "max": np.maximum,
    "pow": np.power,
    "round": np.round,
    "pi": math.pi,
    "e": math.e,
}


def validate_transfer_equation(equation: str, variable_names: list[str]) -> ast.Expression:
    """Parse and validate a transfer equation strictly using Python AST whitelist."""
    cleaned = str(equation or "").strip()
    if "=" in cleaned:
        _, cleaned = cleaned.split("=", 1)
        cleaned = cleaned.strip()
    if not cleaned:
        raise ValidationError("Transfer equation cannot be empty.")

    try:
        tree = ast.parse(cleaned, mode="eval")
    except SyntaxError as exc:
        raise ValidationError(f"Invalid equation syntax: {exc.msg}") from exc

    allowed_names = set(variable_names) | {"pi", "e"}
    allowed_funcs = {k for k, v in _VEC_FUNCS.items() if callable(v)}

    def _check(node: ast.AST) -> None:
        if isinstance(node, ast.Expression):
            _check(node.body)
        elif isinstance(node, ast.Constant):
            if not isinstance(node.value, (int, float)) or isinstance(node.value, bool):
                raise ValidationError("Only numeric literals are allowed in equations.")
        elif isinstance(node, ast.Name):
            if node.id not in allowed_names:
                raise ValidationError(f"Unknown variable '{node.id}' in transfer equation.")
        elif isinstance(node, ast.BinOp):
            if not isinstance(node.op, (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Pow)):
                raise ValidationError("Only +, -, *, /, ^ arithmetic operators are supported.")
            _check(node.left)
            _check(node.right)
        elif isinstance(node, ast.UnaryOp):
            if not isinstance(node.op, (ast.UAdd, ast.USub)):
                raise ValidationError("Unsupported unary operator.")
            _check(node.operand)
        elif isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id.lower() not in allowed_funcs:
                raise ValidationError("Unsupported function call in transfer equation.")
            for arg in node.args:
                _check(arg)
        else:
            raise ValidationError(f"Unsupported syntax element '{type(node).__name__}'.")

    _check(tree)
    return tree


def _eval_ast_numpy(tree: ast.Expression, env: dict[str, np.ndarray | float], n: int) -> np.ndarray:
    """Evaluate validated AST expression cleanly over NumPy arrays."""

    def _ev(node: ast.AST) -> Any:
        if isinstance(node, ast.Expression):
            return _ev(node.body)
        if isinstance(node, ast.Constant):
            return float(node.value)
        if isinstance(node, ast.Name):
            if node.id == "pi":
                return math.pi
            if node.id == "e":
                return math.e
            return env[node.id]
        if isinstance(node, ast.BinOp):
            lval = _ev(node.left)
            rval = _ev(node.right)
            if isinstance(node.op, ast.Add):
                return lval + rval
            if isinstance(node.op, ast.Sub):
                return lval - rval
            if isinstance(node.op, ast.Mult):
                return lval * rval
            if isinstance(node.op, ast.Div):
                return lval / rval
            if isinstance(node.op, ast.Pow):
                return np.power(lval, rval)
        if isinstance(node, ast.UnaryOp):
            val = _ev(node.operand)
            return -val if isinstance(node.op, ast.USub) else val
        if isinstance(node, ast.Call):
            fn = _VEC_FUNCS[node.func.id.lower()]  # type: ignore[union-attr]
            args = [_ev(a) for a in node.args]
            return fn(*args)
        raise ValidationError("Unexpected AST node during equation evaluation.")

    res = _ev(tree)
    arr = np.asarray(res, dtype=float)
    if arr.ndim == 0:
        arr = np.full(n, float(arr), dtype=float)
    return arr


# ---------------------------------------------------------------------------
# 17 Input Variable Distributions
# ---------------------------------------------------------------------------


def _sample_variable(rng: np.random.Generator, spec: dict[str, Any], n: int, stdev_scale: float = 1.0) -> np.ndarray:
    """Sample n variates from any supported distribution using dedicated PCG64 RNG."""
    dist = str(spec.get("distribution") or "normal").strip().lower()
    p = spec.get("params") or {}

    if dist == "constant":
        val = float(p.get("value", p.get("mean", 0.0)))
        return np.full(n, val, dtype=float)

    if dist == "normal":
        mean = float(p.get("mean", 0.0))
        sd = max(0.0, float(p.get("stdev", 1.0))) * stdev_scale
        return rng.normal(mean, sd, size=n) if sd > 0 else np.full(n, mean, dtype=float)

    if dist == "uniform":
        low = float(p.get("low", 0.0))
        high = float(p.get("high", 1.0))
        if stdev_scale != 1.0:
            mid = 0.5 * (low + high)
            half = 0.5 * (high - low) * stdev_scale
            low, high = mid - half, mid + half
        if high < low:
            low, high = high, low
        return rng.uniform(low, high, size=n)

    if dist == "triangular":
        low = float(p.get("low", 0.0))
        mode = float(p.get("mode", 0.5))
        high = float(p.get("high", 1.0))
        if stdev_scale != 1.0:
            low = mode - (mode - low) * stdev_scale
            high = mode + (high - mode) * stdev_scale
        if not (low <= mode <= high) or high <= low:
            raise ValidationError(f"Triangular distribution requires low <= mode <= high and low < high.")
        return rng.triangular(low, mode, high, size=n)

    if dist == "lognormal":
        loc_mu = float(p.get("location", 0.0))
        scale_sig = max(1e-9, float(p.get("scale", 0.25)) * stdev_scale)
        return rng.lognormal(loc_mu, scale_sig, size=n)

    if dist == "weibull":
        shape = max(1e-6, float(p.get("shape", 2.0)))
        scale = max(1e-9, float(p.get("scale", 1.0)))
        return rng.weibull(shape, size=n) * scale

    if dist == "exponential":
        scale = max(1e-9, float(p.get("scale", 1.0)))
        return rng.exponential(scale, size=n)

    if dist == "gamma":
        shape = max(1e-6, float(p.get("shape", 2.0)))
        scale = max(1e-9, float(p.get("scale", 1.0)))
        return rng.gamma(shape, scale, size=n)

    if dist == "beta":
        a = max(1e-6, float(p.get("alpha", 2.0)))
        b = max(1e-6, float(p.get("beta", 2.0)))
        return rng.beta(a, b, size=n)

    if dist == "logistic":
        loc = float(p.get("location", 0.0))
        scale = max(1e-9, float(p.get("scale", 1.0)) * stdev_scale)
        return rng.logistic(loc, scale, size=n)

    if dist == "loglogistic":
        loc = float(p.get("location", 0.0))
        scale = max(1e-9, float(p.get("scale", 0.25)) * stdev_scale)
        return np.exp(rng.logistic(loc, scale, size=n))

    if dist in ("largest_extreme_value", "gumbel"):
        loc = float(p.get("location", 0.0))
        scale = max(1e-9, float(p.get("scale", 1.0)) * stdev_scale)
        return rng.gumbel(loc, scale, size=n)

    if dist == "smallest_extreme_value":
        loc = float(p.get("location", 0.0))
        scale = max(1e-9, float(p.get("scale", 1.0)) * stdev_scale)
        return loc - rng.gumbel(0.0, scale, size=n)

    if dist == "bernoulli":
        prob = min(1.0, max(0.0, float(p.get("p", 0.5))))
        return rng.binomial(1, prob, size=n).astype(float)

    if dist == "binomial":
        trials = max(1, int(p.get("n", 10)))
        prob = min(1.0, max(0.0, float(p.get("p", 0.5))))
        return rng.binomial(trials, prob, size=n).astype(float)

    if dist == "poisson":
        lam = max(0.0, float(p.get("mean", 3.0)))
        return rng.poisson(lam, size=n).astype(float)

    if dist == "discrete_empirical":
        vals = [float(x) for x in (p.get("values") or [0.0, 1.0])]
        weights_raw = p.get("weights")
        if weights_raw and len(weights_raw) == len(vals):
            w = np.asarray(weights_raw, dtype=float)
            w = w / np.sum(w)
            return rng.choice(vals, size=n, p=w)
        return rng.choice(vals, size=n)

    raise ValidationError(f"Unsupported Monte Carlo input distribution: {dist!r}")


# ---------------------------------------------------------------------------
# Distribution Suggester ("Suggest a Distribution Based on Data")
# ---------------------------------------------------------------------------


def suggest_distribution(values: list[float]) -> dict[str, Any]:
    """Fit candidate distributions and rank by AIC / AD statistic."""
    arr = np.asarray([float(v) for v in values if v is not None and np.isfinite(float(v))], dtype=float)
    if arr.size < 5:
        raise ValidationError("At least 5 valid numeric values are required to suggest a distribution.")
    if float(np.std(arr)) == 0.0:
        return {
            "n": int(arr.size),
            "best": {"distribution": "constant", "params": {"value": float(arr[0])}, "aic": 0.0},
            "candidates": [{"distribution": "constant", "params": {"value": float(arr[0])}, "aic": 0.0, "ks_pvalue": 1.0}],
        }

    candidates: list[dict[str, Any]] = []
    # Normal
    mu, sd = float(np.mean(arr)), max(1e-9, float(np.std(arr, ddof=1)))
    ll_norm = float(np.sum(stats.norm.logpdf(arr, loc=mu, scale=sd)))
    ks_n = stats.kstest(arr, stats.norm(loc=mu, scale=sd).cdf)
    candidates.append({
        "distribution": "normal",
        "label": "Normal",
        "params": {"mean": round(mu, 6), "stdev": round(sd, 6)},
        "aic": round(2 * 2 - 2 * ll_norm, 3),
        "ks_pvalue": round(float(ks_n.pvalue), 4),
    })

    # Uniform
    a, b = float(np.min(arr)), float(np.max(arr))
    span_u = max(1e-12, b - a)
    ll_u = float(np.sum(stats.uniform.logpdf(arr, loc=a, scale=span_u)))
    ks_u = stats.kstest(arr, stats.uniform(loc=a, scale=span_u).cdf)
    candidates.append({
        "distribution": "uniform",
        "label": "Uniform",
        "params": {"low": round(a, 6), "high": round(b, 6)},
        "aic": round(2 * 2 - 2 * ll_u, 3),
        "ks_pvalue": round(float(ks_u.pvalue), 4),
    })

    # Logistic
    loc_l, sc_l = stats.logistic.fit(arr)
    ll_l = float(np.sum(stats.logistic.logpdf(arr, loc=loc_l, scale=sc_l)))
    ks_l = stats.kstest(arr, stats.logistic(loc=loc_l, scale=sc_l).cdf)
    candidates.append({
        "distribution": "logistic",
        "label": "Logistic",
        "params": {"location": round(float(loc_l), 6), "scale": round(float(sc_l), 6)},
        "aic": round(2 * 2 - 2 * ll_l, 3),
        "ks_pvalue": round(float(ks_l.pvalue), 4),
    })

    # Positive-domain distributions
    if float(np.min(arr)) > 0.0:
        log_arr = np.log(arr)
        l_mu, l_sd = float(np.mean(log_arr)), max(1e-9, float(np.std(log_arr, ddof=1)))
        ll_ln = float(np.sum(stats.lognorm.logpdf(arr, s=l_sd, scale=math.exp(l_mu))))
        ks_ln = stats.kstest(arr, stats.lognorm(s=l_sd, loc=0.0, scale=math.exp(l_mu)).cdf)
        candidates.append({
            "distribution": "lognormal",
            "label": "Lognormal",
            "params": {"location": round(l_mu, 6), "scale": round(l_sd, 6)},
            "aic": round(2 * 2 - 2 * ll_ln, 3),
            "ks_pvalue": round(float(ks_ln.pvalue), 4),
        })

        wb_c, _, wb_scale = stats.weibull_min.fit(arr, floc=0)
        ll_w = float(np.sum(stats.weibull_min.logpdf(arr, c=wb_c, loc=0, scale=wb_scale)))
        ks_w = stats.kstest(arr, stats.weibull_min(c=wb_c, loc=0, scale=wb_scale).cdf)
        candidates.append({
            "distribution": "weibull",
            "label": "Weibull",
            "params": {"shape": round(float(wb_c), 6), "scale": round(float(wb_scale), 6)},
            "aic": round(2 * 2 - 2 * ll_w, 3),
            "ks_pvalue": round(float(ks_w.pvalue), 4),
        })

        g_a, _, g_sc = stats.gamma.fit(arr, floc=0)
        ll_g = float(np.sum(stats.gamma.logpdf(arr, a=g_a, loc=0, scale=g_sc)))
        ks_g = stats.kstest(arr, stats.gamma(a=g_a, loc=0, scale=g_sc).cdf)
        candidates.append({
            "distribution": "gamma",
            "label": "Gamma",
            "params": {"shape": round(float(g_a), 6), "scale": round(float(g_sc), 6)},
            "aic": round(2 * 2 - 2 * ll_g, 3),
            "ks_pvalue": round(float(ks_g.pvalue), 4),
        })

        ex_sc = float(np.mean(arr))
        ll_e = float(np.sum(stats.expon.logpdf(arr, loc=0, scale=ex_sc)))
        ks_e = stats.kstest(arr, stats.expon(loc=0, scale=ex_sc).cdf)
        candidates.append({
            "distribution": "exponential",
            "label": "Exponential",
            "params": {"scale": round(ex_sc, 6)},
            "aic": round(2 * 1 - 2 * ll_e, 3),
            "ks_pvalue": round(float(ks_e.pvalue), 4),
        })

    candidates.sort(key=lambda c: c["aic"])
    return {"n": int(arr.size), "best": candidates[0], "candidates": candidates}


# ---------------------------------------------------------------------------
# Batched Simulation, CRN Optimization & Sensitivity
# ---------------------------------------------------------------------------


def _compute_output_stats(y: np.ndarray, lsl: float | None, usl: float | None) -> dict[str, Any]:
    mean = float(np.mean(y))
    stdev = float(np.std(y, ddof=1)) if y.size > 1 else 0.0
    med = float(np.median(y))
    q1, q3 = float(np.percentile(y, 25)), float(np.percentile(y, 75))
    ymin, ymax = float(np.min(y)), float(np.max(y))

    pct_below = float(np.mean(y < lsl) * 100.0) if lsl is not None else 0.0
    pct_above = float(np.mean(y > usl) * 100.0) if usl is not None else 0.0
    if lsl is not None and usl is not None:
        pct_oos = float(np.mean((y < lsl) | (y > usl)) * 100.0)
    else:
        pct_oos = pct_below + pct_above
    dpmo = pct_oos * 10_000.0

    pp: float | None = None
    ppk: float | None = None
    if stdev > 0:
        if lsl is not None and usl is not None:
            pp = (usl - lsl) / (6.0 * stdev)
            ppk = min((usl - mean) / (3.0 * stdev), (mean - lsl) / (3.0 * stdev))
        elif usl is not None:
            ppk = (usl - mean) / (3.0 * stdev)
        elif lsl is not None:
            ppk = (mean - lsl) / (3.0 * stdev)

    # Normal Z-benchmark from OOS probability clamped away from 0/1
    p_oos_clamped = min(max(pct_oos / 100.0, 1e-9), 1.0 - 1e-9)
    z_bench = float(-stats.norm.ppf(p_oos_clamped)) if (lsl is not None or usl is not None) else None

    counts, edges = np.histogram(y, bins=36)
    bins = [
        {"x0": round(float(edges[i]), 5), "x1": round(float(edges[i + 1]), 5), "count": int(counts[i])}
        for i in range(len(counts))
    ]
    return {
        "n": int(y.size),
        "mean": round(mean, 5),
        "stdev": round(stdev, 5),
        "median": round(med, 5),
        "iqr": round(q3 - q1, 5),
        "min": round(ymin, 5),
        "max": round(ymax, 5),
        "pct_below_lsl": round(pct_below, 4),
        "pct_above_usl": round(pct_above, 4),
        "pct_out_of_spec": round(pct_oos, 4),
        "dpmo": round(dpmo, 1),
        "pp": round(pp, 4) if pp is not None else None,
        "ppk": round(ppk, 4) if ppk is not None else None,
        "z_bench": round(z_bench, 3) if z_bench is not None else None,
        "histogram": bins,
    }


def _simulate_arrays(
    inputs: list[dict[str, Any]],
    outputs: list[dict[str, Any]],
    n_trials: int,
    rng: np.random.Generator,
    stdev_scales: dict[str, float] | None = None,
) -> tuple[dict[str, np.ndarray], dict[str, np.ndarray]]:
    var_names = [str(inp["name"]) for inp in inputs]
    trees = [(str(out["name"]), validate_transfer_equation(out["equation"], var_names)) for out in outputs]

    x_accum: dict[str, list[np.ndarray]] = {v: [] for v in var_names}
    y_accum: dict[str, list[np.ndarray]] = {name: [] for name, _ in trees}

    remaining = n_trials
    while remaining > 0:
        b = min(_CHUNK_SIZE, remaining)
        env: dict[str, np.ndarray | float] = {}
        for inp in inputs:
            nm = str(inp["name"])
            sc = stdev_scales.get(nm, 1.0) if stdev_scales else 1.0
            arr = _sample_variable(rng, inp, b, stdev_scale=sc)
            env[nm] = arr
            x_accum[nm].append(arr)
        for out_name, tree in trees:
            y_arr = _eval_ast_numpy(tree, env, b)
            if not np.all(np.isfinite(y_arr)):
                raise ValidationError(f"Output equation '{out_name}' produced non-finite values (NaN/Inf).")
            y_accum[out_name].append(y_arr)
        remaining -= b

    x_full = {k: np.concatenate(v) for k, v in x_accum.items()}
    y_full = {k: np.concatenate(v) for k, v in y_accum.items()}
    return x_full, y_full


def run_monte_carlo(
    inputs: list[dict[str, Any]],
    outputs: list[dict[str, Any]],
    n_trials: int = 50_000,
    seed: int | None = None,
    session_id: str | None = None,
) -> dict[str, Any]:
    """Execute chunked PCG64 Monte Carlo simulation."""
    if not inputs or not outputs:
        raise ValidationError("At least one input X and one output Y equation are required.")
    if not (100 <= n_trials <= _MAX_SIMULATIONS):
        raise ValidationError(f"n_trials must be between 100 and {_MAX_SIMULATIONS}.")

    rng = get_rng(explicit_seed=seed, session_id=session_id)
    x_full, y_full = _simulate_arrays(inputs, outputs, int(n_trials), rng)

    out_summaries: list[dict[str, Any]] = []
    for out in outputs:
        nm = str(out["name"])
        lsl = float(out["lsl"]) if out.get("lsl") is not None and str(out.get("lsl")).strip() != "" else None
        usl = float(out["usl"]) if out.get("usl") is not None and str(out.get("usl")).strip() != "" else None
        target = float(out["target"]) if out.get("target") is not None and str(out.get("target")).strip() != "" else None
        stats_dict = _compute_output_stats(y_full[nm], lsl, usl)
        out_summaries.append({
            "name": nm,
            "equation": out["equation"],
            "lsl": lsl,
            "target": target,
            "usl": usl,
            **stats_dict,
        })

    return {
        "n_trials": int(n_trials),
        "outputs": out_summaries,
        "input_summary": {
            nm: {"mean": round(float(np.mean(arr)), 5), "stdev": round(float(np.std(arr, ddof=1)), 5)}
            for nm, arr in x_full.items()
        },
    }


def optimize_parameters(
    inputs: list[dict[str, Any]],
    outputs: list[dict[str, Any]],
    controllable_bounds: list[dict[str, Any]],
    goal: str = "minimize_oos",
    n_trials: int = 10_000,
    seed: int | None = None,
    session_id: str | None = None,
) -> dict[str, Any]:
    """Optimize controllable X nominal settings using CRN (Common Random Numbers)."""
    if not controllable_bounds:
        raise ValidationError("Select at least one controllable X variable with [low, high] bounds.")

    opt_n = min(max(1000, int(n_trials)), 25_000)
    rng_base = get_rng(explicit_seed=seed if seed is not None else 42, session_id=session_id)

    # Pre-draw unit zero-mean disturbances for CRN smoothness on normal/location families
    base_z: dict[str, np.ndarray] = {}
    for inp in inputs:
        nm = str(inp["name"])
        arr = _sample_variable(rng_base, inp, opt_n)
        # Shift relative to initial nominal
        nominal = float((inp.get("params") or {}).get("mean", (inp.get("params") or {}).get("location", np.mean(arr))))
        base_z[nm] = arr - nominal

    var_names = [str(inp["name"]) for inp in inputs]
    target_out = outputs[0]
    tree = validate_transfer_equation(target_out["equation"], var_names)
    lsl = float(target_out["lsl"]) if target_out.get("lsl") is not None else None
    usl = float(target_out["usl"]) if target_out.get("usl") is not None else None
    target_val = float(target_out["target"]) if target_out.get("target") is not None else None

    ctrl_names = [str(c["name"]) for c in controllable_bounds]
    bounds = [(float(c["low"]), float(c["high"])) for c in controllable_bounds]
    x0 = []
    for c in controllable_bounds:
        inp_match = next((x for x in inputs if str(x["name"]) == str(c["name"])), None)
        p = (inp_match or {}).get("params") or {}
        init_val = float(p.get("mean", p.get("location", p.get("value", 0.5 * (float(c["low"]) + float(c["high"]))))))
        x0.append(min(max(init_val, float(c["low"])), float(c["high"])))

    def _eval_vec(vec: np.ndarray) -> float:
        env: dict[str, np.ndarray | float] = {}
        for inp in inputs:
            nm = str(inp["name"])
            if nm in ctrl_names:
                idx = ctrl_names.index(nm)
                env[nm] = float(vec[idx]) + base_z[nm]
            else:
                p = inp.get("params") or {}
                nom = float(p.get("mean", p.get("location", 0.0)))
                env[nm] = nom + base_z[nm]
        y = _eval_ast_numpy(tree, env, opt_n)
        st = _compute_output_stats(y, lsl, usl)
        if goal == "minimize_oos":
            # Smooth tie-breaker toward midpoint/target when OOS hits 0%
            mid = target_val if target_val is not None else (0.5 * (lsl + usl) if (lsl is not None and usl is not None) else st["mean"])
            return st["pct_out_of_spec"] + 1e-4 * abs(st["mean"] - mid)
        if goal == "maximize_ppk":
            return -(st["ppk"] if st["ppk"] is not None else 0.0)
        if goal == "hit_target":
            t = target_val if target_val is not None else (0.5 * (lsl + usl) if (lsl is not None and usl is not None) else 0.0)
            return (st["mean"] - t) ** 2 + st["stdev"] ** 2
        if goal == "minimize_mean":
            return st["mean"]
        if goal == "maximize_mean":
            return -st["mean"]
        return st["pct_out_of_spec"]

    res = optimize.minimize(_eval_vec, x0=np.asarray(x0, dtype=float), method="Powell", bounds=bounds)
    opt_settings = {ctrl_names[i]: round(float(res.x[i]), 5) for i in range(len(ctrl_names))}

    # Re-evaluate initial vs optimal stats under the same CRN stream
    before_score = _eval_vec(np.asarray(x0, dtype=float))
    updated_inputs = []
    for inp in inputs:
        nm = str(inp["name"])
        if nm in opt_settings:
            new_p = {**(inp.get("params") or {}), "mean": opt_settings[nm], "location": opt_settings[nm], "value": opt_settings[nm]}
            updated_inputs.append({**inp, "params": new_p})
        else:
            updated_inputs.append(inp)
    after_sim = run_monte_carlo(updated_inputs, outputs, n_trials=max(opt_n, 20_000), seed=seed if seed is not None else 42, session_id=session_id)

    return {
        "goal": goal,
        "optimal_settings": opt_settings,
        "converged": bool(res.success),
        "before_objective": round(float(before_score), 5),
        "after_simulation": after_sim,
    }


def run_sensitivity(
    inputs: list[dict[str, Any]],
    outputs: list[dict[str, Any]],
    n_trials: int = 25_000,
    seed: int | None = None,
    session_id: str | None = None,
) -> dict[str, Any]:
    """Compute Spearman Tornado % variance contribution AND 0.5x..1.5x StDev sweep curves."""
    eff_n = min(max(1000, int(n_trials)), 50_000)
    fixed_seed = seed if seed is not None else 2026
    rng = get_rng(explicit_seed=fixed_seed, session_id=session_id)
    x_full, y_full = _simulate_arrays(inputs, outputs, eff_n, rng)

    primary_out = outputs[0]
    y_arr = y_full[str(primary_out["name"])]
    lsl = float(primary_out["lsl"]) if primary_out.get("lsl") is not None else None
    usl = float(primary_out["usl"]) if primary_out.get("usl") is not None else None

    tornado: list[dict[str, Any]] = []
    raw_sq: dict[str, float] = {}
    for inp in inputs:
        nm = str(inp["name"])
        if str(inp.get("distribution") or "").lower() == "constant" or float(np.std(x_full[nm])) == 0.0:
            continue
        rho, _ = stats.spearmanr(x_full[nm], y_arr)
        rho_val = 0.0 if not math.isfinite(float(rho)) else float(rho)
        raw_sq[nm] = rho_val ** 2
        tornado.append({"name": nm, "spearman_rho": round(rho_val, 4), "abs_rho": round(abs(rho_val), 4)})

    total_sq = sum(raw_sq.values())
    for item in tornado:
        pct = (100.0 * raw_sq[item["name"]] / total_sq) if total_sq > 0 else 0.0
        item["variance_contribution_pct"] = round(pct, 2)
    tornado.sort(key=lambda t: t["variance_contribution_pct"], reverse=True)

    # Variation sweep multipliers matching Minitab Workspace Sensitivity Analysis
    multipliers = [0.5, 0.75, 1.0, 1.25, 1.5]
    sweep_curves: list[dict[str, Any]] = []
    for inp in inputs:
        nm = str(inp["name"])
        if str(inp.get("distribution") or "").lower() == "constant":
            continue
        pts: list[dict[str, Any]] = []
        for mult in multipliers:
            rng_m = get_rng(explicit_seed=fixed_seed, session_id=session_id)
            _, y_m = _simulate_arrays(inputs, [primary_out], min(eff_n, 15_000), rng_m, stdev_scales={nm: mult})
            st = _compute_output_stats(y_m[str(primary_out["name"])], lsl, usl)
            pts.append({
                "multiplier": mult,
                "pct_change_stdev": int(round((mult - 1.0) * 100)),
                "output_stdev": st["stdev"],
                "pct_out_of_spec": st["pct_out_of_spec"],
            })
        sweep_curves.append({"input_name": nm, "points": pts})

    return {
        "output_name": str(primary_out["name"]),
        "tornado": tornado,
        "variation_sweeps": sweep_curves,
    }
