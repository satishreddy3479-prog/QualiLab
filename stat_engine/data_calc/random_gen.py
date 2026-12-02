"""Complete Random Data generator (Sample From Columns + all 26 statistical distributions)."""

from __future__ import annotations

from typing import Any, Literal, Mapping, Sequence

import numpy as np
from scipy import stats as sp_stats

from stat_engine.core.validation import ValidationError, is_missing
from stat_engine.data_calc.rng_state import get_rng

RandomDistName = Literal[
    "chi2",
    "normal",
    "mvn",
    "f",
    "t",
    "uniform",
    "bernoulli",
    "binomial",
    "geometric",
    "negbinomial",
    "hypergeometric",
    "discrete",
    "integer",
    "poisson",
    "beta",
    "cauchy",
    "exponential",
    "gamma",
    "laplace",
    "lev",
    "logistic",
    "loglogistic",
    "lognormal",
    "sev",
    "triangular",
    "weibull",
]


def sample_from_columns(
    columns: Sequence[Sequence[Any]],
    n: int,
    replace: bool = False,
    seed: int | None = None,
) -> dict[str, Any]:
    """Randomly sample n rows (with or without replacement) across linked columns."""
    if not columns:
        raise ValidationError("Select at least 1 column to sample from.")
    if n < 1 or n > 100_000:
        raise ValidationError("Sample size n must be between 1 and 100,000.")

    # Determine populated length across selected columns
    max_len = 0
    for col in columns:
        end = len(col)
        while end > 0 and str(col[end - 1]).strip() == "":
            end -= 1
        max_len = max(max_len, end)
    if max_len == 0:
        raise ValidationError("Selected columns contain no data rows.")
    if not replace and n > max_len:
        raise ValidationError(
            f"Cannot sample {n} rows without replacement from {max_len} available rows."
        )

    rng = get_rng(seed)
    chosen_idx = rng.choice(max_len, size=n, replace=replace)
    sampled_cols = [
        ["*" if i >= len(col) or is_missing(col[i]) else str(col[i]) for i in chosen_idx]
        for col in columns
    ]
    return {"n": n, "replace": replace, "columns": sampled_cols}


def _f(params: Mapping[str, Any], key: str, default: float | None = None) -> float:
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


def generate_random_distribution(
    n: int,
    distribution: RandomDistName,
    params: Mapping[str, Any],
    seed: int | None = None,
) -> dict[str, Any]:
    """Generate deterministic NumPy/SciPy random samples for all 26 supported distributions."""
    if n < 1 or n > 100_000:
        raise ValidationError("Row count n must be between 1 and 100,000.")
    rng = get_rng(seed)

    if distribution == "normal":
        mu = _f(params, "mean", 0.0)
        sd = _f(params, "stdev", 1.0)
        if sd <= 0:
            raise ValidationError("Normal StDev must be > 0.")
        return {"columns": [rng.normal(loc=mu, scale=sd, size=n).tolist()]}

    if distribution == "mvn":
        raw_means = params.get("means")
        raw_cov = params.get("cov")
        if not isinstance(raw_means, Sequence) or isinstance(raw_means, (str, bytes)) or len(raw_means) < 2:
            raise ValidationError("Multivariate Normal requires at least 2 mean values.")
        means = np.asarray([float(v) for v in raw_means], dtype=np.float64)
        k = means.size
        cov = np.asarray(raw_cov, dtype=np.float64)
        if cov.shape != (k, k):
            raise ValidationError(f"Covariance matrix must be {k}x{k}.")
        if not np.all(np.isfinite(means)) or not np.all(np.isfinite(cov)):
            raise ValidationError("Means and covariance entries must be finite.")
        if not np.allclose(cov, cov.T, atol=1e-10):
            raise ValidationError("Covariance matrix must be symmetric.")
        eigvals = np.linalg.eigvalsh(cov)
        if np.min(eigvals) < -1e-10:
            raise ValidationError("Covariance matrix must be positive semidefinite.")
        samples = rng.multivariate_normal(means, cov, size=n)
        return {"columns": [samples[:, j].tolist() for j in range(k)]}

    if distribution == "chi2":
        df = _f(params, "df", 1.0)
        nc = _f(params, "nc", 0.0)
        if df <= 0:
            raise ValidationError("Chi-Square df must be > 0.")
        if nc < 0:
            raise ValidationError("Chi-Square noncentrality parameter must be >= 0.")
        if nc <= 1e-12:
            return {"columns": [rng.chisquare(df=df, size=n).tolist()]}
        return {"columns": [sp_stats.ncx2.rvs(df=df, nc=nc, size=n, random_state=rng).tolist()]}

    if distribution == "f":
        dfn = _f(params, "dfn", 2.0)
        dfd = _f(params, "dfd", 10.0)
        nc = _f(params, "nc", 0.0)
        if dfn <= 0 or dfd <= 0:
            raise ValidationError("F distribution degrees of freedom must be > 0.")
        if nc < 0:
            raise ValidationError("F noncentrality parameter must be >= 0.")
        if nc <= 1e-12:
            return {"columns": [rng.f(dfnum=dfn, dfden=dfd, size=n).tolist()]}
        return {"columns": [sp_stats.ncf.rvs(dfn=dfn, dfd=dfd, nc=nc, size=n, random_state=rng).tolist()]}

    if distribution == "t":
        df = _f(params, "df", 5.0)
        nc = _f(params, "nc", 0.0)
        if df <= 0:
            raise ValidationError("Student's t df must be > 0.")
        if abs(nc) <= 1e-12:
            return {"columns": [rng.standard_t(df=df, size=n).tolist()]}
        return {"columns": [sp_stats.nct.rvs(df=df, nc=nc, size=n, random_state=rng).tolist()]}

    if distribution == "uniform":
        lo = _f(params, "low", 0.0)
        hi = _f(params, "high", 1.0)
        if hi <= lo:
            raise ValidationError("Uniform upper bound must be > lower bound.")
        return {"columns": [rng.uniform(low=lo, high=hi, size=n).tolist()]}

    if distribution == "bernoulli":
        p = _f(params, "p", 0.5)
        if not (0.0 <= p <= 1.0):
            raise ValidationError("Bernoulli event probability p must be in [0, 1].")
        return {"columns": [rng.binomial(n=1, p=p, size=n).tolist()]}

    if distribution == "binomial":
        trials = int(_f(params, "trials", 10.0))
        p = _f(params, "p", 0.5)
        if trials < 1 or not (0.0 <= p <= 1.0):
            raise ValidationError("Binomial requires trials >= 1 and p in [0, 1].")
        return {"columns": [rng.binomial(n=trials, p=p, size=n).tolist()]}

    if distribution == "geometric":
        p = _f(params, "p", 0.5)
        mode = str(params.get("count_mode", "trials")).strip().lower()
        if not (0.0 < p <= 1.0):
            raise ValidationError("Geometric event probability p must be in (0, 1].")
        draws = rng.geometric(p=p, size=n)
        if mode == "nonevents":
            draws = draws - 1
        return {"columns": [draws.tolist()]}

    if distribution == "negbinomial":
        r = _f(params, "r", 5.0)
        p = _f(params, "p", 0.5)
        mode = str(params.get("count_mode", "nonevents")).strip().lower()
        if r <= 0 or not (0.0 < p <= 1.0):
            raise ValidationError("Negative Binomial requires r > 0 and p in (0, 1].")
        if mode == "trials":
            r_int = int(round(r))
            if r_int < 1 or abs(r - r_int) > 1e-9:
                raise ValidationError("Negative Binomial (Total trials) requires integer events r >= 1.")
            return {"columns": [(r_int + rng.negative_binomial(n=r_int, p=p, size=n)).tolist()]}
        return {"columns": [rng.negative_binomial(n=r, p=p, size=n).tolist()]}

    if distribution == "hypergeometric":
        pop_n = int(_f(params, "pop_n", 50.0))
        m_good = int(_f(params, "m_good", 20.0))
        samp_n = int(_f(params, "sample_n", 10.0))
        if pop_n < 1 or m_good < 0 or m_good > pop_n or samp_n < 1 or samp_n > pop_n:
            raise ValidationError("Hypergeometric requires 0 <= M <= N and 1 <= n <= N.")
        ngood = m_good
        nbad = pop_n - m_good
        return {"columns": [rng.hypergeometric(ngood=ngood, nbad=nbad, nsample=samp_n, size=n).tolist()]}

    if distribution == "discrete":
        raw_vals = params.get("values")
        raw_probs = params.get("probs")
        if (
            not isinstance(raw_vals, Sequence)
            or not isinstance(raw_probs, Sequence)
            or isinstance(raw_vals, (str, bytes))
            or len(raw_vals) == 0
            or len(raw_vals) != len(raw_probs)
        ):
            raise ValidationError("Discrete distribution requires equal-length non-empty values and probabilities.")
        vals = np.asarray([float(v) for v in raw_vals], dtype=np.float64)
        probs = np.asarray([float(p) for p in raw_probs], dtype=np.float64)
        if np.any(probs < 0) or not np.isfinite(probs).all() or abs(float(np.sum(probs)) - 1.0) > 1e-4:
            raise ValidationError("Discrete probabilities must be >= 0 and sum to 1.0.")
        probs = probs / float(np.sum(probs))
        return {"columns": [rng.choice(vals, size=n, p=probs).tolist()]}

    if distribution == "integer":
        lo = int(_f(params, "low", 1.0))
        hi = int(_f(params, "high", 10.0))
        if hi < lo:
            raise ValidationError("Integer upper bound must be >= lower bound.")
        return {"columns": [rng.integers(low=lo, high=hi + 1, size=n).tolist()]}

    if distribution == "poisson":
        lam = _f(params, "mean", 5.0)
        if lam <= 0:
            raise ValidationError("Poisson mean must be > 0.")
        return {"columns": [rng.poisson(lam=lam, size=n).tolist()]}

    if distribution == "beta":
        a = _f(params, "a", 2.0)
        b = _f(params, "b", 2.0)
        if a <= 0 or b <= 0:
            raise ValidationError("Beta shape parameters must be > 0.")
        return {"columns": [rng.beta(a=a, b=b, size=n).tolist()]}

    if distribution == "cauchy":
        loc = _f(params, "loc", 0.0)
        scale = _f(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Cauchy scale must be > 0.")
        return {"columns": [sp_stats.cauchy.rvs(loc=loc, scale=scale, size=n, random_state=rng).tolist()]}

    if distribution == "exponential":
        scale = _f(params, "scale", 1.0)
        thresh = _f(params, "threshold", 0.0)
        if scale <= 0:
            raise ValidationError("Exponential scale/mean must be > 0.")
        return {"columns": [(thresh + rng.exponential(scale=scale, size=n)).tolist()]}

    if distribution == "gamma":
        shape = _f(params, "shape", 2.0)
        scale = _f(params, "scale", 1.0)
        thresh = _f(params, "threshold", 0.0)
        if shape <= 0 or scale <= 0:
            raise ValidationError("Gamma shape and scale must be > 0.")
        return {"columns": [(thresh + rng.gamma(shape=shape, scale=scale, size=n)).tolist()]}

    if distribution == "laplace":
        loc = _f(params, "loc", 0.0)
        scale = _f(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Laplace scale must be > 0.")
        return {"columns": [rng.laplace(loc=loc, scale=scale, size=n).tolist()]}

    if distribution == "lev":
        loc = _f(params, "loc", 0.0)
        scale = _f(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Largest Extreme Value scale must be > 0.")
        return {"columns": [sp_stats.gumbel_r.rvs(loc=loc, scale=scale, size=n, random_state=rng).tolist()]}

    if distribution == "logistic":
        loc = _f(params, "loc", 0.0)
        scale = _f(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Logistic scale must be > 0.")
        return {"columns": [rng.logistic(loc=loc, scale=scale, size=n).tolist()]}

    if distribution == "loglogistic":
        thresh = _f(params, "threshold", 0.0)
        if "loc" not in params and "shape" in params:
            shape = _f(params, "shape", 2.0)
            scale = _f(params, "scale", 1.0)
            if shape <= 0 or scale <= 0:
                raise ValidationError("Loglogistic shape and scale must be > 0.")
            return {"columns": [sp_stats.fisk.rvs(shape, loc=thresh, scale=scale, size=n, random_state=rng).tolist()]}
        loc_mu = _f(params, "loc", 0.0)
        scale_sig = _f(params, "scale", 1.0)
        if scale_sig <= 0:
            raise ValidationError("Loglogistic scale must be > 0.")
        return {"columns": [sp_stats.fisk.rvs(1.0 / scale_sig, loc=thresh, scale=float(np.exp(loc_mu)), size=n, random_state=rng).tolist()]}

    if distribution == "lognormal":
        loc_mu = _f(params, "loc", 0.0)
        scale_sd = _f(params, "scale", 1.0)
        thresh = _f(params, "threshold", 0.0)
        if scale_sd <= 0:
            raise ValidationError("Lognormal scale (sigma) must be > 0.")
        return {"columns": [(thresh + rng.lognormal(mean=loc_mu, sigma=scale_sd, size=n)).tolist()]}

    if distribution == "sev":
        loc = _f(params, "loc", 0.0)
        scale = _f(params, "scale", 1.0)
        if scale <= 0:
            raise ValidationError("Smallest Extreme Value scale must be > 0.")
        return {"columns": [sp_stats.gumbel_l.rvs(loc=loc, scale=scale, size=n, random_state=rng).tolist()]}

    if distribution == "triangular":
        lo = _f(params, "low", 0.0)
        mode = _f(params, "mode", 0.5)
        hi = _f(params, "high", 1.0)
        if not (lo <= mode <= hi) or hi <= lo:
            raise ValidationError("Triangular requires lower <= mode <= upper and upper > lower.")
        return {"columns": [rng.triangular(left=lo, mode=mode, right=hi, size=n).tolist()]}

    if distribution == "weibull":
        shape = _f(params, "shape", 2.0)
        scale = _f(params, "scale", 1.0)
        thresh = _f(params, "threshold", 0.0)
        if shape <= 0 or scale <= 0:
            raise ValidationError("Weibull shape and scale must be > 0.")
        return {"columns": [(thresh + scale * rng.weibull(a=shape, size=n)).tolist()]}

    raise ValidationError(f"Unsupported distribution '{distribution}'.")
