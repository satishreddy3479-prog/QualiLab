"""Strict input validation and Minitab missing-value (*) handling.

Never silently coerce non-numeric garbage into zeros or fabricate values.
"""

from __future__ import annotations

import math
from typing import Any, Sequence

import numpy as np


class ValidationError(ValueError):
    """Raised when worksheet input fails statistical or structural validation."""


MISSING_TOKENS = frozenset({"", "*", "na", "n/a", "nan", "null", "none"})


def is_missing(value: Any) -> bool:
    """Return True if value represents a Minitab missing observation (* or empty)."""
    if value is None:
        return True
    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
        return True
    if isinstance(value, str):
        return value.strip().lower() in MISSING_TOKENS
    return False


def parse_numeric_series(
    values: Sequence[Any],
    column_label: str = "Variable",
    min_valid: int = 1,
    require_nonzero_variance: bool = False,
) -> tuple[np.ndarray, int]:
    """Parse a raw column into a finite float64 NumPy array and missing count N*.

    Raises ValidationError on non-numeric strings or insufficient valid points.
    """
    arr, _rows, missing_count = parse_numeric_rows(values, column_label, min_valid, require_nonzero_variance)
    return arr, missing_count


def parse_numeric_rows(
    values: Sequence[Any],
    column_label: str = "Variable",
    min_valid: int = 1,
    require_nonzero_variance: bool = False,
) -> tuple[np.ndarray, np.ndarray, int]:
    """Like parse_numeric_series, but also returns the 0-based worksheet row of every valid value.

    Time-ordered methods (moving ranges, subgroups by position) need the rows so that a blank
    cell is never bridged or used to shift later observations.
    """
    valid: list[float] = []
    rows: list[int] = []
    missing_count = 0

    for idx, raw in enumerate(values, start=1):
        if is_missing(raw):
            missing_count += 1
            continue
        if isinstance(raw, bool):
            raise ValidationError(
                f"Column '{column_label}' row {idx} contains boolean value '{raw}', expected numeric."
            )
        try:
            num = float(raw)
        except (TypeError, ValueError) as exc:
            raise ValidationError(
                f"Column '{column_label}' row {idx} contains non-numeric value '{raw}'."
            ) from exc
        if not math.isfinite(num):
            raise ValidationError(
                f"Column '{column_label}' row {idx} is not finite ('{raw}')."
            )
        valid.append(num)
        rows.append(idx - 1)

    arr = np.asarray(valid, dtype=np.float64)
    if arr.size < min_valid:
        raise ValidationError(
            f"Column '{column_label}' requires at least {min_valid} valid numeric observations; found {arr.size} (missing: {missing_count})."
        )
    if require_nonzero_variance and arr.size >= 2 and float(np.ptp(arr)) == 0.0:
        raise ValidationError(
            f"Column '{column_label}' has zero variance (all {arr.size} values equal {arr[0]})."
        )
    return arr, np.asarray(rows, dtype=np.int64), missing_count


def consecutive_moving_ranges(arr: np.ndarray, rows: np.ndarray, span: int = 2, exclude: np.ndarray | None = None) -> np.ndarray:
    """Moving ranges of `span` adjacent worksheet rows, aligned with `arr`.

    Entry i is the range of observations i-span+1..i, or NaN when that window is incomplete
    (a missing row inside it, the start of the series, or an excluded/omitted point), as in Minitab.
    """
    n = int(arr.size)
    out = np.full(n, np.nan, dtype=np.float64)
    if span < 2 or n < span:
        return out
    contiguous = (rows[span - 1 :] - rows[: n - span + 1]) == (span - 1)
    if exclude is not None:
        excl_win = np.lib.stride_tricks.sliding_window_view(exclude, span)
        contiguous = contiguous & (~np.any(excl_win, axis=1))
    if span == 2:
        ranges = np.abs(arr[1:] - arr[:-1])
    else:
        win = np.lib.stride_tricks.sliding_window_view(arr, span)
        ranges = np.ptp(win, axis=1)
    out[span - 1 :] = np.where(contiguous, ranges, np.nan)
    return out


def parse_paired_series(
    x_values: Sequence[Any],
    y_values: Sequence[Any],
    x_label: str = "X",
    y_label: str = "Y",
    min_valid: int = 2,
) -> tuple[np.ndarray, np.ndarray, int]:
    """Parse paired observations, performing listwise deletion on missing pairs."""
    if len(x_values) != len(y_values):
        raise ValidationError(
            f"Columns '{x_label}' (len={len(x_values)}) and '{y_label}' (len={len(y_values)}) must have equal length."
        )

    xs: list[float] = []
    ys: list[float] = []
    missing_pairs = 0

    for idx, (rx, ry) in enumerate(zip(x_values, y_values), start=1):
        if is_missing(rx) or is_missing(ry):
            missing_pairs += 1
            continue
        if isinstance(rx, bool) or isinstance(ry, bool):
            raise ValidationError(f"Row {idx} contains boolean value in numeric pair.")
        try:
            nx = float(rx)
        except (TypeError, ValueError) as exc:
            raise ValidationError(
                f"Column '{x_label}' row {idx} contains non-numeric value '{rx}'."
            ) from exc
        try:
            ny = float(ry)
        except (TypeError, ValueError) as exc:
            raise ValidationError(
                f"Column '{y_label}' row {idx} contains non-numeric value '{ry}'."
            ) from exc
        if not (math.isfinite(nx) and math.isfinite(ny)):
            raise ValidationError(f"Row {idx} contains non-finite value.")
        xs.append(nx)
        ys.append(ny)

    x_arr = np.asarray(xs, dtype=np.float64)
    y_arr = np.asarray(ys, dtype=np.float64)
    if x_arr.size < min_valid:
        raise ValidationError(
            f"Need at least {min_valid} complete numeric pairs for '{x_label}' and '{y_label}'; found {x_arr.size}."
        )
    return x_arr, y_arr, missing_pairs


def parse_grouped_series(
    values: Sequence[Any],
    groups: Sequence[Any],
    val_label: str = "Response",
    grp_label: str = "Group",
    min_per_group: int = 1,
) -> tuple[dict[str, np.ndarray], int]:
    """Split numeric response by categorical/numeric group column (preserving first-seen order)."""
    if len(values) != len(groups):
        raise ValidationError(
            f"Columns '{val_label}' (len={len(values)}) and '{grp_label}' (len={len(groups)}) must have equal length."
        )

    buckets: dict[str, list[float]] = {}
    missing_rows = 0

    for idx, (rv, rg) in enumerate(zip(values, groups), start=1):
        if is_missing(rv) or is_missing(rg):
            missing_rows += 1
            continue
        if isinstance(rv, bool):
            raise ValidationError(f"Column '{val_label}' row {idx} contains boolean value.")
        try:
            num = float(rv)
        except (TypeError, ValueError) as exc:
            raise ValidationError(
                f"Column '{val_label}' row {idx} contains non-numeric value '{rv}'."
            ) from exc
        if not math.isfinite(num):
            raise ValidationError(f"Column '{val_label}' row {idx} is not finite.")
        key = str(rg).strip()
        buckets.setdefault(key, []).append(num)

    if not buckets:
        raise ValidationError(
            f"No valid paired observations found for '{val_label}' by '{grp_label}'."
        )

    result: dict[str, np.ndarray] = {}
    for key, vals in buckets.items():
        if len(vals) < min_per_group:
            raise ValidationError(
                f"Group '{key}' in '{grp_label}' has {len(vals)} observations; minimum required is {min_per_group}."
            )
        result[key] = np.asarray(vals, dtype=np.float64)

    return result, missing_rows


def _is_pure_categorical_column(values: Sequence[Any]) -> bool:
    """Return True when every non-missing entry is a non-numeric, non-boolean string."""
    saw_token = False
    for v in values:
        if is_missing(v):
            continue
        saw_token = True
        if isinstance(v, bool):
            return False
        try:
            float(v)
            return False
        except (TypeError, ValueError):
            continue
    return saw_token


def resolve_two_sample_inputs(
    sample1: Sequence[Any],
    sample2: Sequence[Any],
    label1: str = "Sample 1",
    label2: str = "Sample 2",
    *,
    min_valid: int = 2,
    require_nonzero_variance: bool = False,
) -> tuple[np.ndarray, int, str, np.ndarray, int, str]:
    """Resolve either two separate numeric columns OR stacked (Values, Group) columns."""
    try:
        a2, m2 = parse_numeric_series(
            sample2,
            column_label=label2,
            min_valid=min_valid,
            require_nonzero_variance=require_nonzero_variance,
        )
    except ValidationError as exc2:
        if len(sample1) == len(sample2) and _is_pure_categorical_column(sample2):
            groups, missing_rows = parse_grouped_series(
                sample1,
                sample2,
                val_label=label1,
                grp_label=label2,
                min_per_group=min_valid,
            )
            if len(groups) != 2:
                raise ValidationError(
                    f"Stacked 2-sample analysis requires exactly 2 distinct groups in '{label2}' (found {len(groups)})."
                ) from exc2
            items = list(groups.items())
            (g1, arr1), (g2, arr2) = items[0], items[1]
            if require_nonzero_variance:
                for g_name, arr in ((g1, arr1), (g2, arr2)):
                    if float(np.std(arr, ddof=1)) == 0.0:
                        raise ValidationError(
                            f"Group '{g_name}' has zero variance (all values are identical)."
                        ) from exc2
            return arr1, missing_rows, str(g1), arr2, 0, str(g2)
        raise

    a1, m1 = parse_numeric_series(
        sample1,
        column_label=label1,
        min_valid=min_valid,
        require_nonzero_variance=require_nonzero_variance,
    )
    return a1, m1, label1, a2, m2, label2
