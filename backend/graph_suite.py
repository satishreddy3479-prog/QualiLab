"""Additive statistical visualization computations for the 24-item Minitab Graph Suite.

Reuses verified stat_engine AD / validation helpers and SciPy exact distributions
without modifying any files inside stat_engine/.
"""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import optimize, special, stats

from stat_engine.capability.nonnormal import _anderson_darling_from_cdf, _fit_single_dist
from stat_engine.core.validation import ValidationError, parse_numeric_series
from stat_engine.data_calc.prob_calc import build_probability_distribution
from stat_engine.descriptive.stats import anderson_darling_normal

_MAX_PROB_PLOT_N = 100_000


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


ProbPlotDist = Literal[
    "normal",
    "weibull",
    "weibull_3p",
    "lognormal",
    "lognormal_3p",
    "exponential",
    "exponential_2p",
    "gamma",
    "gamma_3p",
    "logistic",
    "loglogistic",
    "loglogistic_3p",
    "smallest_extreme_value",
    "largest_extreme_value",
]


def _stephens_table_pvalue(a2_adj: float, pairs: Sequence[tuple[float, float]]) -> float:
    """Monotone log-probability interpolation/extrapolation on Stephens (1986) AD* critical tables."""
    if not math.isfinite(a2_adj) or a2_adj <= 0.0:
        return 1.0
    if a2_adj <= pairs[0][0]:
        # Smooth upward monotone tail below largest-p breakpoint (a2 -> 0 => p -> 1)
        x0, p0 = pairs[0]
        return float(min(0.9999, 1.0 - (1.0 - p0) * (a2_adj / max(x0, 1e-12)) ** 1.5))
    for idx in range(len(pairs) - 1):
        x0, p0 = pairs[idx]
        x1, p1 = pairs[idx + 1]
        if a2_adj <= x1:
            t = (a2_adj - x0) / max(x1 - x0, 1e-12)
            lp = (1.0 - t) * math.log(p0) + t * math.log(p1)
            return float(min(1.0, max(0.0, math.exp(lp))))
    # Upper-tail log-linear extrapolation beyond smallest table p-value
    x_prev, p_prev = pairs[-2]
    x_last, p_last = pairs[-1]
    slope = (math.log(p_last) - math.log(p_prev)) / max(x_last - x_prev, 1e-12)
    return float(min(p_last, max(0.0, math.exp(math.log(p_last) + slope * (a2_adj - x_last)))))


# Stephens (1986) D'Agostino & Stephens goodness-of-fit AD* tables for estimated parameters:
# Exponential Case 2 (unknown scale, Table 4.11): A2* = A2 * (1 + 0.6/n)
_STEPHENS_EXP_1P: tuple[tuple[float, float], ...] = (
    (0.440, 0.50),
    (0.736, 0.25),
    (0.916, 0.15),
    (1.062, 0.10),
    (1.321, 0.05),
    (1.591, 0.025),
    (1.959, 0.01),
    (2.244, 0.005),
)
# Extreme Value / Weibull Case 3 (unknown loc & scale, Table 4.17): A2* = A2 * (1 + 0.2/sqrt(n))
_STEPHENS_EV_2P: tuple[tuple[float, float], ...] = (
    (0.340, 0.50),
    (0.474, 0.25),
    (0.562, 0.15),
    (0.637, 0.10),
    (0.757, 0.05),
    (0.877, 0.025),
    (1.038, 0.01),
    (1.160, 0.005),
)
# Logistic / Loglogistic Case 3 (unknown loc & scale, Table 4.22): A2* = A2 * (1 + 0.25/n)
_STEPHENS_LOGISTIC_2P: tuple[tuple[float, float], ...] = (
    (0.310, 0.50),
    (0.426, 0.25),
    (0.506, 0.15),
    (0.563, 0.10),
    (0.660, 0.05),
    (0.769, 0.025),
    (0.906, 0.01),
    (1.010, 0.005),
)


def _estimated_ad_pvalue(
    distribution: str,
    x_sorted: np.ndarray,
    ad_stat: float,
) -> tuple[float | None, str, str | None]:
    """Compute parameter-estimated Anderson-Darling p-value without using known-parameter KS."""
    n = int(x_sorted.size)
    if distribution == "normal":
        res = anderson_darling_normal(x_sorted)
        return float(res.p_value), "stephens_1986_normal", None
    if distribution == "lognormal":
        res = anderson_darling_normal(np.log(x_sorted))
        return float(res.p_value), "stephens_1986_lognormal", None
    if distribution == "exponential":
        a2_adj = ad_stat * (1.0 + 0.6 / n)
        return _stephens_table_pvalue(a2_adj, _STEPHENS_EXP_1P), "stephens_1986_exponential_1p", None
    if distribution == "exponential_2p":
        # Sukhatme's theorem: ordered positive spacings x_(2..n) - x_(1) are iid Exp(0, scale) on n-1 pts
        spacings = x_sorted[1:] - x_sorted[0]
        if spacings.size < 4 or float(np.mean(spacings)) <= 0.0:
            return None, "omitted_insufficient_or_tied_spacings", (
                "AD p-value omitted due to tied minimum values or n < 5."
            )
        scale_sp = float(np.mean(spacings))
        ad_sp = _anderson_darling_from_cdf(stats.expon.cdf(spacings, loc=0.0, scale=scale_sp))
        a2_adj = ad_sp * (1.0 + 0.6 / float(spacings.size))
        return _stephens_table_pvalue(a2_adj, _STEPHENS_EXP_1P), "sukhatme_stephens_exponential_2p", None
    if distribution in ("weibull", "smallest_extreme_value", "largest_extreme_value"):
        a2_adj = ad_stat * (1.0 + 0.2 / math.sqrt(n))
        return _stephens_table_pvalue(a2_adj, _STEPHENS_EV_2P), "stephens_1986_extreme_value_2p", None
    if distribution in ("logistic", "loglogistic"):
        a2_adj = ad_stat * (1.0 + 0.25 / n)
        return _stephens_table_pvalue(a2_adj, _STEPHENS_LOGISTIC_2P), "stephens_1986_logistic_2p", None
    return (
        None,
        "omitted_estimated_threshold_or_shape",
        "AD p-value omitted (*) for estimated shape/threshold parameters (Minitab convention; compare AD directly).",
    )


def _gamma_2p_profile(y: np.ndarray) -> tuple[float, float, float] | None:
    """Exact O(n) sufficient-statistic Newton-Raphson MLE for 2-parameter Gamma given shifted y > 0."""
    y_bar = float(np.mean(y))
    mean_lny = float(np.mean(np.log(y)))
    if not (math.isfinite(y_bar) and math.isfinite(mean_lny) and y_bar > 0.0):
        return None
    diff_s = math.log(y_bar) - mean_lny
    if not (math.isfinite(diff_s) and diff_s > 1e-12):
        return None
    alpha = (3.0 - diff_s + math.sqrt((diff_s - 3.0) ** 2 + 24.0 * diff_s)) / (12.0 * diff_s)
    for _ in range(14):
        if not (math.isfinite(alpha) and alpha > 1e-5):
            return None
        f = math.log(alpha) - float(special.digamma(alpha)) - diff_s
        fp = 1.0 / alpha - float(special.polygamma(1, alpha))
        if not (math.isfinite(fp) and abs(fp) > 1e-15):
            break
        step = f / fp
        alpha = max(1e-6, alpha - step)
        if abs(step) <= 1e-11 * alpha:
            break
    if not (math.isfinite(alpha) and alpha > 1e-4):
        return None
    scale = y_bar / alpha
    if not (math.isfinite(scale) and scale > 1e-12):
        return None
    n_val = float(y.size)
    ll = n_val * ((alpha - 1.0) * mean_lny - alpha - alpha * math.log(scale) - float(special.gammaln(alpha)))
    if not math.isfinite(ll):
        return None
    return float(alpha), float(scale), float(ll)


def _loglogistic_ll(z: np.ndarray, mu: float, tau: float, sum_z: float) -> float:
    """Evaluate exact 2-parameter Log-Logistic log-likelihood in (mu, tau=log(scale_sigma))."""
    s = math.exp(tau)
    u = (z - mu) / s
    au = np.abs(u)
    return -float(z.size) * tau - sum_z - float(np.sum(au + 2.0 * np.log1p(np.exp(-au))))


def _loglogistic_2p_profile(y: np.ndarray) -> tuple[float, float, float] | None:
    """Convergent vectorized Armijo-backtracked Newton-Raphson MLE on log(y) ~ Logistic(mu, s)."""
    z = np.log(y)
    n_val = float(z.size)
    sum_z = float(np.sum(z))
    mu = float(np.median(z))
    iqr = float(np.percentile(z, 75) - np.percentile(z, 25))
    s0 = max(iqr / (2.0 * math.log(3.0)), float(np.std(z, ddof=0)) * math.sqrt(3.0) / math.pi)
    if not (math.isfinite(mu) and math.isfinite(s0) and s0 > 1e-8):
        return None
    tau = math.log(s0)
    if not (-20.0 < tau < 20.0):
        return None
    ll = _loglogistic_ll(z, mu, tau, sum_z)
    if not math.isfinite(ll):
        return None

    converged = False
    for _ in range(50):
        s = math.exp(tau)
        u = (z - mu) / s
        th = np.tanh(0.5 * u)
        g_mu = float(np.sum(th)) / s
        g_tau = -n_val + float(np.sum(u * th))
        if max(abs(g_mu) * s, abs(g_tau)) < 1e-9 * n_val:
            converged = True
            break
        w = 0.5 * (1.0 - th * th)
        h_mm = -float(np.sum(w)) / (s * s)
        h_mt = -g_mu - float(np.sum(u * w)) / s
        h_tt = -float(np.sum(u * th)) - float(np.sum(u * u * w))
        det = h_mm * h_tt - h_mt * h_mt
        if det > 1e-18 and h_mm < 0.0 and h_tt < 0.0:
            d_mu = -(h_tt * g_mu - h_mt * g_tau) / det
            d_tau = -(-h_mt * g_mu + h_mm * g_tau) / det
        else:
            d_mu = g_mu * (s * s) / max(1.0, n_val)
            d_tau = g_tau / max(1.0, n_val)
        slope = g_mu * d_mu + g_tau * d_tau
        if slope <= 0.0:
            d_mu = g_mu * (s * s) / max(1.0, n_val)
            d_tau = g_tau / max(1.0, n_val)
            slope = g_mu * d_mu + g_tau * d_tau
        max_step = max(abs(d_mu) / max(1e-6, s), abs(d_tau))
        alpha = min(1.0, 2.0 / max_step) if max_step > 2.0 else 1.0
        accepted = False
        for _bt in range(25):
            mu_try = mu + alpha * d_mu
            tau_try = tau + alpha * d_tau
            if -20.0 < tau_try < 20.0 and math.isfinite(mu_try):
                ll_try = _loglogistic_ll(z, mu_try, tau_try, sum_z)
                if math.isfinite(ll_try) and ll_try >= ll + 1e-4 * alpha * slope - 1e-12:
                    mu, tau, ll = mu_try, tau_try, ll_try
                    accepted = True
                    break
            alpha *= 0.5
        if not accepted:
            break

    if not converged:
        res_opt = optimize.minimize(
            lambda p: -_loglogistic_ll(z, float(p[0]), float(p[1]), sum_z),
            [mu, tau],
            method="BFGS",
        )
        if not res_opt.success or not (-20.0 < float(res_opt.x[1]) < 20.0):
            return None
        mu, tau = float(res_opt.x[0]), float(res_opt.x[1])
        ll = -float(res_opt.fun)

    s = math.exp(tau)
    shape = 1.0 / s
    scale = math.exp(mu)
    if not (math.isfinite(ll) and math.isfinite(shape) and math.isfinite(scale) and shape > 1e-4 and scale > 1e-12):
        return None
    return float(shape), float(scale), float(ll)


def _weibull_2p_profile(y: np.ndarray) -> tuple[float, float, float] | None:
    """Exact overflow-safe 2-parameter Weibull profile MLE for shifted y > 0."""
    z = np.log(y)
    z_bar = float(np.mean(z))
    zp = z - z_bar
    n_val = float(y.size)
    sd = float(np.std(zp, ddof=0))
    if not (math.isfinite(sd) and sd > 1e-12):
        return None
    zp_max = float(np.max(zp))
    c = max(0.05, min(500.0, math.pi / (math.sqrt(6.0) * sd)))

    def _score_eval(cc: float) -> tuple[float, float, float, np.ndarray]:
        scaled = cc * zp
        m = float(np.max(scaled))
        w_unnorm = np.exp(scaled - m)
        w = w_unnorm / float(np.sum(w_unnorm))
        ez = float(np.sum(w * zp))
        var_w = max(0.0, float(np.sum(w * (zp ** 2))) - ez * ez)
        return 1.0 / cc - ez, var_w, m, w_unnorm

    for _ in range(25):
        g_val, var_w, _, _ = _score_eval(c)
        if abs(g_val) < 1e-11:
            break
        gp = -1.0 / (c * c) - var_w
        if not (math.isfinite(gp) and gp < -1e-18):
            break
        c_new = c - g_val / gp
        c = 0.5 * c if c_new <= 0.0 else c_new

    g_val, _, m, w_unnorm = _score_eval(c)
    if not math.isfinite(g_val) or abs(g_val) > 1e-6:
        lo_u = math.log(1e-4)
        hi_u = math.log(max(1000.0, 10.0 / max(zp_max, 1e-6)))
        try:
            u_opt = optimize.brentq(lambda u: _score_eval(math.exp(u))[0], lo_u, hi_u, xtol=1e-11)
        except Exception:
            return None
        c = math.exp(float(u_opt))
        _, _, m, w_unnorm = _score_eval(c)

    log_mean_exp = m + math.log(float(np.mean(w_unnorm)))
    scale = math.exp(z_bar + log_mean_exp / c)
    ll = n_val * (math.log(c) - log_mean_exp - z_bar - 1.0)
    if not (math.isfinite(c) and math.isfinite(scale) and math.isfinite(ll) and c > 1e-4 and scale > 1e-12):
        return None
    return float(c), float(scale), float(ll)


def _optimize_identifiable_3p_threshold(
    arr: np.ndarray,
    label: str,
    profile_eval: Any,
    lo_bound: float,
    hi_bound: float,
    x_min: float,
    span: float,
) -> tuple[float, Any]:
    """Scan profile log-likelihood across scales to enforce true interior threshold identifiability."""
    eps_min = max(1e-6 * span, 1e-9 * max(1.0, abs(x_min)))
    eps_max = x_min - lo_bound
    deltas = np.geomspace(eps_min, eps_max, 56)
    grid = x_min - deltas[::-1]

    vals: list[float] = []
    fit_cache: dict[float, Any] = {}
    for th_raw in grid:
        th = float(th_raw)
        res = profile_eval(th)
        if res is None:
            vals.append(-1e30)
        else:
            vals.append(res[0])
            fit_cache[th] = res[1]

    valid_pts = [(float(g), v) for g, v in zip(grid, vals) if v > -1e29]
    peaks: list[tuple[float, int]] = []
    for k in range(1, len(grid) - 1):
        if (
            vals[k] > -1e29
            and vals[k - 1] > -1e29
            and vals[k + 1] > -1e29
            and vals[k] > vals[k - 1]
            and vals[k] >= vals[k + 1]
        ):
            peaks.append((vals[k], k))

    if not peaks:
        if not valid_pts:
            raise ValidationError(f"{label} likelihood evaluation failed across the valid threshold support (< min(data)).")
        if valid_pts[0][1] >= valid_pts[-1][1]:
            raise ValidationError(
                f"{label} threshold parameter is statistically unidentifiable for this dataset "
                "(profile log-likelihood increases monotonically as threshold -> -infinity; sample appears symmetric or left-skewed). "
                "Fit a symmetric or 2-parameter distribution instead."
            )
        raise ValidationError(
            f"{label} threshold MLE collapsed to the upper support boundary min(data) without an interior maximum "
            "(boundary likelihood singularity from tied minimum observations, extreme right outlier, or shape <= 1)."
        )

    best_k = max(peaks, key=lambda item: item[0])[1]
    b_lo = float(grid[best_k - 1])
    b_hi = float(grid[best_k + 1])

    def _neg_ll(th: float) -> float:
        res = profile_eval(float(th))
        return -res[0] if res is not None else 1e30

    opt = optimize.minimize_scalar(_neg_ll, bounds=(b_lo, b_hi), method="bounded", options={"xatol": 1e-7 * max(1.0, span)})
    theta = float(opt.x)
    final_res = profile_eval(theta)
    if not opt.success or opt.fun >= 1e29 or final_res is None or theta >= x_min:
        raise ValidationError(f"{label} MLE failed to converge to a valid interior threshold < min(data).")
    # Guard against inferior local bumps dominated by threshold -> -infinity asymptote
    if valid_pts and final_res[0] <= valid_pts[0][1]:
        raise ValidationError(
            f"{label} threshold parameter is statistically unidentifiable for this dataset "
            "(profile log-likelihood as threshold -> -infinity dominates local interior candidates). "
            "Fit a symmetric or 2-parameter distribution instead."
        )
    # Guard against boundary pinning inside the bracket itself
    if abs(theta - lo_bound) <= 1e-4 * span or abs(hi_bound - theta) <= 1e-6 * span:
        raise ValidationError(
            f"{label} threshold estimate pinned to search boundary ({theta:.4g}); distribution threshold is weakly identified."
        )
    return theta, final_res[1]


def _fit_threshold_distribution(arr: np.ndarray, distribution: str) -> tuple[Any, dict[str, Any]]:
    """Estimate valid threshold (< min(arr)) and scale/shape parameters via identifiable profile MLE."""
    x_min = float(np.min(arr))
    span = float(np.ptp(arr))
    if span <= 0.0 or not math.isfinite(span):
        raise ValidationError("Threshold distribution fitting requires non-constant finite data.")

    if distribution == "exponential_2p":
        n = int(arr.size)
        if n < 2:
            raise ValidationError("2-Parameter Exponential requires at least 2 observations.")
        # Minitab BLUE / adjusted MLE ensures threshold < min(x) so CDF(x_1) > 0 and all points are valid
        scale_2p = (n / (n - 1.0)) * (float(np.mean(arr)) - x_min)
        if not (math.isfinite(scale_2p) and scale_2p > 0.0):
            raise ValidationError("Failed to estimate positive scale for 2-Parameter Exponential.")
        thresh_2p = x_min - scale_2p / n
        dist = stats.expon(loc=float(thresh_2p), scale=float(scale_2p))
        return dist, {"scale": float(scale_2p), "threshold": float(thresh_2p)}

    lo_bound = x_min - max(50.0 * span, 1.0)
    hi_bound = x_min - max(1e-6 * span, 1e-9 * max(1.0, abs(x_min)))
    if not (lo_bound < hi_bound):
        raise ValidationError(f"Degenerate data span prevents fitting '{distribution}'.")

    if distribution == "weibull_3p":
        def _eval_wb(theta: float) -> tuple[float, tuple[float, float]] | None:
            y = arr - theta
            if np.any(y <= 0.0):
                return None
            res = _weibull_2p_profile(y)
            if res is None:
                return None
            shape, scale, ll = res
            return ll, (shape, scale)

        theta, (shape, scale) = _optimize_identifiable_3p_threshold(
            arr, "3-Parameter Weibull", _eval_wb, lo_bound, hi_bound, x_min, span
        )
        if shape <= 1.0 + 1e-4:
            raise ValidationError(
                "3-Parameter Weibull threshold MLE collapsed to a non-regular boundary regime "
                "(shape <= 1 causes unbounded density at min(data)); fit 2-Parameter Weibull or Exponential instead."
            )
        dist = stats.weibull_min(c=float(shape), loc=theta, scale=float(scale))
        return dist, {"shape": float(shape), "scale": float(scale), "threshold": theta}

    if distribution == "lognormal_3p":
        n_val = float(arr.size)

        def _eval_ln(theta: float) -> tuple[float, tuple[float, float]] | None:
            y = arr - theta
            if np.any(y <= 0.0):
                return None
            ly = np.log(y)
            mu = float(np.mean(ly))
            sigma = float(np.std(ly, ddof=0))
            if not (math.isfinite(mu) and math.isfinite(sigma) and sigma > 1e-8):
                return None
            ll = -n_val * math.log(sigma) - 0.5 * n_val - 0.5 * n_val * math.log(2.0 * math.pi) - float(np.sum(ly))
            if not math.isfinite(ll):
                return None
            return ll, (mu, sigma)

        theta, (mu, sigma) = _optimize_identifiable_3p_threshold(
            arr, "3-Parameter Lognormal", _eval_ln, lo_bound, hi_bound, x_min, span
        )
        dist = stats.lognorm(s=sigma, loc=theta, scale=math.exp(mu))
        return dist, {"location_mu": mu, "scale_sigma": sigma, "threshold": theta}

    if distribution == "gamma_3p":
        def _eval_gm(theta: float) -> tuple[float, tuple[float, float]] | None:
            y = arr - theta
            if np.any(y <= 0.0):
                return None
            res = _gamma_2p_profile(y)
            if res is None:
                return None
            shape, scale, ll = res
            return ll, (shape, scale)

        theta, (shape, scale) = _optimize_identifiable_3p_threshold(
            arr, "3-Parameter Gamma", _eval_gm, lo_bound, hi_bound, x_min, span
        )
        dist = stats.gamma(a=float(shape), loc=theta, scale=float(scale))
        return dist, {"shape": float(shape), "scale": float(scale), "threshold": theta}

    if distribution == "loglogistic_3p":
        def _eval_llog(theta: float) -> tuple[float, tuple[float, float]] | None:
            y = arr - theta
            if np.any(y <= 0.0):
                return None
            res = _loglogistic_2p_profile(y)
            if res is None:
                return None
            shape, scale, ll = res
            return ll, (shape, scale)

        theta, (shape, scale) = _optimize_identifiable_3p_threshold(
            arr, "3-Parameter Loglogistic", _eval_llog, lo_bound, hi_bound, x_min, span
        )
        dist = stats.fisk(c=float(shape), loc=theta, scale=float(scale))
        return dist, {
            "location_mu": float(math.log(scale)),
            "scale_sigma": float(1.0 / shape),
            "shape": float(shape),
            "scale": float(scale),
            "threshold": theta,
        }

    raise ValidationError(f"Unsupported threshold distribution '{distribution}'.")


def compute_multi_probability_plot(
    values: Sequence[Any],
    variable_name: str = "Data",
    distribution: ProbPlotDist = "normal",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Compute Minitab-style Probability Plot for 14 distributions (incl. 3P & SEV/LEV).

    Uses exact Benard median ranks (i - 0.3)/(n + 0.4), Beta order-statistic confidence bands,
    identifiable shifted-threshold MLE, and parameter-estimated Anderson-Darling GOF methodology.
    """
    arr, n_missing = parse_numeric_series(
        values,
        column_label=variable_name,
        min_valid=4,
        require_nonzero_variance=True,
    )
    n = int(arr.size)
    if n > _MAX_PROB_PLOT_N:
        raise ValidationError(
            f"Probability plot supports up to {_MAX_PROB_PLOT_N:,} valid observations; received {n:,}."
        )
    if not (0.5 < confidence < 0.9999):
        raise ValidationError("Confidence level must be between 0.50 and 0.9999.")

    x_sorted = np.sort(arr)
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
        p_val, p_method, p_note = ad_res.p_value, "stephens_1986_normal", None
        params = {"mean": mu, "stdev": sigma}
    elif distribution in ("weibull", "lognormal", "exponential", "gamma", "logistic", "loglogistic"):
        fit = _fit_single_dist(arr, distribution)
        params = fit["params"]
        ad_stat = float(fit["ad"])
        dist = fit["dist_obj"]
        p_val, p_method, p_note = _estimated_ad_pvalue(distribution, x_sorted, ad_stat)
    elif distribution in ("weibull_3p", "lognormal_3p", "exponential_2p", "gamma_3p", "loglogistic_3p"):
        dist, params = _fit_threshold_distribution(arr, distribution)
        ad_stat = _anderson_darling_from_cdf(dist.cdf(x_sorted))
        p_val, p_method, p_note = _estimated_ad_pvalue(distribution, x_sorted, ad_stat)
    elif distribution == "smallest_extreme_value":
        loc_sev, scale_sev = stats.gumbel_l.fit(arr)
        dist = stats.gumbel_l(loc=float(loc_sev), scale=float(scale_sev))
        ad_stat = _anderson_darling_from_cdf(dist.cdf(x_sorted))
        p_val, p_method, p_note = _estimated_ad_pvalue(distribution, x_sorted, ad_stat)
        params = {"location": float(loc_sev), "scale": float(scale_sev)}
    elif distribution == "largest_extreme_value":
        loc_lev, scale_lev = stats.gumbel_r.fit(arr)
        dist = stats.gumbel_r(loc=float(loc_lev), scale=float(scale_lev))
        ad_stat = _anderson_darling_from_cdf(dist.cdf(x_sorted))
        p_val, p_method, p_note = _estimated_ad_pvalue(distribution, x_sorted, ad_stat)
        params = {"location": float(loc_lev), "scale": float(scale_lev)}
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
            "p_value_method": p_method,
            **({"p_value_note": p_note} if p_note else {}),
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
) -> tuple[Any, bool, float, float, str, int | None, int | None, float | None]:
    """Resolve distribution, plotting window, support bounds, and lower threshold via shared builder."""
    d = distribution.lower()
    # Keep default Graph Builder Poisson/Binomial friendly fallbacks if params empty
    eff_params = dict(params)
    if d == "binomial" and "trials" not in eff_params and "n" not in eff_params:
        eff_params["trials"] = 20
        eff_params.setdefault("p", 0.3)
    elif d == "weibull" and "scale" not in eff_params:
        eff_params["scale"] = 10.0
    elif d == "t" and "df" not in eff_params:
        eff_params["df"] = 10.0
    elif d == "chi2" and "df" not in eff_params:
        eff_params["df"] = 5.0
    elif d == "f" and "dfn" not in eff_params:
        eff_params.setdefault("dfn", 3.0)
        eff_params.setdefault("dfd", 20.0)

    dist, is_discrete, subtitle, thresh, min_supp, max_supp = build_probability_distribution(d, eff_params)

    if is_discrete:
        if d == "integer":
            lo = int(min_supp if min_supp is not None else 1)
            hi = int(max_supp if max_supp is not None else 10)
            if hi - lo > 180:
                hi = lo + 180
            return dist, True, float(lo), float(hi), subtitle, min_supp, max_supp, None
        if d == "discrete":
            xs_k = dist.xk
            return dist, True, float(xs_k[0]), float(xs_k[-1]), subtitle, None, None, None

        q_lo = int(math.floor(float(dist.ppf(0.0002)))) - 1
        if min_supp is not None:
            q_lo = max(min_supp, q_lo)
            if q_lo - min_supp <= 2:
                q_lo = min_supp
        q_hi = int(math.ceil(float(dist.ppf(0.9998)))) + 1
        if max_supp is not None:
            q_hi = min(max_supp, q_hi)
        if q_hi <= q_lo:
            q_hi = q_lo + (8 if max_supp is None else 0)
        if max_supp is None:
            q_hi = max(q_lo + 6, q_hi)
        return dist, True, float(q_lo), float(q_hi), subtitle, min_supp, max_supp, None

    if d == "normal":
        mu = float(eff_params.get("mean", 0.0))
        sd = float(eff_params.get("stdev", 1.0))
        return dist, False, mu - 4.0 * sd, mu + 4.0 * sd, subtitle, None, None, None
    if d == "uniform":
        lo = float(eff_params.get("low", 0.0))
        hi = float(eff_params.get("high", 1.0))
        pad = 0.15 * (hi - lo)
        return dist, False, lo - pad, hi + pad, subtitle, None, None, None
    if d == "beta":
        return dist, False, 0.0, 1.0, subtitle, None, None, 0.0
    if d == "triangular":
        lo = float(eff_params.get("low", 0.0))
        hi = float(eff_params.get("high", 1.0))
        return dist, False, lo, hi, subtitle, None, None, None
    if d == "cauchy":
        loc = float(eff_params.get("loc", 0.0))
        scale = float(eff_params.get("scale", 1.0))
        return dist, False, loc - 8.0 * scale, loc + 8.0 * scale, subtitle, None, None, None
    if d == "t":
        return dist, False, max(float(dist.ppf(0.0005)), -10.0), min(float(dist.ppf(0.9995)), 12.0), subtitle, None, None, None
    if d == "f":
        return dist, False, 0.0, min(float(dist.ppf(0.995)), 35.0), subtitle, None, None, 0.0
    if d == "loglogistic":
        base_t = thresh or 0.0
        scale_val = float(eff_params.get("scale", 1.0))
        span_cap = math.exp(float(eff_params.get("loc", 0.0))) * 12.0 if "loc" in eff_params else scale_val * 12.0
        return dist, False, base_t, min(float(dist.ppf(0.992)), base_t + span_cap), subtitle, None, None, base_t
    if d == "lognormal":
        base_t = thresh or 0.0
        return dist, False, base_t, float(dist.ppf(0.995)), subtitle, None, None, base_t
    if d in ("chi2", "weibull", "exponential", "gamma"):
        base_t = thresh or 0.0
        return dist, False, base_t, float(dist.ppf(0.998)), subtitle, None, None, base_t
    # Symmetric / unbounded continuous (logistic, laplace, lev, sev)
    return dist, False, float(dist.ppf(0.001)), float(dist.ppf(0.999)), subtitle, None, None, None


def _safe_mean_sd(dist: Any) -> tuple[float | None, float | None]:
    try:
        m = float(dist.mean())
        sd = float(dist.std())
        return (m if math.isfinite(m) else None), (sd if math.isfinite(sd) else None)
    except Exception:
        return None, None


def compute_probability_distribution_plot(
    distribution: str,
    params: dict[str, Any],
    shade_mode: Literal["x", "probability"] = "probability",
    tail: Literal["left", "right", "both", "middle"] = "right",
    x1: float | None = None,
    x2: float | None = None,
    prob: float | None = 0.05,
    view_mode: Literal["single", "probability", "vary_params", "two_distributions"] = "probability",
    compare_params: list[dict[str, Any]] | None = None,
    second_distribution: str | None = None,
    second_params: dict[str, Any] | None = None,
    curve_mode: Literal["pdf", "cdf"] = "pdf",
    x_min_override: float | None = None,
    x_max_override: float | None = None,
) -> dict[str, Any]:
    """Compute exact PDF/PMF or CDF curves/bars and optional shaded probabilities using scipy.stats."""
    if x_min_override is not None and not math.isfinite(x_min_override):
        raise ValidationError("Manual X Min must be finite.")
    if x_max_override is not None and not math.isfinite(x_max_override):
        raise ValidationError("Manual X Max must be finite.")
    if x_min_override is not None and x_max_override is not None and x_max_override <= x_min_override:
        raise ValidationError("Manual X Max must be strictly greater than X Min.")

    dist, is_discrete, x_min, x_max, subtitle, min_supp, max_supp, lower_thresh = _resolve_plot_dist(distribution, params)
    mean_v, sd_v = _safe_mean_sd(dist)
    is_cdf = curve_mode == "cdf"

    # Multi-curve overlay modes: Vary Parameters or Two Distributions
    if view_mode in ("vary_params", "two_distributions"):
        specs: list[tuple[str, Any, bool, float, float, str, int | None, int | None, float | None]] = [
            (distribution, dist, is_discrete, x_min, x_max, subtitle, min_supp, max_supp, lower_thresh)
        ]
        if view_mode == "vary_params":
            for extra_p in (compare_params or [])[:3]:
                specs.append((distribution, *_resolve_plot_dist(distribution, extra_p)))
        else:
            d2 = second_distribution or distribution
            p2 = second_params or params
            specs.append((d2, *_resolve_plot_dist(d2, p2)))

        all_discrete = all(s[2] for s in specs)
        g_min = float(x_min_override) if x_min_override is not None else min(s[3] for s in specs)
        g_max = float(x_max_override) if x_max_override is not None else max(s[4] for s in specs)
        if g_max <= g_min:
            raise ValidationError("X-axis upper bound must be strictly greater than lower bound.")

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
                    "ys": np.nan_to_num(s[1].cdf(ks) if is_cdf else s[1].pmf(ks), nan=0.0, posinf=0.0, neginf=0.0).tolist(),
                }
                for s in specs
            ]
            return {
                "distribution": distribution,
                "view_mode": view_mode,
                "curve_mode": curve_mode,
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
            d_name, d_obj, d_disc, *_rest, s_thresh = s
            if is_cdf:
                ys_arr = np.nan_to_num(d_obj.cdf(xs), nan=0.0, posinf=1.0, neginf=0.0)
            elif d_disc:
                ks_f = np.round(xs).astype(int)
                ys_arr = np.where(np.abs(xs - ks_f) < (g_max - g_min) / 240.0, d_obj.pmf(ks_f), 0.0)
            else:
                if s_thresh is not None:
                    xs_eval = np.where(xs <= s_thresh, s_thresh + 1e-6, xs)
                    raw_pdf = np.where(xs < s_thresh, 0.0, np.nan_to_num(d_obj.pdf(xs_eval), nan=0.0, posinf=0.0, neginf=0.0))
                else:
                    raw_pdf = np.nan_to_num(d_obj.pdf(xs), nan=0.0, posinf=0.0, neginf=0.0)
                ys_arr = raw_pdf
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
            "curve_mode": curve_mode,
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
        lo_k = int(math.floor(x_min_override)) if x_min_override is not None else int(x_min)
        hi_k = int(math.ceil(x_max_override)) if x_max_override is not None else int(x_max)
        if x_min_override is None and c_low is not None:
            cand = int(math.floor(c_low)) - 1
            if min_supp is not None:
                cand = max(min_supp, cand)
            if hi_k - cand <= 160:
                lo_k = min(lo_k, cand)
        if x_max_override is None and c_high is not None:
            cand = int(math.ceil(c_high)) + 1
            if max_supp is not None:
                cand = min(max_supp, cand)
            if cand - lo_k <= 160:
                hi_k = max(hi_k, cand)
        if hi_k <= lo_k:
            hi_k = lo_k + 1
        if hi_k - lo_k > 180:
            # Cap extreme span cleanly around mean / cutoffs
            center = int(round(mean_v)) if mean_v is not None else (lo_k + hi_k) // 2
            lo_k = max(min_supp if min_supp is not None else lo_k, center - 80)
            hi_k = min(max_supp if max_supp is not None else hi_k, center + 80)

        ks = np.arange(lo_k, hi_k + 1, dtype=int)
        pmf_vals = np.nan_to_num(dist.cdf(ks) if is_cdf else dist.pmf(ks), nan=0.0, posinf=0.0, neginf=0.0)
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
            "curve_mode": curve_mode,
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

    # Expand viewing window if user X-cutoff lies outside default range (unless manual bounds specified)
    if x_min_override is not None:
        x_min = float(x_min_override)
    else:
        if c_low is not None:
            x_min = min(x_min, c_low - 0.25 * max(abs(x_max - x_min), 1.0))
        if lower_thresh is not None:
            x_min = max(lower_thresh, x_min)
    if x_max_override is not None:
        x_max = float(x_max_override)
    elif c_high is not None:
        x_max = max(x_max, c_high + 0.25 * max(abs(x_max - x_min), 1.0))
    if x_max <= x_min:
        raise ValidationError("X-axis upper bound must be strictly greater than lower bound.")

    xs = np.linspace(x_min, x_max, 240)
    if is_cdf:
        ys = np.nan_to_num(dist.cdf(xs), nan=0.0, posinf=1.0, neginf=0.0)
    else:
        # Guard singularity at threshold/origin for lower-bounded distributions
        if lower_thresh is not None:
            xs_eval = np.where(xs <= lower_thresh, lower_thresh + 1e-6, xs)
        else:
            xs_eval = xs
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
        "curve_mode": curve_mode,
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
