"""Pretty Minitab-style histogram binning with round bin widths and midpoint-aligned intervals."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats


def compute_pretty_histogram(
    arr: np.ndarray,
    bin_mode: Literal["midpoint", "cutpoint"] = "midpoint",
) -> tuple[np.ndarray, np.ndarray, float]:
    """Compute histogram counts, round midpoint/cutpoint aligned bin edges, and exact bin width.

    Defaults to Minitab-style Midpoint binning: bin centers lie on nice 1/2/2.5/5 * 10^k
    multiples and cutpoints fall at midpoint +/- 0.5 * step (so boundary values enter [a, b)).
    """
    n = int(arr.size)
    x_min = float(np.min(arr))
    x_max = float(np.max(arr))
    span = x_max - x_min

    if span <= 0.0:
        half = abs(x_min) * 0.05 if x_min != 0.0 else 0.5
        edges = np.linspace(x_min - half, x_max + half, 6)
        counts, bin_edges = np.histogram(arr, bins=edges)
        return counts, bin_edges, float(bin_edges[1] - bin_edges[0])

    target_bins = max(10, min(25, int(round(2.5 * (n ** (1.0 / 3.0))))))

    raw_step = span / target_bins
    exp = math.floor(math.log10(raw_step))
    mag = 10.0**exp
    frac = raw_step / mag
    step_mult = 10.0
    for threshold, nice in ((1.4, 1.0), (2.25, 2.0), (3.5, 2.5), (7.5, 5.0)):
        if frac < threshold:
            step_mult = nice
            break
    step = float(f"{step_mult * mag:.12g}")

    if bin_mode == "midpoint":
        first_center = float(f"{math.floor(x_min / step + 0.5) * step:.12g}")
        last_center = float(f"{math.floor(x_max / step + 0.5) * step:.12g}")
        start = float(f"{first_center - 0.5 * step:.12g}")
        end = float(f"{last_center + 0.5 * step:.12g}")
    else:
        start = float(f"{math.floor(x_min / step) * step:.12g}")
        end = float(f"{math.ceil(x_max / step) * step:.12g}")

    while start > x_min + 1e-12:
        start = float(f"{start - step:.12g}")
    while end <= x_max + 1e-12:
        end = float(f"{end + step:.12g}")

    n_edges = max(2, int(round((end - start) / step)) + 1)
    edges = np.array([float(f"{start + i * step:.12g}") for i in range(n_edges)], dtype=np.float64)
    counts, bin_edges = np.histogram(arr, bins=edges)

    # Trim empty outer padding bins if any arose from floating boundary safety
    while len(counts) > 1 and counts[0] == 0:
        counts = counts[1:]
        bin_edges = bin_edges[1:]
    while len(counts) > 1 and counts[-1] == 0:
        counts = counts[:-1]
        bin_edges = bin_edges[:-1]

    return counts, bin_edges, float(bin_edges[1] - bin_edges[0])


def build_boxplot_stats(arr: np.ndarray) -> dict[str, Any]:
    """Compute Minitab Type-6 quartile and 1.5*IQR Tukey boxplot payload."""
    clean = np.asarray(arr, dtype=np.float64)
    q1 = float(np.quantile(clean, 0.25, method="weibull"))
    median = float(np.median(clean))
    q3 = float(np.quantile(clean, 0.75, method="weibull"))
    iqr = q3 - q1
    lower_fence = q1 - 1.5 * iqr
    upper_fence = q3 + 1.5 * iqr
    inliers = clean[(clean >= lower_fence) & (clean <= upper_fence)]
    outliers = clean[(clean < lower_fence) | (clean > upper_fence)]
    whisker_low = float(np.min(inliers)) if inliers.size > 0 else float(np.min(clean))
    whisker_high = float(np.max(inliers)) if inliers.size > 0 else float(np.max(clean))
    return {
        "q1": q1,
        "median": median,
        "q3": q3,
        "whisker_low": whisker_low,
        "whisker_high": whisker_high,
        "outliers": outliers.tolist(),
        "mean": float(np.mean(clean)),
    }


def build_histogram_stats(
    arr: np.ndarray,
    *,
    mean: float | None = None,
    stdev: float | None = None,
) -> dict[str, Any]:
    """Compute Minitab-style histogram bins and scaled normal density overlay."""
    clean = np.asarray(arr, dtype=np.float64)
    counts, bin_edges, bin_width = compute_pretty_histogram(clean)
    bin_centers = 0.5 * (bin_edges[:-1] + bin_edges[1:])
    n = int(clean.size)
    m = float(np.mean(clean)) if mean is None else float(mean)
    sd = (float(np.std(clean, ddof=1)) if n >= 2 else 0.0) if stdev is None else float(stdev)
    if sd > 0.0:
        curve_min = min(float(bin_edges[0]), m - 4.0 * sd)
        curve_max = max(float(bin_edges[-1]), m + 4.0 * sd)
        x_grid = np.linspace(curve_min, curve_max, 160)
        y_counts = stats.norm.pdf(x_grid, loc=m, scale=sd) * n * bin_width
        x_curve, y_curve = x_grid.tolist(), y_counts.tolist()
    else:
        x_curve, y_curve = [], []
    return {
        "counts": counts.tolist(),
        "bin_edges": bin_edges.tolist(),
        "bin_centers": bin_centers.tolist(),
        "normal_curve_x": x_curve,
        "normal_curve_y": y_curve,
    }


def build_single_sample_plot_data(
    arr: np.ndarray,
    label: str,
    reference_value: float | None = None,
) -> dict[str, Any]:
    """Build lightweight plot payload (values, histogram, boxplot) for 1-sample analyses."""
    clean = np.asarray(arr, dtype=np.float64)
    return {
        "label": str(label),
        "values": clean.tolist(),
        "mean": float(np.mean(clean)),
        "median": float(np.median(clean)),
        "reference_value": float(reference_value) if reference_value is not None else None,
        "histogram": build_histogram_stats(clean),
        "boxplot": build_boxplot_stats(clean),
    }


def build_grouped_plot_data(groups: Sequence[tuple[str, np.ndarray]]) -> dict[str, Any]:
    """Build lightweight grouped plot payload for multi-sample / ANOVA comparisons."""
    out_groups: list[dict[str, Any]] = []
    for lbl, g_arr in groups:
        clean = np.asarray(g_arr, dtype=np.float64)
        out_groups.append(
            {
                "label": str(lbl),
                "values": clean.tolist(),
                "mean": float(np.mean(clean)),
                "median": float(np.median(clean)),
                "boxplot": build_boxplot_stats(clean),
            }
        )
    return {"groups": out_groups}
