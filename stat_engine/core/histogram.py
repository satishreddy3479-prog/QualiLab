"""Pretty Minitab-style histogram binning with round bin widths and aligned edges."""

from __future__ import annotations

import math

import numpy as np


def compute_pretty_histogram(arr: np.ndarray) -> tuple[np.ndarray, np.ndarray, float]:
    """Compute histogram counts, round aligned bin edges, and exact bin width."""
    n = int(arr.size)
    x_min = float(np.min(arr))
    x_max = float(np.max(arr))
    span = x_max - x_min

    if span <= 0.0:
        half = abs(x_min) * 0.05 if x_min != 0.0 else 0.5
        edges = np.linspace(x_min - half, x_max + half, 6)
        counts, bin_edges = np.histogram(arr, bins=edges)
        return counts, bin_edges, float(bin_edges[1] - bin_edges[0])

    # Minitab-style granular nice-interval binning (~16 bars for N=100 Mounting Height)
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

    start = float(f"{math.floor(x_min / step) * step:.12g}")
    end = float(f"{math.ceil(x_max / step) * step:.12g}")
    if end <= x_max:
        end = float(f"{end + step:.12g}")
    if start > x_min:
        start = float(f"{start - step:.12g}")

    n_edges = max(2, int(round((end - start) / step)) + 1)
    edges = np.array([float(f"{start + i * step:.12g}") for i in range(n_edges)], dtype=np.float64)
    counts, bin_edges = np.histogram(arr, bins=edges)
    return counts, bin_edges, float(bin_edges[1] - bin_edges[0])
