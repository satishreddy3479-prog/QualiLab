"""Additive statistical visualization computations for the 24-item Minitab Graph Suite.

Reuses verified stat_engine AD / validation helpers and SciPy exact distributions
without modifying any files inside stat_engine/.
"""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.capability.nonnormal import _anderson_darling_from_cdf, _fit_single_dist
from stat_engine.core.validation import ValidationError, parse_numeric_series
from stat_engine.descriptive.stats import anderson_darling_normal


def _weibull_percentile(sorted_arr: np.ndarray, p: float) -> float:
    """Minitab (n + 1) * p Weibull percentile."""
    n = int(sorted_arr.size)
    if n == 0:
        raise ValidationError("Cannot compute percentile of empty array.")
    if n == 1:
        return float(sorted_arr[0])
    pos = (n + 1) * p
    if pos <= 1.0:
        return float(sorted_arr[0])
    if pos >= n:
        return float(sorted_arr[-1])
    lo = int(math.floor(pos)) - 1
    frac = pos - math.floor(pos)
    return float(sorted_arr[lo] + frac * (sorted_arr[lo + 1] - sorted_arr[lo]))


def compute_stem_and_leaf(
    values: Sequence[Any],
    variable_name: str = "Data",
    increment: float | None = None,
) -> dict[str, Any]:
    """Compute Minitab-style Stem-and-Leaf table with exact cumulative depths and Leaf Unit."""
    arr, n_missing = parse_numeric_series(
        values,
        column_label=variable_name,
        min_valid=2,
        require_nonzero_variance=False,
    )
    n = int(arr.size)
    x_sorted = np.sort(arr)
    q1 = _weibull_percentile(x_sorted, 0.25)
    median = _weibull_percentile(x_sorted, 0.50)
    q3 = _weibull_percentile(x_sorted, 0.75)

    span = float(x_sorted[-1] - x_sorted[0])
    if increment is not None and increment > 0:
        step = float(increment)
    else:
        if span <= 1e-12:
            mag = 10.0 ** math.floor(math.log10(max(abs(float(x_sorted[0])), 1e-6)))
            step = mag
        else:
            raw_step = span / 10.0
            pow10 = 10.0 ** math.floor(math.log10(raw_step))
            ratio = raw_step / pow10
            if ratio <= 1.5:
                step = 1.0 * pow10
            elif ratio <= 3.5:
                step = 2.0 * pow10
            elif ratio <= 7.5:
                step = 5.0 * pow10
            else:
                step = 10.0 * pow10

    # Determine leaf unit (one order of magnitude below stem step's base power, matching Minitab)
    stem_pow10 = 10.0 ** math.floor(math.log10(step))
    ratio_to_pow = round(step / stem_pow10, 6)
    if abs(ratio_to_pow - 1.0) < 1e-4:
        leaf_unit = stem_pow10 / 10.0
        sub_per_ten = 1
    elif abs(ratio_to_pow - 2.0) < 1e-4:
        leaf_unit = stem_pow10 / 10.0
        sub_per_ten = 5
    elif abs(ratio_to_pow - 5.0) < 1e-4:
        leaf_unit = stem_pow10 / 10.0
        sub_per_ten = 2
    else:
        leaf_unit = step / 10.0
        sub_per_ten = 1

    # Map each observation cleanly via truncation toward zero relative to leaf_unit (Minitab convention)
    scale_base = stem_pow10 * 10.0 if sub_per_ten > 1 else stem_pow10
    min_bin = int(math.floor((float(x_sorted[0]) + 1e-12) / step))
    max_bin = int(math.floor((float(x_sorted[-1]) + 1e-12) / step))
    if max_bin - min_bin > 60:
        # Coarsen step if range is huge so table remains compact
        step = step * 10.0
        stem_pow10 = 10.0 ** math.floor(math.log10(step))
        leaf_unit = stem_pow10 / 10.0
        sub_per_ten = 1
        min_bin = int(math.floor((float(x_sorted[0]) + 1e-12) / step))
        max_bin = int(math.floor((float(x_sorted[-1]) + 1e-12) / step))

    bins: dict[int, list[int]] = {b: [] for b in range(min_bin, max_bin + 1)}
    for val in x_sorted:
        b = int(math.floor((float(val) + 1e-12) / step))
        b = max(min_bin, min(max_bin, b))
        digit = int(math.floor(abs(float(val) / leaf_unit + 1e-9))) % 10
        bins[b].append(digit)

    # Determine which bin contains the median
    med_bin = int(math.floor((median + 1e-12) / step))
    med_bin = max(min_bin, min(max_bin, med_bin))

    cum_top = 0
    rows_temp: list[dict[str, Any]] = []
    ordered_bins = list(range(min_bin, max_bin + 1))
    total_counts = [len(bins[b]) for b in ordered_bins]

    # Prefix & suffix counts for exact Minitab depth column
    prefix = []
    acc = 0
    for c in total_counts:
        acc += c
        prefix.append(acc)
    suffix = [0] * len(total_counts)
    acc = 0
    for idx in range(len(total_counts) - 1, -1, -1):
        acc += total_counts[idx]
        suffix[idx] = acc

    med_idx = ordered_bins.index(med_bin)
    formatted_lines: list[str] = [
        f"Stem-and-Leaf Display: {variable_name}",
        f"Stem-and-leaf of {variable_name}   N = {n}" + (f"   N* = {n_missing}" if n_missing else ""),
        f"Leaf Unit = {leaf_unit:g}",
        "",
    ]

    stem_rows: list[dict[str, Any]] = []
    for idx, b in enumerate(ordered_bins):
        leaves = sorted(bins[b]) if b >= 0 else sorted(bins[b], reverse=True)
        count = len(leaves)
        if idx < med_idx:
            depth_str = str(prefix[idx]) if count > 0 else ""
            depth_val = prefix[idx]
        elif idx == med_idx:
            depth_str = f"({count})"
            depth_val = count
        else:
            depth_str = str(suffix[idx]) if count > 0 else ""
            depth_val = suffix[idx]

        stem_val = round(b * step, 10)
        if sub_per_ten == 1:
            stem_label = str(int(math.floor((b * step) / stem_pow10 + 1e-9)))
        else:
            stem_label = f"{stem_val:g}"

        leaves_str = "".join(str(d) for d in leaves)
        formatted_lines.append(f"{depth_str:>6}  {stem_label:>6}  {leaves_str}")
        stem_rows.append(
            {
                "stem_label": stem_label,
                "bin_start": stem_val,
                "leaves": leaves,
                "count": count,
                "depth": depth_str,
                "depth_num": depth_val,
                "is_median": idx == med_idx,
            }
        )

    return {
        "variable": variable_name,
        "n": n,
        "n_missing": n_missing,
        "leaf_unit": leaf_unit,
        "increment": step,
        "quartiles": {"q1": q1, "median": median, "q3": q3},
        "stems": stem_rows,
        "text_lines": formatted_lines,
    }


def compute_multi_probability_plot(
    values: Sequence[Any],
    variable_name: str = "Data",
    distribution: Literal["normal", "weibull", "lognormal", "exponential"] = "normal",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Compute Minitab-style Probability Plot for Normal, Weibull, Lognormal, or Exponential.

    Uses exact Benard median ranks (i - 0.3)/(n + 0.4), Beta order-statistic 95% confidence bands,
    and verified stat_engine Anderson-Darling metrics.
    """
    arr, n_missing = parse_numeric_series(
        values,
        column_label=variable_name,
        min_valid=4,
        require_nonzero_variance=True,
    )
    if not (0.5 < confidence < 0.9999):
        raise ValidationError("Confidence level must be between 0.50 and 0.9999.")

    x_sorted = np.sort(arr)
    n = int(arr.size)
    i = np.arange(1, n + 1, dtype=np.float64)
    p_ranks = (i - 0.3) / (n + 0.4)
    z_ranks = stats.norm.ppf(p_ranks)

    alpha = 1.0 - confidence
    p_low = stats.beta.ppf(alpha / 2.0, i, n - i + 1)
    p_high = stats.beta.ppf(1.0 - alpha / 2.0, i, n - i + 1)

    p_line_lo = min(0.001, float(p_ranks[0]))
    p_line_hi = max(0.999, float(p_ranks[-1]))

    if distribution == "normal":
        ad_res = anderson_darling_normal(arr)
        mu = float(np.mean(arr))
        sigma = float(np.std(arr, ddof=1))
        dist = stats.norm(loc=mu, scale=sigma)
        ad_stat = ad_res.a2_adjusted
        p_val = ad_res.p_value
        params = {"mean": mu, "stdev": sigma}
        z_fit = np.linspace(float(stats.norm.ppf(p_line_lo)), float(stats.norm.ppf(p_line_hi)), 120)
        x_fit = dist.ppf(stats.norm.cdf(z_fit))
        band_x_low = dist.ppf(p_low)
        band_x_high = dist.ppf(p_high)
    else:
        fit = _fit_single_dist(arr, distribution)
        params = fit["params"]
        ad_stat = float(fit["ad"])
        p_val = fit["ks_p_value"]
        if distribution == "weibull":
            dist = stats.weibull_min(c=params["shape"], loc=0, scale=params["scale"])
        elif distribution == "lognormal":
            dist = stats.lognorm(s=params["scale_sigma"], loc=0, scale=math.exp(params["location_mu"]))
        elif distribution == "exponential":
            dist = stats.expon(loc=0, scale=params["scale_mean"])
        else:
            raise ValidationError(f"Unsupported distribution '{distribution}'.")

        z_fit = np.linspace(float(stats.norm.ppf(p_line_lo)), float(stats.norm.ppf(p_line_hi)), 120)
        x_fit = dist.ppf(stats.norm.cdf(z_fit))
        band_x_low = dist.ppf(p_low)
        band_x_high = dist.ppf(p_high)

    return {
        "variable": variable_name,
        "distribution": distribution,
        "n": n,
        "n_missing": n_missing,
        "params": params,
        "anderson_darling": {
            "ad": float(ad_stat),
            "p_value": float(p_val) if p_val is not None else None,
        },
        "points": {
            "x": x_sorted.tolist(),
            "percent": (p_ranks * 100.0).tolist(),
            "z": z_ranks.tolist(),
        },
        "fit_line": {
            "x": x_fit.tolist(),
            "percent": (stats.norm.cdf(z_fit) * 100.0).tolist(),
            "z": z_fit.tolist(),
        },
        "confidence_bands": {
            "confidence": confidence,
            "z": z_ranks.tolist(),
            "percent": (p_ranks * 100.0).tolist(),
            "x_low": band_x_low.tolist(),
            "x_high": band_x_high.tolist(),
        },
    }


def _resolve_plot_dist(
    distribution: str, params: dict[str, Any]
) -> tuple[Any, bool, float, float, str, int | None, int | None]:
    """Resolve SciPy distribution, plotting window, and human subtitle for all supported distributions."""
    d = distribution.lower()

    def _p(key: str, default: float) -> float:
        return float(params.get(key, default))

    if d == "normal":
        mu, sd = _p("mean", 0.0), _p("stdev", 1.0)
        if sd <= 0:
            raise ValidationError("Normal stdev must be > 0.")
        dist = stats.norm(loc=mu, scale=sd)
        return dist, False, mu - 4.0 * sd, mu + 4.0 * sd, f"Normal, μ={mu:g}, σ={sd:g}", None, None

    if d == "t":
        df = _p("df", 10.0)
        if df <= 0:
            raise ValidationError("Student's t df must be > 0.")
        dist = stats.t(df=df)
        x_lo = max(float(dist.ppf(0.0005)), -8.0)
        x_hi = min(float(dist.ppf(0.9995)), 8.0)
        return dist, False, x_lo, x_hi, f"t, df={df:g}", None, None

    if d == "chi2":
        df = _p("df", 5.0)
        if df <= 0:
            raise ValidationError("Chi-Square df must be > 0.")
        dist = stats.chi2(df=df)
        return dist, False, 0.0, float(dist.ppf(0.999)), f"Chi-Square, df={df:g}", None, None

    if d == "f":
        dfn, dfd = _p("dfn", 3.0), _p("dfd", 20.0)
        if dfn <= 0 or dfd <= 0:
            raise ValidationError("F-distribution numerator/denominator df must be > 0.")
        dist = stats.f(dfn=dfn, dfd=dfd)
        return dist, False, 0.0, min(float(dist.ppf(0.995)), 25.0), f"F, df1={dfn:g}, df2={dfd:g}", None, None

    if d == "weibull":
        shape, scale = _p("shape", 2.0), _p("scale", 10.0)
        if shape <= 0 or scale <= 0:
            raise ValidationError("Weibull shape and scale must be > 0.")
        dist = stats.weibull_min(c=shape, loc=0.0, scale=scale)
        return dist, False, 0.0, float(dist.ppf(0.998)), f"Weibull, shape={shape:g}, scale={scale:g}", None, None

    if d == "uniform":
        lo, hi = _p("low", 0.0), _p("high", 1.0)
        if hi <= lo:
            raise ValidationError("Uniform upper bound must be > lower bound.")
        dist = stats.uniform(loc=lo, scale=hi - lo)
        pad = 0.15 * (hi - lo)
        return dist, False, lo - pad, hi + pad, f"Uniform, low={lo:g}, high={hi:g}", None, None

    if d == "exponential":
        scale = _p("scale", 1.0)
        if scale <= 0:
            raise ValidationError("Exponential scale/mean must be > 0.")
        dist = stats.expon(scale=scale)
        return dist, False, 0.0, float(dist.ppf(0.998)), f"Exponential, scale={scale:g}", None, None

    if d == "gamma":
        shape, scale = _p("shape", 2.0), _p("scale", 1.0)
        if shape <= 0 or scale <= 0:
            raise ValidationError("Gamma shape and scale must be > 0.")
        dist = stats.gamma(a=shape, scale=scale)
        return dist, False, 0.0, float(dist.ppf(0.998)), f"Gamma, shape={shape:g}, scale={scale:g}", None, None

    if d == "beta":
        a, b = _p("a", 2.0), _p("b", 2.0)
        if a <= 0 or b <= 0:
            raise ValidationError("Beta parameters must be > 0.")
        dist = stats.beta(a=a, b=b)
        return dist, False, 0.0, 1.0, f"Beta, α={a:g}, β={b:g}", None, None

    if d == "lognormal":
        loc_mu, scale_sd = _p("loc", 0.0), _p("scale", 1.0)
        if scale_sd <= 0:
            raise ValidationError("Lognormal scale (sigma) must be > 0.")
        dist = stats.lognorm(s=scale_sd, scale=float(math.exp(loc_mu)))
        return dist, False, 0.0, float(dist.ppf(0.995)), f"Lognormal, loc={loc_mu:g}, scale={scale_sd:g}", None, None

    if d == "loglogistic":
        shape, scale = _p("shape", 2.0), _p("scale", 1.0)
        if shape <= 0 or scale <= 0:
            raise ValidationError("Loglogistic shape and scale must be > 0.")
        dist = stats.fisk(c=shape, scale=scale)
        return dist, False, 0.0, min(float(dist.ppf(0.992)), scale * 12.0), f"Loglogistic, shape={shape:g}, scale={scale:g}", None, None

    if d == "logistic":
        loc, scale = _p("loc", 0.0), _p("scale", 1.0)
        if scale <= 0:
            raise ValidationError("Logistic scale must be > 0.")
        dist = stats.logistic(loc=loc, scale=scale)
        return dist, False, float(dist.ppf(0.001)), float(dist.ppf(0.999)), f"Logistic, loc={loc:g}, scale={scale:g}", None, None

    if d == "laplace":
        loc, scale = _p("loc", 0.0), _p("scale", 1.0)
        if scale <= 0:
            raise ValidationError("Laplace scale must be > 0.")
        dist = stats.laplace(loc=loc, scale=scale)
        return dist, False, float(dist.ppf(0.001)), float(dist.ppf(0.999)), f"Laplace, loc={loc:g}, scale={scale:g}", None, None

    if d == "cauchy":
        loc, scale = _p("loc", 0.0), _p("scale", 1.0)
        if scale <= 0:
            raise ValidationError("Cauchy scale must be > 0.")
        dist = stats.cauchy(loc=loc, scale=scale)
        return dist, False, loc - 8.0 * scale, loc + 8.0 * scale, f"Cauchy, loc={loc:g}, scale={scale:g}", None, None

    if d == "lev":
        loc, scale = _p("loc", 0.0), _p("scale", 1.0)
        if scale <= 0:
            raise ValidationError("Largest Extreme Value scale must be > 0.")
        dist = stats.gumbel_r(loc=loc, scale=scale)
        return dist, False, float(dist.ppf(0.001)), float(dist.ppf(0.998)), f"Largest Extreme Value, loc={loc:g}, scale={scale:g}", None, None

    if d == "sev":
        loc, scale = _p("loc", 0.0), _p("scale", 1.0)
        if scale <= 0:
            raise ValidationError("Smallest Extreme Value scale must be > 0.")
        dist = stats.gumbel_l(loc=loc, scale=scale)
        return dist, False, float(dist.ppf(0.002)), float(dist.ppf(0.999)), f"Smallest Extreme Value, loc={loc:g}, scale={scale:g}", None, None

    if d == "triangular":
        lo, mode, hi = _p("low", 0.0), _p("mode", 0.5), _p("high", 1.0)
        if not (lo <= mode <= hi) or hi <= lo:
            raise ValidationError("Triangular requires lower <= mode <= upper and upper > lower.")
        dist = stats.triang(c=(mode - lo) / (hi - lo), loc=lo, scale=hi - lo)
        return dist, False, lo, hi, f"Triangular, low={lo:g}, mode={mode:g}, high={hi:g}", None, None

    if d == "binomial":
        n_trials = int(_p("trials", _p("n", 20)))
        p_suc = _p("p", 0.3)
        if n_trials < 1 or not (0.0 < p_suc < 1.0):
            raise ValidationError("Binomial requires n >= 1 and 0 < p < 1.")
        dist = stats.binom(n=n_trials, p=p_suc)
        q_lo = max(0, int(math.floor(float(dist.ppf(0.0002)))) - 1)
        if q_lo <= 2:
            q_lo = 0
        q_hi = min(n_trials, int(math.ceil(float(dist.ppf(0.9998)))) + 1)
        return dist, True, float(q_lo), float(q_hi), f"Binomial, n={n_trials}, p={p_suc:g}", 0, n_trials

    if d == "poisson":
        lam = _p("mean", 5.0)
        if lam <= 0:
            raise ValidationError("Poisson mean (lambda) must be > 0.")
        dist = stats.poisson(mu=lam)
        q_lo = max(0, int(math.floor(float(dist.ppf(0.0002)))) - 1)
        if q_lo <= 2:
            q_lo = 0
        q_hi = max(8, int(math.ceil(float(dist.ppf(0.9998)))) + 1)
        return dist, True, float(q_lo), float(q_hi), f"Poisson, μ={lam:g}", 0, None

    if d == "geometric":
        p_suc = _p("p", 0.5)
        if not (0.0 < p_suc < 1.0):
            raise ValidationError("Geometric p must be in (0, 1).")
        dist = stats.geom(p=p_suc)
        q_hi = max(6, int(math.ceil(float(dist.ppf(0.999)))) + 1)
        return dist, True, 1.0, float(q_hi), f"Geometric, p={p_suc:g}", 1, None

    if d == "negbinomial":
        r_val, p_suc = _p("r", 5.0), _p("p", 0.5)
        if r_val <= 0 or not (0.0 < p_suc < 1.0):
            raise ValidationError("Negative Binomial requires r > 0 and 0 < p < 1.")
        dist = stats.nbinom(n=r_val, p=p_suc)
        q_lo = max(0, int(math.floor(float(dist.ppf(0.0002)))) - 1)
        if q_lo <= 2:
            q_lo = 0
        q_hi = max(8, int(math.ceil(float(dist.ppf(0.9995)))) + 1)
        return dist, True, float(q_lo), float(q_hi), f"Negative Binomial, r={r_val:g}, p={p_suc:g}", 0, None

    if d == "hypergeometric":
        pop_n = int(_p("pop_n", 50))
        m_good = int(_p("m_good", 20))
        samp_n = int(_p("sample_n", 10))
        if pop_n < 1 or m_good < 0 or m_good > pop_n or samp_n < 1 or samp_n > pop_n:
            raise ValidationError("Hypergeometric requires 0 <= M <= N and 1 <= n <= N.")
        dist = stats.hypergeom(M=pop_n, n=m_good, N=samp_n)
        lo_sup = max(0, samp_n + m_good - pop_n)
        hi_sup = min(samp_n, m_good)
        q_lo = max(lo_sup, int(math.floor(float(dist.ppf(0.0002)))) - 1)
        q_hi = min(hi_sup, int(math.ceil(float(dist.ppf(0.9998)))) + 1)
        return dist, True, float(q_lo), float(q_hi), f"Hypergeometric, N={pop_n}, M={m_good}, n={samp_n}", lo_sup, hi_sup

    raise ValidationError(f"Unsupported distribution '{distribution}'.")


def _safe_mean_sd(dist: Any) -> tuple[float | None, float | None]:
    try:
        m = float(dist.mean())
        sd = float(dist.std())
        return (m if math.isfinite(m) else None), (sd if math.isfinite(sd) else None)
    except Exception:
        return None, None


def compute_probability_distribution_plot(
    distribution: str,
    params: dict[str, float],
    shade_mode: Literal["x", "probability"] = "probability",
    tail: Literal["left", "right", "both", "middle"] = "right",
    x1: float | None = None,
    x2: float | None = None,
    prob: float | None = 0.05,
    view_mode: Literal["single", "probability", "vary_params", "two_distributions"] = "probability",
    compare_params: list[dict[str, float]] | None = None,
    second_distribution: str | None = None,
    second_params: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Compute exact PDF/PMF curves/bars and optional shaded probabilities using scipy.stats."""
    dist, is_discrete, x_min, x_max, subtitle, min_supp, max_supp = _resolve_plot_dist(distribution, params)
    mean_v, sd_v = _safe_mean_sd(dist)

    # Multi-curve overlay modes: Vary Parameters or Two Distributions
    if view_mode in ("vary_params", "two_distributions"):
        specs: list[tuple[str, Any, bool, float, float, str, int | None, int | None]] = [
            (distribution, dist, is_discrete, x_min, x_max, subtitle, min_supp, max_supp)
        ]
        if view_mode == "vary_params":
            for extra_p in (compare_params or [])[:3]:
                specs.append((distribution, *_resolve_plot_dist(distribution, extra_p)))
        else:
            d2 = second_distribution or distribution
            p2 = second_params or params
            specs.append((d2, *_resolve_plot_dist(d2, p2)))

        all_discrete = all(s[2] for s in specs)
        g_min = min(s[3] for s in specs)
        g_max = max(s[4] for s in specs)

        if all_discrete:
            lo_i = int(math.floor(g_min))
            hi_i = int(math.ceil(g_max))
            if hi_i - lo_i > 120:
                step_i = max(1, (hi_i - lo_i) // 100)
                ks = np.arange(lo_i, hi_i + 1, step_i, dtype=int)
            else:
                ks = np.arange(lo_i, hi_i + 1, dtype=int)
            series_out = [
                {
                    "label": s[5],
                    "distribution": s[0],
                    "is_discrete": True,
                    "xs": ks.tolist(),
                    "ys": np.nan_to_num(s[1].pmf(ks), nan=0.0, posinf=0.0, neginf=0.0).tolist(),
                }
                for s in specs
            ]
            return {
                "distribution": distribution,
                "view_mode": view_mode,
                "subtitle": " vs ".join(s[5] for s in specs),
                "is_discrete": True,
                "tail": tail,
                "shaded_prob": 0.0,
                "c_low": None,
                "c_high": None,
                "mean": mean_v,
                "stdev": sd_v,
                "xs": ks.tolist(),
                "ys": series_out[0]["ys"],
                "extra_series": series_out,
            }

        xs = np.linspace(g_min, g_max, 240)
        series_out = []
        for s in specs:
            d_name, d_obj, d_disc, *_ = s
            if d_disc:
                ks_f = np.round(xs).astype(int)
                ys_arr = np.where(np.abs(xs - ks_f) < (g_max - g_min) / 240.0, d_obj.pmf(ks_f), 0.0)
            else:
                xs_eval = np.where((xs <= 0) & (d_name.lower() in ("chi2", "f", "weibull", "gamma", "exponential", "lognormal", "loglogistic")), 1e-6, xs)
                ys_arr = np.nan_to_num(d_obj.pdf(xs_eval), nan=0.0, posinf=0.0, neginf=0.0)
                finite_y = ys_arr[np.isfinite(ys_arr)]
                if finite_y.size > 0:
                    cap = float(np.percentile(finite_y, 98)) * 2.5
                    if cap > 0:
                        ys_arr = np.minimum(ys_arr, cap)
            series_out.append({
                "label": s[5],
                "distribution": d_name,
                "is_discrete": d_disc,
                "xs": xs.tolist(),
                "ys": ys_arr.tolist(),
            })
        return {
            "distribution": distribution,
            "view_mode": view_mode,
            "subtitle": " vs ".join(s[5] for s in specs),
            "is_discrete": False,
            "tail": tail,
            "shaded_prob": 0.0,
            "c_low": None,
            "c_high": None,
            "mean": mean_v,
            "stdev": sd_v,
            "xs": xs.tolist(),
            "ys": series_out[0]["ys"],
            "extra_series": series_out,
        }

    # Resolve cutoff bounds (c_low, c_high) and exact shaded probability when view_mode == "probability"
    c_low: float | None = None
    c_high: float | None = None
    shaded_prob = 0.0

    if view_mode == "probability":
        if shade_mode == "probability":
            p_target = float(prob if prob is not None else 0.05)
            if not (0.0 < p_target < 1.0):
                raise ValidationError("Probability must be strictly between 0 and 1.")
            if tail == "left":
                c_low = float(dist.ppf(p_target))
                shaded_prob = float(dist.cdf(c_low))
            elif tail == "right":
                c_high = float(dist.isf(p_target))
                shaded_prob = float(dist.sf(c_high)) if not is_discrete else float(1.0 - dist.cdf(c_high - 1))
            elif tail == "both":
                c_low = float(dist.ppf(p_target / 2.0))
                c_high = float(dist.isf(p_target / 2.0))
                if is_discrete:
                    shaded_prob = float(dist.cdf(c_low) + (1.0 - dist.cdf(c_high - 1)))
                else:
                    shaded_prob = float(dist.cdf(c_low) + dist.sf(c_high))
            elif tail == "middle":
                alpha_half = (1.0 - p_target) / 2.0
                c_low = float(dist.ppf(alpha_half))
                c_high = float(dist.isf(alpha_half))
                if is_discrete:
                    shaded_prob = float(dist.cdf(c_high) - dist.cdf(c_low - 1))
                else:
                    shaded_prob = float(dist.cdf(c_high) - dist.cdf(c_low))
        else:
            val1 = float(x1 if x1 is not None else (x_min + x_max) / 2.0)
            val2 = float(x2 if x2 is not None else val1)
            lo_x, hi_x = min(val1, val2), max(val1, val2)
            if tail == "left":
                c_low = val1
                shaded_prob = float(dist.cdf(c_low))
            elif tail == "right":
                c_high = val1
                shaded_prob = float(1.0 - dist.cdf(c_high - 1)) if is_discrete else float(dist.sf(c_high))
            elif tail == "both":
                c_low, c_high = lo_x, hi_x
                if is_discrete:
                    shaded_prob = float(dist.cdf(c_low) + (1.0 - dist.cdf(c_high - 1)))
                else:
                    shaded_prob = float(dist.cdf(c_low) + dist.sf(c_high))
            elif tail == "middle":
                c_low, c_high = lo_x, hi_x
                if is_discrete:
                    shaded_prob = float(dist.cdf(c_high) - dist.cdf(c_low - 1))
                else:
                    shaded_prob = float(dist.cdf(c_high) - dist.cdf(c_low))

    if is_discrete:
        lo_k = int(x_min)
        hi_k = int(x_max)
        if c_low is not None:
            cand = int(math.floor(c_low)) - 1
            if min_supp is not None:
                cand = max(min_supp, cand)
            if hi_k - cand <= 160:
                lo_k = min(lo_k, cand)
        if c_high is not None:
            cand = int(math.ceil(c_high)) + 1
            if max_supp is not None:
                cand = min(max_supp, cand)
            if cand - lo_k <= 160:
                hi_k = max(hi_k, cand)
        if hi_k - lo_k > 180:
            # Cap extreme span cleanly around mean / cutoffs
            center = int(round(mean_v)) if mean_v is not None else (lo_k + hi_k) // 2
            lo_k = max(min_supp if min_supp is not None else lo_k, center - 80)
            hi_k = min(max_supp if max_supp is not None else hi_k, center + 80)

        ks = np.arange(lo_k, hi_k + 1, dtype=int)
        pmf_vals = np.nan_to_num(dist.pmf(ks), nan=0.0, posinf=0.0, neginf=0.0)
        shaded_flags: list[bool] = []
        if view_mode == "probability":
            for k in ks:
                if tail == "left" and c_low is not None:
                    shaded_flags.append(bool(k <= c_low + 1e-9))
                elif tail == "right" and c_high is not None:
                    shaded_flags.append(bool(k >= c_high - 1e-9))
                elif tail == "both" and c_low is not None and c_high is not None:
                    shaded_flags.append(bool(k <= c_low + 1e-9 or k >= c_high - 1e-9))
                elif tail == "middle" and c_low is not None and c_high is not None:
                    shaded_flags.append(bool(c_low - 1e-9 <= k <= c_high + 1e-9))
                else:
                    shaded_flags.append(False)
        else:
            shaded_flags = [False] * int(ks.size)

        return {
            "distribution": distribution,
            "view_mode": view_mode,
            "subtitle": subtitle,
            "is_discrete": True,
            "tail": tail,
            "shaded_prob": float(np.clip(shaded_prob, 0.0, 1.0)),
            "c_low": c_low,
            "c_high": c_high,
            "mean": mean_v,
            "stdev": sd_v,
            "xs": ks.tolist(),
            "ys": pmf_vals.tolist(),
            "shaded_mask": shaded_flags,
        }

    # Expand viewing window if user X-cutoff lies outside default range
    if c_low is not None:
        x_min = min(x_min, c_low - 0.25 * max(abs(x_max - x_min), 1.0))
    if c_high is not None:
        x_max = max(x_max, c_high + 0.25 * max(abs(x_max - x_min), 1.0))
    if distribution.lower() in ("chi2", "f", "weibull", "gamma", "exponential", "lognormal", "loglogistic"):
        x_min = max(0.0, x_min)

    xs = np.linspace(x_min, x_max, 240)
    # Guard singularity at x=0 for non-negative skewed distributions
    xs_eval = np.where(
        (xs <= 0) & (distribution.lower() in ("chi2", "f", "weibull", "gamma", "exponential", "lognormal", "loglogistic")),
        1e-6,
        xs,
    )
    ys = np.nan_to_num(dist.pdf(xs_eval), nan=0.0, posinf=0.0, neginf=0.0)
    finite_y = ys[np.isfinite(ys)]
    if finite_y.size > 0:
        cap = float(np.percentile(finite_y, 98)) * 2.5
        if cap > 0:
            ys = np.minimum(ys, cap)

    shaded_ys: list[float | None] = []
    if view_mode == "probability":
        for x_val, y_val in zip(xs, ys):
            in_shade = False
            if tail == "left" and c_low is not None:
                in_shade = x_val <= c_low
            elif tail == "right" and c_high is not None:
                in_shade = x_val >= c_high
            elif tail == "both" and c_low is not None and c_high is not None:
                in_shade = x_val <= c_low or x_val >= c_high
            elif tail == "middle" and c_low is not None and c_high is not None:
                in_shade = c_low <= x_val <= c_high
            shaded_ys.append(float(y_val) if in_shade else None)
    else:
        shaded_ys = [None] * int(xs.size)

    return {
        "distribution": distribution,
        "view_mode": view_mode,
        "subtitle": subtitle,
        "is_discrete": False,
        "tail": tail,
        "shaded_prob": float(np.clip(shaded_prob, 0.0, 1.0)),
        "c_low": c_low,
        "c_high": c_high,
        "mean": mean_v,
        "stdev": sd_v,
        "xs": xs.tolist(),
        "ys": ys.tolist(),
        "shaded_ys": shaded_ys,
    }


def compute_contour_grid(
    xs: Sequence[Any],
    ys: Sequence[Any],
    zs: Sequence[Any],
    grid_size: int = 28,
    method: Literal["tps", "linear"] = "tps",
) -> dict[str, Any]:
    """Interpolate (X, Y, Z) scattered triplets onto a smooth 2D Contour / 3D Surface grid."""
    xy_buckets: dict[tuple[float, float], list[float]] = {}
    total_valid = 0
    for xv, yv, zv in zip(xs, ys, zs):
        try:
            fx, fy, fz = float(xv), float(yv), float(zv)
        except (TypeError, ValueError):
            continue
        if math.isfinite(fx) and math.isfinite(fy) and math.isfinite(fz):
            total_valid += 1
            xy_buckets.setdefault((fx, fy), []).append(fz)

    if total_valid < 4:
        raise ValidationError("Contour and 3D Surface plots require at least 4 finite (X, Y, Z) rows.")

    pts: list[tuple[float, float, float]] = [
        (fx, fy, sum(z_list) / len(z_list)) for (fx, fy), z_list in xy_buckets.items()
    ]
    if len(pts) < 3:
        raise ValidationError("Contour and 3D Surface plots require at least 3 distinct (X, Y) coordinate pairs.")

    from scipy import interpolate

    arr = np.array(pts, dtype=np.float64)
    x_arr, y_arr, z_arr = arr[:, 0], arr[:, 1], arr[:, 2]
    x_ptp = float(np.ptp(x_arr))
    y_ptp = float(np.ptp(y_arr))
    if x_ptp <= 1e-12 or y_ptp <= 1e-12:
        raise ValidationError("X and Y must each contain at least 2 distinct values.")

    norm_xy = np.column_stack([(x_arr - float(np.mean(x_arr))) / x_ptp, (y_arr - float(np.mean(y_arr))) / y_ptp])
    svals = np.linalg.svd(norm_xy, compute_uv=False)
    if svals.size < 2 or float(svals[0]) <= 0.0 or float(svals[1] / svals[0]) <= 1e-8:
        raise ValidationError("X and Y coordinates are collinear; cannot interpolate a 2D surface.")

    gs = max(10, min(50, int(grid_size)))
    gx = np.linspace(float(x_arr.min()), float(x_arr.max()), gs)
    gy = np.linspace(float(y_arr.min()), float(y_arr.max()), gs)
    grid_x, grid_y = np.meshgrid(gx, gy)

    grid_z: np.ndarray | None = None
    if method == "tps":
        try:
            rbf = interpolate.RBFInterpolator(arr[:, :2], z_arr, kernel="thin_plate_spline", smoothing=1e-4)
            query = np.column_stack([grid_x.ravel(), grid_y.ravel()])
            cand = rbf(query).reshape((gs, gs))
            if np.all(np.isfinite(cand)):
                grid_z = cand
        except Exception:
            grid_z = None

    if grid_z is None:
        try:
            grid_z = interpolate.griddata(arr[:, :2], z_arr, (grid_x, grid_y), method="linear")
        except Exception:
            grid_z = interpolate.griddata(arr[:, :2], z_arr, (grid_x, grid_y), method="nearest")

    # Fill any convex hull NaNs cleanly with nearest-neighbor fallback
    if np.any(np.isnan(grid_z)):
        nearest_z = interpolate.griddata(arr[:, :2], z_arr, (grid_x, grid_y), method="nearest")
        grid_z = np.where(np.isnan(grid_z), nearest_z, grid_z)

    if not np.all(np.isfinite(grid_z)):
        raise ValidationError("Unable to construct a finite 2D interpolation grid from the provided data.")

    z_min = float(np.nanmin(grid_z))
    z_max = float(np.nanmax(grid_z))
    levels = np.linspace(z_min, z_max, 8).tolist() if z_max > z_min else [z_min]

    return {
        "x_grid": gx.tolist(),
        "y_grid": gy.tolist(),
        "z_matrix": grid_z.tolist(),  # shape [gs][gs], indexed [yi][xi]
        "z_min": z_min,
        "z_max": z_max,
        "levels": levels,
        "n_points": len(pts),
    }


def compute_correlogram(
    columns: list[dict[str, Any]],
    cluster_order: bool = True,
) -> dict[str, Any]:
    """Compute pairwise Pearson r, p-values, stars, and optional hierarchical variable ordering."""
    if len(columns) < 2:
        raise ValidationError("Correlogram requires at least 2 numeric columns.")

    names = [str(c.get("name") or f"Var{i+1}") for i, c in enumerate(columns)]
    series_list = []
    for c, nm in zip(columns, names):
        raw_vals = c.get("values", [])
        parsed: list[float] = []
        for v in raw_vals:
            try:
                fv = float(v)
                parsed.append(fv if math.isfinite(fv) else float("nan"))
            except (TypeError, ValueError):
                parsed.append(float("nan"))
        series_list.append(parsed)

    max_len = max(len(s) for s in series_list)
    mat = np.full((max_len, len(columns)), np.nan, dtype=np.float64)
    for j, s in enumerate(series_list):
        mat[: len(s), j] = s

    k = len(columns)
    r_mat = np.eye(k, dtype=np.float64)
    p_mat = np.zeros((k, k), dtype=np.float64)

    for i in range(k):
        for j in range(i + 1, k):
            mask = np.isfinite(mat[:, i]) & np.isfinite(mat[:, j])
            if int(np.sum(mask)) >= 3 and np.std(mat[mask, i]) > 1e-12 and np.std(mat[mask, j]) > 1e-12:
                res = stats.pearsonr(mat[mask, i], mat[mask, j])
                r_val = float(res.statistic)
                p_val = float(res.pvalue)
            else:
                r_val = 0.0
                p_val = 1.0
            r_mat[i, j] = r_mat[j, i] = r_val
            p_mat[i, j] = p_mat[j, i] = p_val

    order = list(range(k))
    if cluster_order and k >= 3:
        from scipy.cluster.hierarchy import leaves_list, linkage
        from scipy.spatial.distance import squareform

        dist_mat = np.clip(1.0 - np.abs(r_mat), 0.0, 2.0)
        np.fill_diagonal(dist_mat, 0.0)
        condensed = squareform(dist_mat, checks=False)
        if np.any(condensed > 0):
            Z = linkage(condensed, method="average")
            order = [int(idx) for idx in leaves_list(Z)]

    ordered_names = [names[i] for i in order]
    ordered_r = r_mat[np.ix_(order, order)].tolist()
    ordered_p = p_mat[np.ix_(order, order)].tolist()

    stars: list[list[str]] = []
    for i in range(k):
        row_stars: list[str] = []
        for j in range(k):
            if i == j:
                row_stars.append("")
            else:
                pv = ordered_p[i][j]
                if pv < 0.001:
                    row_stars.append("***")
                elif pv < 0.01:
                    row_stars.append("**")
                elif pv < 0.05:
                    row_stars.append("*")
                else:
                    row_stars.append("")
        stars.append(row_stars)

    return {
        "variables": ordered_names,
        "r_matrix": ordered_r,
        "p_matrix": ordered_p,
        "stars": stars,
    }
