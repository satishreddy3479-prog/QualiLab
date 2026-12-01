"""Data manipulation (Stack, Unstack, Sort) and Calc (Patterned, Random, Safe AST Calculator)."""

from __future__ import annotations

import ast
import math
import operator
from typing import Any, Literal, Mapping, Sequence

import numpy as np

from stat_engine.core.validation import ValidationError, is_missing, parse_numeric_series


def stack_columns(
    columns: Sequence[Sequence[Any]],
    column_labels: Sequence[str],
) -> dict[str, Any]:
    """Stack multiple worksheet columns into one data column and one subscript label column."""
    if len(columns) < 2:
        raise ValidationError("Select at least 2 columns to stack.")
    if len(columns) != len(column_labels):
        raise ValidationError("Columns and labels must match.")

    stacked_vals: list[str] = []
    subscripts: list[str] = []
    for col, lbl in zip(columns, column_labels):
        # Trim trailing empty cells per column
        end = len(col)
        while end > 0 and str(col[end - 1]).strip() == "":
            end -= 1
        for raw in col[:end]:
            stacked_vals.append("*" if is_missing(raw) else str(raw))
            subscripts.append(lbl)

    if not stacked_vals:
        raise ValidationError("Selected columns contain no data to stack.")

    return {"values": stacked_vals, "subscripts": subscripts}


def unstack_column(
    values: Sequence[Any],
    subscripts: Sequence[Any],
) -> dict[str, list[str]]:
    """Unstack one data column by subscript values into separate named columns."""
    if len(values) != len(subscripts):
        raise ValidationError("Data column and subscript column must have equal length.")
    buckets: dict[str, list[str]] = {}
    for rv, rs in zip(values, subscripts):
        if is_missing(rs):
            continue
        key = str(rs).strip()
        buckets.setdefault(key, []).append("*" if is_missing(rv) else str(rv))
    if not buckets:
        raise ValidationError("No non-missing subscript groups found to unstack.")
    return buckets


def sort_worksheet_columns(
    columns: Sequence[Sequence[Any]],
    by_col_index: int,
    descending: bool = False,
) -> list[list[str]]:
    """Sort all given columns synchronously by the specified column index."""
    if not columns or by_col_index < 0 or by_col_index >= len(columns):
        raise ValidationError("Invalid sort column index.")

    max_len = max(len(c) for c in columns)
    if max_len == 0:
        return [list(c) for c in columns]

    key_col = columns[by_col_index]

    def _sort_key(row_i: int) -> tuple[int, int, float | str]:
        raw = key_col[row_i] if row_i < len(key_col) else ""
        if is_missing(raw):
            return (1, 0, "")
        try:
            num = float(raw)
            if math.isfinite(num):
                return (0, 0, -num if descending else num)
        except (TypeError, ValueError):
            pass
        s = str(raw)
        return (0, 1, s)

    indices = list(range(max_len))
    indices.sort(key=_sort_key)
    if descending:
        # Handle string sorting descending while keeping missing last
        non_missing = [i for i in indices if not is_missing(key_col[i] if i < len(key_col) else "")]
        missing = [i for i in indices if is_missing(key_col[i] if i < len(key_col) else "")]
        # Check if string-typed
        if any(
            not is_missing(key_col[i] if i < len(key_col) else "")
            and _is_non_numeric(key_col[i])
            for i in non_missing
        ):
            non_missing.sort(key=lambda i: str(key_col[i]), reverse=True)
            indices = non_missing + missing

    return [[str(col[i]) if i < len(col) else "" for i in indices] for col in columns]


def _is_non_numeric(raw: Any) -> bool:
    try:
        float(raw)
        return False
    except (TypeError, ValueError):
        return True


def generate_patterned_data(
    start: float,
    end: float,
    step: float = 1.0,
    repeat_each: int = 1,
    repeat_sequence: int = 1,
) -> list[float]:
    """Generate Minitab-style patterned numeric sequence."""
    if step == 0.0:
        raise ValidationError("Step cannot be 0.")
    if repeat_each < 1 or repeat_sequence < 1:
        raise ValidationError("Repeat counts must be >= 1.")
    if (end - start) * step < 0:
        raise ValidationError("Step sign does not move from start toward end.")

    seq: list[float] = []
    cur = start
    eps = abs(step) * 1e-9
    while (cur <= end + eps) if step > 0 else (cur >= end - eps):
        for _ in range(repeat_each):
            seq.append(round(cur, 12))
        cur += step
        if len(seq) > 100_000:
            raise ValidationError("Patterned data exceeds 100,000 rows limit.")

    full = seq * repeat_sequence
    if len(full) > 100_000:
        raise ValidationError("Patterned data exceeds 100,000 rows limit.")
    return full


def generate_random_data(
    n: int,
    distribution: Literal["normal", "uniform", "weibull", "exponential", "binomial", "poisson"],
    param1: float,
    param2: float = 1.0,
    seed: int | None = None,
) -> list[float | int]:
    """Generate random data from specified distribution using NumPy PCG64."""
    if n < 1 or n > 100_000:
        raise ValidationError("Row count n must be between 1 and 100,000.")
    rng = np.random.default_rng(seed)

    if distribution == "normal":
        if param2 <= 0:
            raise ValidationError("Normal StDev must be > 0.")
        return rng.normal(loc=param1, scale=param2, size=n).tolist()
    if distribution == "uniform":
        if param2 <= param1:
            raise ValidationError("Uniform upper bound must be > lower bound.")
        return rng.uniform(low=param1, high=param2, size=n).tolist()
    if distribution == "weibull":
        if param1 <= 0 or param2 <= 0:
            raise ValidationError("Weibull shape and scale must be > 0.")
        return (param2 * rng.weibull(a=param1, size=n)).tolist()
    if distribution == "exponential":
        if param1 <= 0:
            raise ValidationError("Exponential scale/mean must be > 0.")
        return rng.exponential(scale=param1, size=n).tolist()
    if distribution == "binomial":
        trials = int(param1)
        if trials < 1 or not (0.0 <= param2 <= 1.0):
            raise ValidationError("Binomial requires trials >= 1 and p in [0, 1].")
        return rng.binomial(n=trials, p=param2, size=n).tolist()
    if distribution == "poisson":
        if param1 <= 0:
            raise ValidationError("Poisson mean lambda must be > 0.")
        return rng.poisson(lam=param1, size=n).tolist()
    raise ValidationError(f"Unsupported distribution '{distribution}'.")


_BIN_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
}

_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}

_ROW_FUNCS = {
    "ABS": np.abs,
    "SQRT": np.sqrt,
    "SQ": lambda a: np.square(a),
    "LOG": np.log,
    "LN": np.log,
    "LOG10": np.log10,
    "EXP": np.exp,
    "ROUND": np.round,
    "CEIL": np.ceil,
    "FLOOR": np.floor,
    "SIGN": np.sign,
    "SIN": np.sin,
    "COS": np.cos,
    "TAN": np.tan,
}

_COL_FUNCS = {
    "MEAN": lambda a: float(np.nanmean(a)),
    "STDEV": lambda a: float(np.nanstd(a, ddof=1)),
    "VAR": lambda a: float(np.nanvar(a, ddof=1)),
    "SUM": lambda a: float(np.nansum(a)),
    "MIN": lambda a: float(np.nanmin(a)),
    "MAX": lambda a: float(np.nanmax(a)),
    "MEDIAN": lambda a: float(np.nanmedian(a)),
    "RANGE": lambda a: float(np.nanmax(a) - np.nanmin(a)),
    "COUNT": lambda a: float(np.sum(~np.isnan(a))),
}


def evaluate_column_expression(
    expression: str,
    columns: Mapping[str, Sequence[Any]],
) -> list[str]:
    """Safely evaluate a Minitab-style column math expression using Python AST."""
    expr = expression.strip()
    if not expr:
        raise ValidationError("Expression cannot be empty.")

    try:
        tree = ast.parse(expr, mode="eval")
    except SyntaxError as exc:
        raise ValidationError(f"Invalid expression syntax: {exc.msg}") from exc

    # Determine output length from referenced columns
    referenced: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and node.id.upper() in columns:
            referenced.add(node.id.upper())
        elif isinstance(node, ast.Name) and node.id in columns:
            referenced.add(node.id)

    if not referenced:
        raise ValidationError("Expression must reference at least one worksheet column (e.g., C1).")

    col_arrays: dict[str, np.ndarray] = {}
    max_len = 0
    for cid in referenced:
        raw_col = columns[cid]
        # Trim trailing empty
        end = len(raw_col)
        while end > 0 and str(raw_col[end - 1]).strip() == "":
            end -= 1
        max_len = max(max_len, end)

    if max_len == 0:
        raise ValidationError("Referenced columns contain no data.")

    for cid in referenced:
        raw_col = columns[cid]
        arr = np.full(max_len, np.nan, dtype=np.float64)
        for i in range(min(max_len, len(raw_col))):
            val = raw_col[i]
            if is_missing(val):
                continue
            try:
                arr[i] = float(val)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Column {cid} row {i+1} is non-numeric ('{val}').") from exc
        col_arrays[cid.upper()] = arr

    def _eval(node: ast.AST) -> np.ndarray | float:
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
            return float(node.value)
        if isinstance(node, ast.Name):
            key = node.id.upper()
            if key in col_arrays:
                return col_arrays[key]
            raise ValidationError(f"Unknown identifier '{node.id}' in expression.")
        if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY_OPS:
            return _UNARY_OPS[type(node.op)](_eval(node.operand))
        if isinstance(node, ast.BinOp) and type(node.op) in _BIN_OPS:
            left = _eval(node.left)
            right = _eval(node.right)
            with np.errstate(divide="ignore", invalid="ignore"):
                return _BIN_OPS[type(node.op)](left, right)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            fname = node.func.id.upper()
            if len(node.args) != 1:
                raise ValidationError(f"Function '{fname}' expects 1 argument.")
            arg_val = _eval(node.args[0])
            if fname in _ROW_FUNCS:
                with np.errstate(divide="ignore", invalid="ignore"):
                    return _ROW_FUNCS[fname](arg_val)
            if fname in _COL_FUNCS:
                arr = np.asarray(arg_val, dtype=np.float64)
                if np.all(np.isnan(arr)):
                    raise ValidationError(f"Column passed to {fname}() has no valid numbers.")
                return _COL_FUNCS[fname](arr)
            raise ValidationError(f"Unsupported function '{fname}'.")
        raise ValidationError("Unsupported expression construct.")

    res = _eval(tree)
    out_arr = np.broadcast_to(np.asarray(res, dtype=np.float64), (max_len,))
    return ["*" if not math.isfinite(float(v)) else str(round(float(v), 10)) for v in out_arr]
