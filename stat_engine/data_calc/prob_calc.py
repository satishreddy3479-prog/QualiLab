"""Calc -> Probability Distributions (PDF/PMF, CDF, Inverse CDF evaluation)."""

from __future__ import annotations

from typing import Any, Literal, Mapping, Sequence

import numpy as np
from scipy import stats as sp_stats

from stat_engine.core.validation import ValidationError, is_missing

ProbFuncMode = Literal["pdf", "cdf", "invcdf"]


def _fp(params: Mapping[str, Any], key: str, default: float | None = None) -> float:
    raw = params.get(key, default)
    if raw is None:
        raise ValidationError(f"Missing required parameter '{key}'.")
    try:
        v = float(raw)
    except (TypeError, ValueError) as exc:
        raise ValidationError(f"Parameter '{key}' must be numeric.") from exc
    if not np.isfinite(v):
        raise ValidationError(f"Parameter '{key}' must be finite.")
    return v


def _build_frozen_dist(distribution: str, params: Mapping[str, Any]) -> tuple[Any, bool, str]:
    d = distribution.lower()
    if d == "normal":
        mu = _fp(params, "mean", 0.0)
        sd = _fp(params, "stdev", 1.0)
        if sd <= 0:
            raise ValidationError("Normal StDev must be > 0.")
        return sp_stats.norm(loc=mu, scale=sd), False, f"Normal(mean={mu}, stdev={sd})"
    if d == "binomial":
        trials = int(_fp(params, "trials", 10.0))
        p = _fp(params, "p", 0.5)
        if trials < 1 or not (0.0 <= p <= 1.0):
            raise ValidationError("Binomial requires trials >= 1 and p in [0, 1].")
        return sp_stats.binom(n=trials, p=p), True, f"Binomial(n={trials}, p={p})"
    if d == "poisson":
        mu = _fp(params, "mean", 5.0)
        if mu <= 0:
            raise ValidationError("Poisson mean must be > 0.")
        return sp_stats.poisson(mu=mu), True, f"Poisson(mean={mu})"
    if d == "chi2":
        df = _fp(params, "df", 1.0)
        if df <= 0:
            raise ValidationError("Chi-Square df must be > 0.")
        return sp_stats.chi2(df=df), False, f"Chi-Square(df={df})"
    if d == "t":
        df = _fp(params, "df", 5.0)
        if df <= 0:
            raise ValidationError("Student's t df must be > 0.")
        return sp_stats.t(df=df), False, f"t(df={df})"
    if d == "f":
        dfn = _fp(params, "dfn", 2.0)
        dfd = _fp(params, "dfd", 10.0)
        if dfn <= 0 or dfd <= 0:
            raise ValidationError("F dfn and dfd must be > 0.")
        return sp_stats.f(dfn=dfn, dfd=dfd), False, f"F(dfn={dfn}, dfd={dfd})"
    if d == "uniform":
        lo = _fp(params, "low", 0.0)
        hi = _fp(params, "high", 1.0)
        if hi <= lo:
            raise ValidationError("Uniform upper bound must be > lower bound.")
        return sp_stats.uniform(loc=lo, scale=hi - lo), False, f"Uniform(low={lo}, high={hi})"
    if d == "exponential":
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Exponential scale/mean must be > 0.")
        return sp_stats.expon(scale=scale), False, f"Exponential(scale={scale})"
    if d == "weibull":
        shape = _fp(params, "shape", 2.0)
        scale = _fp(params, "scale", 1.0)
        if shape <= 0 or scale <= 0:
            raise ValidationError("Weibull shape and scale must be > 0.")
        return sp_stats.weibull_min(c=shape, scale=scale), False, f"Weibull(shape={shape}, scale={scale})"
    if d == "gamma":
        shape = _fp(params, "shape", 2.0)
        scale = _fp(params, "scale", 1.0)
        if shape <= 0 or scale <= 0:
            raise ValidationError("Gamma shape and scale must be > 0.")
        return sp_stats.gamma(a=shape, scale=scale), False, f"Gamma(shape={shape}, scale={scale})"
    if d == "beta":
        a = _fp(params, "a", 2.0)
        b = _fp(params, "b", 2.0)
        if a <= 0 or b <= 0:
            raise ValidationError("Beta parameters must be > 0.")
        return sp_stats.beta(a=a, b=b), False, f"Beta(a={a}, b={b})"
    if d == "lognormal":
        loc_mu = _fp(params, "loc", 0.0)
        scale_sd = _fp(params, "scale", 1.0)
        if scale_sd <= 0:
            raise ValidationError("Lognormal sigma must be > 0.")
        return sp_stats.lognorm(s=scale_sd, scale=float(np.exp(loc_mu))), False, f"Lognormal(loc={loc_mu}, scale={scale_sd})"
    if d == "loglogistic":
        shape = _fp(params, "shape", 2.0)
        scale = _fp(params, "scale", 1.0)
        if shape <= 0 or scale <= 0:
            raise ValidationError("Loglogistic shape and scale must be > 0.")
        return sp_stats.fisk(c=shape, scale=scale), False, f"Loglogistic(shape={shape}, scale={scale})"
    if d == "logistic":
        loc = _fp(params, "loc", 0.0)
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Logistic scale must be > 0.")
        return sp_stats.logistic(loc=loc, scale=scale), False, f"Logistic(loc={loc}, scale={scale})"
    if d == "laplace":
        loc = _fp(params, "loc", 0.0)
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Laplace scale must be > 0.")
        return sp_stats.laplace(loc=loc, scale=scale), False, f"Laplace(loc={loc}, scale={scale})"
    if d == "cauchy":
        loc = _fp(params, "loc", 0.0)
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Cauchy scale must be > 0.")
        return sp_stats.cauchy(loc=loc, scale=scale), False, f"Cauchy(loc={loc}, scale={scale})"
    if d == "lev":
        loc = _fp(params, "loc", 0.0)
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Largest Extreme Value scale must be > 0.")
        return sp_stats.gumbel_r(loc=loc, scale=scale), False, f"Largest Extreme Value(loc={loc}, scale={scale})"
    if d == "sev":
        loc = _fp(params, "loc", 0.0)
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Smallest Extreme Value scale must be > 0.")
        return sp_stats.gumbel_l(loc=loc, scale=scale), False, f"Smallest Extreme Value(loc={loc}, scale={scale})"
    if d == "triangular":
        lo = _fp(params, "low", 0.0)
        mode = _fp(params, "mode", 0.5)
        hi = _fp(params, "high", 1.0)
        if not (lo <= mode <= hi) or hi <= lo:
            raise ValidationError("Triangular requires lower <= mode <= upper and upper > lower.")
        c = (mode - lo) / (hi - lo)
        return sp_stats.triang(c=c, loc=lo, scale=hi - lo), False, f"Triangular(low={lo}, mode={mode}, high={hi})"
    if d == "geometric":
        p = _fp(params, "p", 0.5)
        if not (0.0 < p <= 1.0):
            raise ValidationError("Geometric p must be in (0, 1].")
        return sp_stats.geom(p=p), True, f"Geometric(p={p})"
    if d == "negbinomial":
        r = _fp(params, "r", 5.0)
        p = _fp(params, "p", 0.5)
        if r <= 0 or not (0.0 < p <= 1.0):
            raise ValidationError("Negative Binomial requires r > 0 and p in (0, 1].")
        return sp_stats.nbinom(n=r, p=p), True, f"Negative Binomial(r={r}, p={p})"
    if d == "hypergeometric":
        pop_n = int(_fp(params, "pop_n", 50.0))
        m_good = int(_fp(params, "m_good", 20.0))
        samp_n = int(_fp(params, "sample_n", 10.0))
        if pop_n < 1 or m_good < 0 or m_good > pop_n or samp_n < 1 or samp_n > pop_n:
            raise ValidationError("Hypergeometric requires 0 <= M <= N and 1 <= n <= N.")
        return sp_stats.hypergeom(M=pop_n, n=m_good, N=samp_n), True, f"Hypergeometric(N={pop_n}, M={m_good}, n={samp_n})"
    raise ValidationError(f"Unsupported distribution '{distribution}'.")


def evaluate_probability_distribution(
    distribution: str,
    func_mode: ProbFuncMode = "cdf",
    params: Mapping[str, Any] | None = None,
    values: Sequence[Any] | None = None,
    input_constant: float | None = None,
) -> dict[str, Any]:
    """Compute exact PDF/PMF, CDF P(X <= x), or Inverse CDF quantile values."""
    dist, is_discrete, desc = _build_frozen_dist(distribution, params or {})

    raw_inputs: list[Any]
    if values is not None and len(values) > 0:
        end = len(values)
        while end > 0 and str(values[end - 1]).strip() == "":
            end -= 1
        raw_inputs = list(values[:end])
    elif input_constant is not None:
        raw_inputs = [float(input_constant)]
    else:
        raise ValidationError("Provide an input constant or select an input column.")

    if not raw_inputs:
        raise ValidationError("Input column contains no values.")

    rows: list[dict[str, Any]] = []
    stored_values: list[str] = []
    for idx, raw in enumerate(raw_inputs):
        if is_missing(raw):
            stored_values.append("*")
            continue
        try:
            x = float(raw)
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Input row {idx + 1} is non-numeric ('{raw}').") from exc
        if not np.isfinite(x):
            raise ValidationError(f"Input row {idx + 1} must be finite.")

        if func_mode == "invcdf":
            if x < 0.0 or x > 1.0:
                raise ValidationError(f"Cumulative probability at row {idx + 1} ({x}) must be in [0, 1].")
            y = float(dist.ppf(x))
        elif func_mode == "cdf":
            y = float(dist.cdf(x))
        elif func_mode == "pdf":
            if is_discrete:
                xi = int(round(x))
                y = float(dist.pmf(xi)) if abs(x - xi) < 1e-9 else 0.0
            else:
                y = float(dist.pdf(x))
        else:
            raise ValidationError(f"Unsupported probability function mode '{func_mode}'.")

        val_out = float(y) if np.isfinite(y) else None
        rows.append({"x": float(x), "result": val_out})
        stored_values.append("*" if val_out is None else str(round(val_out, 10)))

    mode_label = (
        ("Probability Mass P(X = x)" if is_discrete else "Probability Density f(x)")
        if func_mode == "pdf"
        else "Cumulative Distribution P(X <= x)"
        if func_mode == "cdf"
        else "Inverse Cumulative Distribution (Quantile x)"
    )

    return {
        "kind": "prob-calc",
        "distribution": distribution,
        "description": desc,
        "func_mode": func_mode,
        "mode_label": mode_label,
        "is_discrete": is_discrete,
        "rows": rows,
        "values": stored_values,
    }
