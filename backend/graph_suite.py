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


def compute_probability_distribution_plot(
    distribution: Literal["normal", "t", "chi2", "f", "weibull", "binomial", "poisson"],
    params: dict[str, float],
    shade_mode: Literal["x", "probability"] = "probability",
    tail: Literal["left", "right", "both", "middle"] = "right",
    x1: float | None = None,
    x2: float | None = None,
    prob: float | None = 0.05,
) -> dict[str, Any]:
    """Compute exact PDF/PMF curve and shaded tail probabilities using scipy.stats."""
    is_discrete = distribution in ("binomial", "poisson")

    if distribution == "normal":
        mu = float(params.get("mean", 0.0))
        sd = float(params.get("stdev", 1.0))
        if sd <= 0:
            raise ValidationError("Normal stdev must be > 0.")
        dist = stats.norm(loc=mu, scale=sd)
        x_min, x_max = mu - 4.0 * sd, mu + 4.0 * sd
    elif distribution == "t":
        df = float(params.get("df", 10.0))
        if df <= 0:
            raise ValidationError("Student's t df must be > 0.")
        dist = stats.t(df=df)
        q_lo = float(dist.ppf(0.0005))
        q_hi = float(dist.ppf(0.9995))
        x_min, x_max = max(q_lo, -8.0), min(q_hi, 8.0)
    elif distribution == "chi2":
        df = float(params.get("df", 5.0))
        if df <= 0:
            raise ValidationError("Chi-Square df must be > 0.")
        dist = stats.chi2(df=df)
        x_min, x_max = 0.0, float(dist.ppf(0.999))
    elif distribution == "f":
        dfn = float(params.get("dfn", 3.0))
        dfd = float(params.get("dfd", 20.0))
        if dfn <= 0 or dfd <= 0:
            raise ValidationError("F-distribution numerator/denominator df must be > 0.")
        dist = stats.f(dfn=dfn, dfd=dfd)
        x_min, x_max = 0.0, min(float(dist.ppf(0.995)), 25.0)
    elif distribution == "weibull":
        shape = float(params.get("shape", 2.0))
        scale = float(params.get("scale", 10.0))
        if shape <= 0 or scale <= 0:
            raise ValidationError("Weibull shape and scale must be > 0.")
        dist = stats.weibull_min(c=shape, loc=0.0, scale=scale)
        x_min, x_max = 0.0, float(dist.ppf(0.998))
    elif distribution == "binomial":
        n_trials = int(params.get("n", 20))
        p_suc = float(params.get("p", 0.3))
        if n_trials < 1 or not (0.0 < p_suc < 1.0):
            raise ValidationError("Binomial requires n >= 1 and 0 < p < 1.")
        dist = stats.binom(n=n_trials, p=p_suc)
        x_min, x_max = 0.0, float(n_trials)
    elif distribution == "poisson":
        lam = float(params.get("mean", 5.0))
        if lam <= 0:
            raise ValidationError("Poisson mean (lambda) must be > 0.")
        dist = stats.poisson(mu=lam)
        x_min, x_max = 0.0, max(12.0, float(dist.ppf(0.999)))
    else:
        raise ValidationError(f"Unsupported distribution '{distribution}'.")

    # Resolve cutoff bounds (c_low, c_high) and exact shaded probability
    c_low: float | None = None
    c_high: float | None = None
    shaded_prob = 0.0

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
        ks = np.arange(int(x_min), int(x_max) + 1, dtype=int)
        pmf_vals = dist.pmf(ks)
        shaded_flags = []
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
        return {
            "distribution": distribution,
            "is_discrete": True,
            "tail": tail,
            "shaded_prob": float(np.clip(shaded_prob, 0.0, 1.0)),
            "c_low": c_low,
            "c_high": c_high,
            "xs": ks.tolist(),
            "ys": pmf_vals.tolist(),
            "shaded_mask": shaded_flags,
        }

    # Expand viewing window if user X-cutoff lies outside default range
    if c_low is not None:
        x_min = min(x_min, c_low - 0.25 * max(abs(x_max - x_min), 1.0))
    if c_high is not None:
        x_max = max(x_max, c_high + 0.25 * max(abs(x_max - x_min), 1.0))
    if distribution in ("chi2", "f", "weibull"):
        x_min = max(0.0, x_min)

    xs = np.linspace(x_min, x_max, 240)
    # Guard singularity at x=0 for chi2(df<2) or weibull(shape<1)
    xs_eval = np.where((xs <= 0) & (distribution in ("chi2", "f", "weibull")), 1e-6, xs)
    ys = np.nan_to_num(dist.pdf(xs_eval), nan=0.0, posinf=0.0, neginf=0.0)
    # Cap extreme PDF spikes near 0
    finite_y = ys[np.isfinite(ys)]
    if finite_y.size > 0:
        cap = float(np.percentile(finite_y, 98)) * 2.5
        if cap > 0:
            ys = np.minimum(ys, cap)

    shaded_ys: list[float | None] = []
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

    return {
        "distribution": distribution,
        "is_discrete": False,
        "tail": tail,
        "shaded_prob": float(np.clip(shaded_prob, 0.0, 1.0)),
        "c_low": c_low,
        "c_high": c_high,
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
