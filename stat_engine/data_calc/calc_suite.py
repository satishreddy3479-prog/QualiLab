"""Column/Row statistics, standardization, extended patterned data, mesh, and indicator variables."""

from __future__ import annotations

import datetime as dt
from typing import Any, Literal, Sequence

import numpy as np

from stat_engine.core.validation import ValidationError, is_missing, parse_numeric_series

CalcStatName = Literal[
    "sum",
    "mean",
    "stdev",
    "variance",
    "median",
    "minimum",
    "maximum",
    "range",
    "n",
    "n_missing",
    "ssq",
]

StandardizeMethod = Literal[
    "zscore",
    "subtract_mean",
    "divide_sd",
    "specify",
    "range_0_1",
    "range_pm1",
]


def _compute_vec_stat(arr: np.ndarray, stat: CalcStatName, n_missing: int) -> float:
    n = int(arr.size)
    if stat == "n":
        return float(n)
    if stat == "n_missing":
        return float(n_missing)
    if n == 0:
        raise ValidationError("Need at least 1 non-missing numeric value.")
    if stat == "sum":
        return float(np.sum(arr))
    if stat == "mean":
        return float(np.mean(arr))
    if stat == "median":
        return float(np.median(arr))
    if stat == "minimum":
        return float(np.min(arr))
    if stat == "maximum":
        return float(np.max(arr))
    if stat == "range":
        return float(np.max(arr) - np.min(arr))
    if stat == "ssq":
        return float(np.sum(arr * arr))
    if stat in ("stdev", "variance"):
        if n < 2:
            raise ValidationError(f"Need at least 2 non-missing values to compute {stat}.")
        centered = arr - np.mean(arr)
        var = float(np.sum(centered * centered) / (n - 1))
        return float(np.sqrt(var)) if stat == "stdev" else var
    raise ValidationError(f"Unsupported statistic '{stat}'.")


def compute_column_statistics(
    values: Sequence[Any],
    stat: CalcStatName = "mean",
    variable_name: str = "C1",
) -> dict[str, Any]:
    """Compute a summary statistic across a single numeric column."""
    if stat in ("n", "n_missing"):
        try:
            arr, n_miss = parse_numeric_series(values, variable_name, min_valid=0)
        except ValidationError:
            # Allow pure count even if empty or mixed
            arr = np.empty(0, dtype=np.float64)
            n_miss = sum(1 for v in values if is_missing(v))
    else:
        min_req = 2 if stat in ("stdev", "variance") else 1
        arr, n_miss = parse_numeric_series(values, variable_name, min_valid=min_req)

    val = _compute_vec_stat(arr, stat, n_miss)
    return {
        "kind": "column-statistics",
        "variable": variable_name,
        "stat": stat,
        "value": val,
        "n": int(arr.size),
        "n_missing": int(n_miss),
    }


def compute_row_statistics(
    columns: Sequence[Sequence[Any]],
    stat: CalcStatName = "mean",
) -> dict[str, Any]:
    """Compute row-by-row statistics across multiple worksheet columns."""
    if not columns:
        raise ValidationError("Select at least 1 column for Row Statistics.")
    max_len = max((len(c) for c in columns), default=0)
    if max_len == 0:
        raise ValidationError("Selected columns contain no rows.")

    out_vals: list[str] = []
    n_missing_rows = 0
    for r in range(max_len):
        nums: list[float] = []
        miss_in_row = 0
        for c_idx, col in enumerate(columns):
            raw = col[r] if r < len(col) else ""
            if is_missing(raw):
                miss_in_row += 1
                continue
            try:
                fval = float(raw)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Column {c_idx + 1} row {r + 1} is non-numeric ('{raw}').") from exc
            if not np.isfinite(fval):
                raise ValidationError(f"Column {c_idx + 1} row {r + 1} must be finite.")
            nums.append(fval)

        if stat in ("n", "n_missing"):
            out_vals.append(str(len(nums) if stat == "n" else miss_in_row))
            continue
        req = 2 if stat in ("stdev", "variance") else 1
        if len(nums) < req:
            out_vals.append("*")
            n_missing_rows += 1
            continue
        res = _compute_vec_stat(np.asarray(nums, dtype=np.float64), stat, miss_in_row)
        out_vals.append(str(round(res, 10) if not float(res).is_integer() else int(res)))

    return {
        "stat": stat,
        "n_rows": max_len,
        "n_missing_rows": n_missing_rows,
        "values": out_vals,
    }


def standardize_columns(
    columns: Sequence[Sequence[Any]],
    column_names: Sequence[str] | None = None,
    method: StandardizeMethod = "zscore",
    subtract_val: float = 0.0,
    divide_val: float = 1.0,
) -> dict[str, Any]:
    """Standardize numeric columns while preserving row alignment for missing values."""
    if not columns:
        raise ValidationError("Select at least 1 column to standardize.")
    names = list(column_names) if column_names else [f"C{i+1}" for i in range(len(columns))]
    if len(names) != len(columns):
        raise ValidationError("column_names length must match columns.")

    if method == "specify" and abs(divide_val) <= 1e-15:
        raise ValidationError("Custom divisor cannot be 0.")

    out_cols: list[list[str]] = []
    stats_used: list[dict[str, Any]] = []
    for col, cname in zip(columns, names):
        arr, n_miss = parse_numeric_series(col, cname, min_valid=2 if method in ("zscore", "divide_sd") else 1)
        mean_v = float(np.mean(arr))
        sd_v = float(np.std(arr, ddof=1)) if arr.size >= 2 else 0.0
        min_v = float(np.min(arr))
        max_v = float(np.max(arr))

        if method == "zscore":
            if sd_v <= 1e-15:
                raise ValidationError(f"Column '{cname}' has zero standard deviation; cannot Z-standardize.")
            a, b = mean_v, sd_v
        elif method == "subtract_mean":
            a, b = mean_v, 1.0
        elif method == "divide_sd":
            if sd_v <= 1e-15:
                raise ValidationError(f"Column '{cname}' has zero standard deviation; cannot divide by StDev.")
            a, b = 0.0, sd_v
        elif method == "specify":
            a, b = float(subtract_val), float(divide_val)
        elif method == "range_0_1":
            span = max_v - min_v
            if span <= 1e-15:
                raise ValidationError(f"Column '{cname}' is constant; cannot scale to [0, 1].")
            a, b = min_v, span
        elif method == "range_pm1":
            span = max_v - min_v
            if span <= 1e-15:
                raise ValidationError(f"Column '{cname}' is constant; cannot scale to [-1, 1].")
            a, b = (max_v + min_v) / 2.0, span / 2.0
        else:
            raise ValidationError(f"Unsupported standardization method '{method}'.")

        # Trim trailing empty cells like worksheet tools do
        end = len(col)
        while end > 0 and str(col[end - 1]).strip() == "":
            end -= 1
        aligned: list[str] = []
        for idx, raw in enumerate(col[:end]):
            if is_missing(raw):
                aligned.append("*")
                continue
            fval = float(raw)
            z = (fval - a) / b
            aligned.append(str(round(z, 10)))
        out_cols.append(aligned)
        stats_used.append({"name": cname, "subtract": a, "divide": b, "n": int(arr.size), "n_missing": int(n_miss)})

    return {"method": method, "columns": out_cols, "details": stats_used}


def generate_patterned_arbitrary(
    values: Sequence[float],
    repeat_each: int = 1,
    repeat_sequence: int = 1,
) -> list[float]:
    if not values:
        raise ValidationError("Provide at least 1 numeric value.")
    if repeat_each < 1 or repeat_sequence < 1:
        raise ValidationError("Repeat counts must be >= 1.")
    seq: list[float] = []
    for v in values:
        fv = float(v)
        if not np.isfinite(fv):
            raise ValidationError("Arbitrary numeric list contains non-finite value.")
        seq.extend([fv] * repeat_each)
        if len(seq) > 100_000:
            raise ValidationError("Patterned data exceeds 100,000 rows limit.")
    full = seq * repeat_sequence
    if len(full) > 100_000:
        raise ValidationError("Patterned data exceeds 100,000 rows limit.")
    return full


def generate_patterned_text(
    values: Sequence[str],
    repeat_each: int = 1,
    repeat_sequence: int = 1,
) -> list[str]:
    cleaned = [str(v).strip() for v in values if str(v).strip() != ""]
    if not cleaned:
        raise ValidationError("Provide at least 1 non-empty text value.")
    if repeat_each < 1 or repeat_sequence < 1:
        raise ValidationError("Repeat counts must be >= 1.")
    seq: list[str] = []
    for item in cleaned:
        seq.extend([item] * repeat_each)
        if len(seq) > 100_000:
            raise ValidationError("Patterned text exceeds 100,000 rows limit.")
    full = seq * repeat_sequence
    if len(full) > 100_000:
        raise ValidationError("Patterned text exceeds 100,000 rows limit.")
    return full


def _parse_iso_datetime(raw: str) -> dt.datetime:
    s = raw.strip()
    if not s:
        raise ValidationError("Date/Time value cannot be empty.")
    try:
        return dt.datetime.fromisoformat(s)
    except ValueError as exc:
        raise ValidationError(f"Invalid ISO date/time '{raw}'. Use YYYY-MM-DD or YYYY-MM-DDTHH:MM.") from exc


def _add_months(d: dt.datetime, months: int) -> dt.datetime:
    total_m = (d.year * 12 + (d.month - 1)) + months
    ny, nm = divmod(total_m, 12)
    nm += 1
    # Clamp day cleanly to valid end-of-month
    for day in range(d.day, 27, -1):
        try:
            return d.replace(year=ny, month=nm, day=day)
        except ValueError:
            continue
    return d.replace(year=ny, month=nm, day=1)


def generate_patterned_dates_simple(
    start_iso: str,
    end_iso: str,
    step: int = 1,
    unit: Literal["days", "weeks", "months", "hours"] = "days",
    repeat_each: int = 1,
    repeat_sequence: int = 1,
) -> list[str]:
    if step == 0:
        raise ValidationError("Date/Time step cannot be 0.")
    if repeat_each < 1 or repeat_sequence < 1:
        raise ValidationError("Repeat counts must be >= 1.")
    t0 = _parse_iso_datetime(start_iso)
    t1 = _parse_iso_datetime(end_iso)
    has_time = ("T" in start_iso or ":" in start_iso or unit == "hours")
    if (t1 - t0).total_seconds() * step < 0:
        raise ValidationError("Step sign does not move from start date toward end date.")

    seq: list[str] = []
    cur = t0
    k = 0
    while (cur <= t1) if step > 0 else (cur >= t1):
        formatted = cur.strftime("%Y-%m-%d %H:%M" if has_time else "%Y-%m-%d")
        seq.extend([formatted] * repeat_each)
        if len(seq) > 100_000:
            raise ValidationError("Patterned date sequence exceeds 100,000 rows limit.")
        k += 1
        if unit == "days":
            cur = cur + dt.timedelta(days=step)
        elif unit == "weeks":
            cur = cur + dt.timedelta(weeks=step)
        elif unit == "hours":
            cur = cur + dt.timedelta(hours=step)
        elif unit == "months":
            cur = _add_months(t0, k * step)
        else:
            raise ValidationError(f"Unsupported date step unit '{unit}'.")

    full = seq * repeat_sequence
    if len(full) > 100_000:
        raise ValidationError("Patterned date sequence exceeds 100,000 rows limit.")
    return full


def generate_patterned_dates_arbitrary(
    dates_iso: Sequence[str],
    repeat_each: int = 1,
    repeat_sequence: int = 1,
) -> list[str]:
    cleaned = [d.strip() for d in dates_iso if d.strip() != ""]
    if not cleaned:
        raise ValidationError("Provide at least 1 date/time value.")
    if repeat_each < 1 or repeat_sequence < 1:
        raise ValidationError("Repeat counts must be >= 1.")
    parsed: list[str] = []
    for raw in cleaned:
        d = _parse_iso_datetime(raw)
        has_time = "T" in raw or ":" in raw
        parsed.append(d.strftime("%Y-%m-%d %H:%M" if has_time else "%Y-%m-%d"))
    seq: list[str] = []
    for item in parsed:
        seq.extend([item] * repeat_each)
    full = seq * repeat_sequence
    if len(full) > 100_000:
        raise ValidationError("Patterned date sequence exceeds 100,000 rows limit.")
    return full


def make_mesh_data(
    x_low: float,
    x_high: float,
    nx: int,
    y_low: float,
    y_high: float,
    ny: int,
) -> dict[str, Any]:
    """Generate a regular 2D Cartesian (X, Y) mesh grid for contour and 3D surface modeling."""
    if nx < 2 or ny < 2:
        raise ValidationError("Mesh grid counts nx and ny must each be >= 2.")
    if nx * ny > 100_000:
        raise ValidationError("Total mesh rows (nx * ny) exceeds 100,000 rows limit.")
    if not (np.isfinite(x_low) and np.isfinite(x_high) and np.isfinite(y_low) and np.isfinite(y_high)):
        raise ValidationError("Mesh bounds must be finite.")
    if x_high <= x_low or y_high <= y_low:
        raise ValidationError("High bound must be strictly greater than low bound for both X and Y.")

    xs = np.linspace(x_low, x_high, nx)
    ys = np.linspace(y_low, y_high, ny)
    xx, yy = np.meshgrid(xs, ys, indexing="ij")
    return {
        "x": [round(float(v), 10) for v in xx.ravel()],
        "y": [round(float(v), 10) for v in yy.ravel()],
        "n_rows": int(nx * ny),
    }


def make_indicator_variables(
    values: Sequence[Any],
    column_name: str = "Factor",
) -> dict[str, Any]:
    """Create binary 0/1 dummy indicator columns for each unique non-missing category."""
    end = len(values)
    while end > 0 and str(values[end - 1]).strip() == "":
        end -= 1
    trimmed = values[:end]
    if not trimmed:
        raise ValidationError(f"Column '{column_name}' has no non-empty rows.")

    levels: list[str] = []
    seen: set[str] = set()
    for raw in trimmed:
        if is_missing(raw):
            continue
        tok = str(raw).strip()
        if tok not in seen:
            seen.add(tok)
            levels.append(tok)

    if not levels:
        raise ValidationError(f"Column '{column_name}' contains only missing values.")
    if len(levels) > 50:
        raise ValidationError(f"Column '{column_name}' has {len(levels)} unique categories (limit 50).")

    levels_sorted = sorted(levels)
    indicators: list[dict[str, Any]] = []
    for lvl in levels_sorted:
        col_vals = [
            "*" if is_missing(raw) else ("1" if str(raw).strip() == lvl else "0")
            for raw in trimmed
        ]
        indicators.append({"level": lvl, "name": f"{column_name}_{lvl}", "values": col_vals})

    return {"column": column_name, "levels": levels_sorted, "indicators": indicators}
