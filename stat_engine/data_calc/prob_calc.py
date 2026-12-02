"""Calc -> Probability Distributions (PDF/PMF, CDF, Inverse CDF evaluation)."""

from __future__ import annotations

import math
from typing import Any, Literal, Mapping, Sequence

import numpy as np
from scipy import stats as sp_stats

from stat_engine.core.validation import ValidationError, is_missing

ProbFuncMode = Literal["pdf", "cdf", "invcdf"]


class _CustomDiscreteDist:
    """Exact discrete distribution supporting arbitrary numeric support values (integers or floats)."""

    def __init__(self, values: Sequence[float], probs: Sequence[float]) -> None:
        merged: dict[float, float] = {}
        for v, p in zip(values, probs):
            fv = float(v)
            merged[fv] = merged.get(fv, 0.0) + float(p)
        items = sorted(merged.items(), key=lambda kv: kv[0])
        self.xk = np.asarray([kv[0] for kv in items], dtype=np.float64)
        self.pk = np.asarray([kv[1] for kv in items], dtype=np.float64)
        self.pk = self.pk / float(np.sum(self.pk))
        self.cum = np.cumsum(self.pk)

    def _scalar_pmf(self, x: float) -> float:
        idx = int(np.searchsorted(self.xk, x - 1e-9))
        if idx < self.xk.size and abs(float(self.xk[idx]) - x) <= 1e-9:
            return float(self.pk[idx])
        return 0.0

    def pmf(self, x: Any) -> Any:
        arr = np.asarray(x, dtype=np.float64)
        if arr.ndim == 0:
            return self._scalar_pmf(float(arr))
        return np.asarray([self._scalar_pmf(float(v)) for v in arr], dtype=np.float64)

    def _scalar_cdf(self, x: float) -> float:
        idx = int(np.searchsorted(self.xk, x + 1e-12, side="right")) - 1
        return 0.0 if idx < 0 else float(min(1.0, self.cum[idx]))

    def cdf(self, x: Any) -> Any:
        arr = np.asarray(x, dtype=np.float64)
        if arr.ndim == 0:
            return self._scalar_cdf(float(arr))
        return np.asarray([self._scalar_cdf(float(v)) for v in arr], dtype=np.float64)

    def sf(self, x: Any) -> Any:
        return 1.0 - self.cdf(x)

    def _scalar_ppf(self, q: float) -> float:
        if q <= 0.0:
            return float(self.xk[0])
        if q >= 1.0:
            return float(self.xk[-1])
        idx = int(np.searchsorted(self.cum, q - 1e-12, side="left"))
        idx = max(0, min(self.xk.size - 1, idx))
        return float(self.xk[idx])

    def ppf(self, q: Any) -> Any:
        arr = np.asarray(q, dtype=np.float64)
        if arr.ndim == 0:
            return self._scalar_ppf(float(arr))
        return np.asarray([self._scalar_ppf(float(v)) for v in arr], dtype=np.float64)

    def isf(self, q: Any) -> Any:
        return self.ppf(1.0 - np.asarray(q, dtype=np.float64))

    def mean(self) -> float:
        return float(np.sum(self.xk * self.pk))

    def std(self) -> float:
        m = self.mean()
        return float(np.sqrt(np.sum(((self.xk - m) ** 2) * self.pk)))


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


def _str_param(params: Mapping[str, Any], key: str, default: str) -> str:
    raw = params.get(key, default)
    return str(raw if raw is not None else default).strip().lower()


def build_probability_distribution(
    distribution: str,
    params: Mapping[str, Any],
) -> tuple[Any, bool, str, float | None, int | None, int | None]:
    """Build SciPy distribution + metadata across all 24 Minitab probability distributions.

    Returns (dist, is_discrete, description, threshold_or_lower, min_support, max_support).
    """
    d = distribution.lower()

    if d == "normal":
        mu = _fp(params, "mean", 0.0)
        sd = _fp(params, "stdev", 1.0)
        if sd <= 0:
            raise ValidationError("Normal StDev must be > 0.")
        return sp_stats.norm(loc=mu, scale=sd), False, f"Normal, μ={mu:g}, σ={sd:g}", None, None, None

    if d == "t":
        df = _fp(params, "df", 5.0)
        nc = _fp(params, "nc", 0.0)
        if df <= 0:
            raise ValidationError("Student's t df must be > 0.")
        if abs(nc) <= 1e-12:
            return sp_stats.t(df=df), False, f"t, df={df:g}", None, None, None
        return sp_stats.nct(df=df, nc=nc), False, f"t, df={df:g}, nc={nc:g}", None, None, None

    if d == "chi2":
        df = _fp(params, "df", 4.0)
        nc = _fp(params, "nc", 0.0)
        if df <= 0:
            raise ValidationError("Chi-Square df must be > 0.")
        if nc < 0:
            raise ValidationError("Chi-Square noncentrality parameter must be >= 0.")
        if nc <= 1e-12:
            return sp_stats.chi2(df=df), False, f"Chi-Square, df={df:g}", 0.0, None, None
        return sp_stats.ncx2(df=df, nc=nc), False, f"Chi-Square, df={df:g}, nc={nc:g}", 0.0, None, None

    if d == "f":
        dfn = _fp(params, "dfn", 2.0)
        dfd = _fp(params, "dfd", 10.0)
        nc = _fp(params, "nc", 0.0)
        if dfn <= 0 or dfd <= 0:
            raise ValidationError("F dfn and dfd must be > 0.")
        if nc < 0:
            raise ValidationError("F noncentrality parameter must be >= 0.")
        if nc <= 1e-12:
            return sp_stats.f(dfn=dfn, dfd=dfd), False, f"F, df1={dfn:g}, df2={dfd:g}", 0.0, None, None
        return sp_stats.ncf(dfn=dfn, dfd=dfd, nc=nc), False, f"F, df1={dfn:g}, df2={dfd:g}, nc={nc:g}", 0.0, None, None

    if d == "uniform":
        lo = _fp(params, "low", 0.0)
        hi = _fp(params, "high", 1.0)
        if hi <= lo:
            raise ValidationError("Uniform upper bound must be > lower bound.")
        return sp_stats.uniform(loc=lo, scale=hi - lo), False, f"Uniform, low={lo:g}, high={hi:g}", None, None, None

    if d == "exponential":
        scale = _fp(params, "scale", 1.0)
        thresh = _fp(params, "threshold", 0.0)
        if scale <= 0:
            raise ValidationError("Exponential scale/mean must be > 0.")
        sub = f"Exponential, scale={scale:g}" + (f", thresh={thresh:g}" if thresh != 0 else "")
        return sp_stats.expon(loc=thresh, scale=scale), False, sub, thresh, None, None

    if d == "weibull":
        shape = _fp(params, "shape", 2.0)
        scale = _fp(params, "scale", 1.0)
        thresh = _fp(params, "threshold", 0.0)
        if shape <= 0 or scale <= 0:
            raise ValidationError("Weibull shape and scale must be > 0.")
        sub = f"Weibull, shape={shape:g}, scale={scale:g}" + (f", thresh={thresh:g}" if thresh != 0 else "")
        return sp_stats.weibull_min(c=shape, loc=thresh, scale=scale), False, sub, thresh, None, None

    if d == "gamma":
        shape = _fp(params, "shape", 2.0)
        scale = _fp(params, "scale", 1.0)
        thresh = _fp(params, "threshold", 0.0)
        if shape <= 0 or scale <= 0:
            raise ValidationError("Gamma shape and scale must be > 0.")
        sub = f"Gamma, shape={shape:g}, scale={scale:g}" + (f", thresh={thresh:g}" if thresh != 0 else "")
        return sp_stats.gamma(a=shape, loc=thresh, scale=scale), False, sub, thresh, None, None

    if d == "beta":
        a = _fp(params, "a", 2.0)
        b = _fp(params, "b", 2.0)
        if a <= 0 or b <= 0:
            raise ValidationError("Beta parameters must be > 0.")
        return sp_stats.beta(a=a, b=b), False, f"Beta, α={a:g}, β={b:g}", 0.0, None, None

    if d == "lognormal":
        loc_mu = _fp(params, "loc", 0.0)
        scale_sd = _fp(params, "scale", 1.0)
        thresh = _fp(params, "threshold", 0.0)
        if scale_sd <= 0:
            raise ValidationError("Lognormal scale (sigma) must be > 0.")
        sub = f"Lognormal, loc={loc_mu:g}, scale={scale_sd:g}" + (f", thresh={thresh:g}" if thresh != 0 else "")
        return (
            sp_stats.lognorm(s=scale_sd, loc=thresh, scale=float(math.exp(loc_mu))),
            False,
            sub,
            thresh,
            None,
            None,
        )

    if d == "loglogistic":
        thresh = _fp(params, "threshold", 0.0)
        if "loc" not in params and "shape" in params:
            # Backward-compatible legacy shape/scale signature
            shape = _fp(params, "shape", 2.0)
            scale = _fp(params, "scale", 1.0)
            if shape <= 0 or scale <= 0:
                raise ValidationError("Loglogistic shape and scale must be > 0.")
            sub = f"Loglogistic, shape={shape:g}, scale={scale:g}" + (f", thresh={thresh:g}" if thresh != 0 else "")
            return sp_stats.fisk(c=shape, loc=thresh, scale=scale), False, sub, thresh, None, None

        # Minitab parameterization: Y = ln(X - threshold) ~ Logistic(loc=mu, scale=sigma)
        loc_mu = _fp(params, "loc", 0.0)
        scale_sig = _fp(params, "scale", 1.0)
        if scale_sig <= 0:
            raise ValidationError("Loglogistic scale must be > 0.")
        sub = f"Loglogistic, loc={loc_mu:g}, scale={scale_sig:g}" + (f", thresh={thresh:g}" if thresh != 0 else "")
        return (
            sp_stats.fisk(c=1.0 / scale_sig, loc=thresh, scale=float(math.exp(loc_mu))),
            False,
            sub,
            thresh,
            None,
            None,
        )

    if d == "logistic":
        loc = _fp(params, "loc", 0.0)
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Logistic scale must be > 0.")
        return sp_stats.logistic(loc=loc, scale=scale), False, f"Logistic, loc={loc:g}, scale={scale:g}", None, None, None

    if d == "laplace":
        loc = _fp(params, "loc", 0.0)
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Laplace scale must be > 0.")
        return sp_stats.laplace(loc=loc, scale=scale), False, f"Laplace, loc={loc:g}, scale={scale:g}", None, None, None

    if d == "cauchy":
        loc = _fp(params, "loc", 0.0)
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Cauchy scale must be > 0.")
        return sp_stats.cauchy(loc=loc, scale=scale), False, f"Cauchy, loc={loc:g}, scale={scale:g}", None, None, None

    if d == "lev":
        loc = _fp(params, "loc", 0.0)
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Largest Extreme Value scale must be > 0.")
        return sp_stats.gumbel_r(loc=loc, scale=scale), False, f"Largest Extreme Value, loc={loc:g}, scale={scale:g}", None, None, None

    if d == "sev":
        loc = _fp(params, "loc", 0.0)
        scale = _fp(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Smallest Extreme Value scale must be > 0.")
        return sp_stats.gumbel_l(loc=loc, scale=scale), False, f"Smallest Extreme Value, loc={loc:g}, scale={scale:g}", None, None, None

    if d == "triangular":
        lo = _fp(params, "low", 0.0)
        mode = _fp(params, "mode", 0.5)
        hi = _fp(params, "high", 1.0)
        if not (lo <= mode <= hi) or hi <= lo:
            raise ValidationError("Triangular requires lower <= mode <= upper and upper > lower.")
        c = (mode - lo) / (hi - lo)
        return sp_stats.triang(c=c, loc=lo, scale=hi - lo), False, f"Triangular, low={lo:g}, mode={mode:g}, high={hi:g}", None, None, None

    if d == "binomial":
        raw_n = params.get("trials", params.get("n", 10.0))
        trials = int(float(raw_n))
        p = _fp(params, "p", 0.5)
        if trials < 1 or not (0.0 <= p <= 1.0):
            raise ValidationError("Binomial requires trials >= 1 and p in [0, 1].")
        return sp_stats.binom(n=trials, p=p), True, f"Binomial, n={trials}, p={p:g}", None, 0, trials

    if d == "poisson":
        mu = _fp(params, "mean", 5.0)
        if mu <= 0:
            raise ValidationError("Poisson mean must be > 0.")
        return sp_stats.poisson(mu=mu), True, f"Poisson, μ={mu:g}", None, 0, None

    if d == "geometric":
        p = _fp(params, "p", 0.5)
        mode = _str_param(params, "count_mode", "trials")
        if not (0.0 < p <= 1.0):
            raise ValidationError("Geometric p must be in (0, 1].")
        if mode == "nonevents":
            return sp_stats.geom(p=p, loc=-1), True, f"Geometric (Non-events), p={p:g}", None, 0, None
        return sp_stats.geom(p=p), True, f"Geometric (Trials), p={p:g}", None, 1, None

    if d == "negbinomial":
        r = _fp(params, "r", 5.0)
        p = _fp(params, "p", 0.5)
        mode = _str_param(params, "count_mode", "nonevents")
        if r <= 0 or not (0.0 < p <= 1.0):
            raise ValidationError("Negative Binomial requires r > 0 and p in (0, 1].")
        if mode == "trials":
            r_int = int(round(r))
            if r_int < 1 or abs(r - r_int) > 1e-9:
                raise ValidationError("Negative Binomial (Total trials) requires integer events r >= 1.")
            return sp_stats.nbinom(n=r_int, p=p, loc=r_int), True, f"Negative Binomial (Trials), r={r_int}, p={p:g}", None, r_int, None
        return sp_stats.nbinom(n=r, p=p), True, f"Negative Binomial (Non-events), r={r:g}, p={p:g}", None, 0, None

    if d == "hypergeometric":
        pop_n = int(_fp(params, "pop_n", 50.0))
        m_good = int(_fp(params, "m_good", 20.0))
        samp_n = int(_fp(params, "sample_n", 10.0))
        if pop_n < 1 or m_good < 0 or m_good > pop_n or samp_n < 1 or samp_n > pop_n:
            raise ValidationError("Hypergeometric requires 0 <= M <= N and 1 <= n <= N.")
        lo_sup = max(0, samp_n + m_good - pop_n)
        hi_sup = min(samp_n, m_good)
        return (
            sp_stats.hypergeom(M=pop_n, n=m_good, N=samp_n),
            True,
            f"Hypergeometric, N={pop_n}, M={m_good}, n={samp_n}",
            None,
            lo_sup,
            hi_sup,
        )

    if d == "integer":
        lo = int(_fp(params, "low", 1.0))
        hi = int(_fp(params, "high", 10.0))
        if hi < lo:
            raise ValidationError("Integer upper bound must be >= lower bound.")
        return sp_stats.randint(low=lo, high=hi + 1), True, f"Integer, low={lo}, high={hi}", None, lo, hi

    if d == "discrete":
        raw_vals = params.get("values")
        raw_probs = params.get("probs")
        if (
            not isinstance(raw_vals, Sequence)
            or not isinstance(raw_probs, Sequence)
            or isinstance(raw_vals, (str, bytes))
            or len(raw_vals) == 0
            or len(raw_vals) != len(raw_probs)
        ):
            raise ValidationError("Discrete distribution requires equal-length non-empty Values and Probabilities.")
        vals = [float(v) for v in raw_vals]
        probs = [float(pr) for pr in raw_probs]
        if any(not math.isfinite(v) for v in vals) or any(not math.isfinite(pr) or pr < 0 for pr in probs):
            raise ValidationError("Discrete values and probabilities must be finite and probabilities >= 0.")
        total_p = sum(probs)
        if abs(total_p - 1.0) > 1e-4:
            raise ValidationError(f"Discrete probabilities must sum to 1.0 (got {total_p:.6g}).")
        dist = _CustomDiscreteDist(vals, probs)
        return dist, True, f"Discrete ({len(dist.xk)} values)", None, None, None

    raise ValidationError(f"Unsupported distribution '{distribution}'.")


def evaluate_probability_distribution(
    distribution: str,
    func_mode: ProbFuncMode = "cdf",
    params: Mapping[str, Any] | None = None,
    values: Sequence[Any] | None = None,
    input_constant: float | None = None,
    precision: int | None = None,
) -> dict[str, Any]:
    """Compute exact PDF/PMF, CDF P(X <= x), or Inverse CDF quantile values."""
    dist, is_discrete, desc, _thresh, _min_s, _max_s = build_probability_distribution(distribution, params or {})
    store_digits = max(1, min(12, int(precision))) if precision is not None else 10
    display_digits = max(1, min(12, int(precision))) if precision is not None else 7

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

        extra_row: dict[str, Any] = {}
        if func_mode == "invcdf":
            if x < 0.0 or x > 1.0:
                raise ValidationError(f"Cumulative probability at row {idx + 1} ({x}) must be in [0, 1].")
            y = float(dist.ppf(x))
            if is_discrete and np.isfinite(y):
                p_up = float(dist.cdf(y))
                extra_row["actual_cdf"] = p_up
                extra_row["upper_x"] = y
                extra_row["upper_cdf"] = p_up
                if abs(p_up - x) > 1e-12:
                    y_lo: float | None = None
                    if isinstance(dist, _CustomDiscreteDist):
                        k_pos = int(np.searchsorted(dist.xk, y, side="left"))
                        if k_pos > 0:
                            y_lo = float(dist.xk[k_pos - 1])
                    else:
                        cand_lo = y - 1.0
                        if _min_s is None or cand_lo >= float(_min_s):
                            y_lo = cand_lo
                    if y_lo is not None:
                        p_lo = float(dist.cdf(y_lo))
                        extra_row["lower_x"] = y_lo
                        extra_row["lower_cdf"] = p_lo
        elif func_mode == "cdf":
            y = float(dist.cdf(x))
        elif func_mode == "pdf":
            if is_discrete:
                if isinstance(dist, _CustomDiscreteDist):
                    y = float(dist.pmf(x))
                else:
                    xi = int(round(x))
                    y = float(dist.pmf(xi)) if abs(x - xi) < 1e-9 else 0.0
            else:
                y = float(dist.pdf(x))
        else:
            raise ValidationError(f"Unsupported probability function mode '{func_mode}'.")

        val_out = float(y) if np.isfinite(y) else None
        rows.append({"x": float(x), "result": val_out, **extra_row})
        stored_values.append("*" if val_out is None else str(round(val_out, store_digits)))

    mode_label = (
        ("Probability P(X = x)" if is_discrete else "Probability Density f(x)")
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
        "precision": display_digits,
        "rows": rows,
        "values": stored_values,
    }
