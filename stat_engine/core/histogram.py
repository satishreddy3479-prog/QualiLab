"""Pretty Minitab-style histogram binning with round bin widths and midpoint-aligned intervals."""

from __future__ import annotations

import math
from typing import Literal

import numpy as np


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
