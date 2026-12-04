"""Data manipulation (Stack, Unstack, Sort) and Calc (Patterned, Random, Safe AST Calculator)."""

from __future__ import annotations

import ast
import datetime as dt
import math
import operator
from typing import Any, Literal, Mapping, Sequence

import numpy as np

from stat_engine.core.validation import ValidationError, is_missing, parse_numeric_series
from stat_engine.data_calc.rng_state import get_rng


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
    rng = get_rng(seed)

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


_DATE_PARSE_FMTS = (
    "%Y-%m-%d",
    "%Y/%m/%d",
    "%Y-%m-%d %H:%M:%S",
    "%Y-%m-%d %H:%M",
    "%m/%d/%Y",
    "%d-%m-%Y",
    "%d/%m/%Y",
)


def _parse_datetime_cell(val: Any, col_label: str, row_idx: int) -> dt.datetime | None:
    if is_missing(val):
        return None
    s = str(val).strip()
    try:
        return dt.datetime.fromisoformat(s)
    except ValueError:
        pass
    for fmt in _DATE_PARSE_FMTS:
        try:
            return dt.datetime.strptime(s, fmt)
        except ValueError:
            continue
    raise ValidationError(f"Column {col_label} row {row_idx + 1} is not a valid ISO/calendar date ('{val}').")


_RESERVED_FUNC_NAMES: frozenset[str] = frozenset(
    {
        "ABS", "SQRT", "SQ", "LOG", "LN", "LOG10", "EXP", "ROUND", "CEIL", "FLOOR", "SIGN",
        "SIN", "COS", "TAN", "MEAN", "STDEV", "VAR", "SUM", "MIN", "MAX", "MEDIAN", "RANGE",
        "COUNT", "LAG", "LEAD", "DIFF", "YEAR", "MONTH", "DAY", "WEEKDAY", "HOUR", "MINUTE",
        "DATEDIFF", "DATEADD", "UPPER", "LOWER", "TRIM", "LEN", "LEFT", "RIGHT", "MID",
        "CONCAT", "REPLACE", "FIND",
    }
)


def _prepare_calc_columns(
    expr: str,
    columns: Mapping[str, Sequence[Any]],
) -> tuple[str, dict[str, Sequence[Any]]]:
    """Build case-insensitive aliases (incl. safe underscore aliases for headers with spaces)
    and rewrite Minitab `'Col Name'` / `[Col Name]` references to valid AST symbols."""
    import re

    col_lookup: dict[str, Sequence[Any]] = {}
    alias_to_placeholder: dict[str, str] = {}
    exact_header_map: dict[str, str] = {}

    for idx, (raw_k, raw_v) in enumerate(columns.items()):
        key_clean = str(raw_k).strip()
        up_key = key_clean.upper()
        if not up_key:
            continue
        col_lookup[up_key] = raw_v
        exact_header_map[up_key] = up_key
        # Register safe underscore alias for column headers containing spaces or punctuation
        safe = re.sub(r"[^A-Za-z0-9_]+", "_", key_clean).strip("_")
        if safe and (safe[0].isalpha() or safe[0] == "_"):
            safe_up = safe.upper()
            if safe_up not in col_lookup and safe_up not in _RESERVED_FUNC_NAMES:
                col_lookup[safe_up] = raw_v

    # Safely substitute [Col Header] or matching single-quoted 'Col Header' tokens outside "..." string literals
    def _rewrite_quoted_headers(raw_expr: str) -> str:
        out: list[str] = []
        i = 0
        n_s = len(raw_expr)
        while i < n_s:
            ch = raw_expr[i]
            if ch == '"':
                j = i + 1
                while j < n_s:
                    if raw_expr[j] == "\\" and j + 1 < n_s:
                        j += 2
                        continue
                    if raw_expr[j] == '"':
                        j += 1
                        break
                    j += 1
                out.append(raw_expr[i:j])
                i = j
            elif ch == "'":
                j = i + 1
                while j < n_s and raw_expr[j] != "'":
                    if raw_expr[j] == "\\" and j + 1 < n_s:
                        j += 2
                        continue
                    j += 1
                if j < n_s and raw_expr[j] == "'":
                    inner = raw_expr[i + 1 : j].strip().upper()
                    if inner in exact_header_map:
                        ph = alias_to_placeholder.get(inner)
                        if ph is None:
                            ph = f"__SS_COL_{len(alias_to_placeholder)}__"
                            alias_to_placeholder[inner] = ph
                            col_lookup[ph] = col_lookup[exact_header_map[inner]]
                        out.append(ph)
                        i = j + 1
                        continue
                out.append(raw_expr[i])
                i += 1
            elif ch == "[":
                j = raw_expr.find("]", i + 1)
                if j > i:
                    inner = raw_expr[i + 1 : j].strip().upper()
                    if inner in exact_header_map:
                        ph = alias_to_placeholder.get(inner)
                        if ph is None:
                            ph = f"__SS_COL_{len(alias_to_placeholder)}__"
                            alias_to_placeholder[inner] = ph
                            col_lookup[ph] = col_lookup[exact_header_map[inner]]
                        out.append(ph)
                        i = j + 1
                        continue
                out.append(ch)
                i += 1
            else:
                out.append(ch)
                i += 1
        return "".join(out)

    return _rewrite_quoted_headers(expr), col_lookup


def evaluate_column_expression_with_type(
    expression: str,
    columns: Mapping[str, Sequence[Any]],
) -> tuple[list[str], Literal["numeric", "text"]]:
    """Safely evaluate a Minitab-style column math, lag, date, or text expression using Python AST.

    Supports:
    - Column IDs (`C1`), underscore aliases for headers with spaces (`Cycle_Time`), and quoted `'Cycle Time'` / `[Cycle Time]`.
    - Vector expressions preserving explicit trailing empty cells inside referenced columns.
    - Pure scalar expressions without column references (evaluated as length-1 scalar output).
    """
    expr = expression.strip()
    if not expr:
        raise ValidationError("Expression cannot be empty.")

    rewritten_expr, col_lookup = _prepare_calc_columns(expr, columns)

    try:
        tree = ast.parse(rewritten_expr, mode="eval")
    except SyntaxError as exc:
        raise ValidationError(f"Invalid expression syntax: {exc.msg}") from exc

    referenced: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Name):
            up = node.id.upper()
            if up in col_lookup:
                referenced.add(up)

    if not referenced:
        # Pure scalar expression (e.g. UPPER("hello"), SQRT(16) + 2)
        max_len = 1
    else:
        max_len = max((len(col_lookup[cid]) for cid in referenced), default=0)
        if max_len == 0:
            raise ValidationError("Referenced columns contain no data.")

    raw_vecs: dict[str, list[str | None]] = {}
    for cid in referenced:
        raw_col = col_lookup[cid]
        vec: list[str | None] = []
        for i in range(max_len):
            val = raw_col[i] if i < len(raw_col) else ""
            vec.append(None if is_missing(val) else str(val).strip())
        raw_vecs[cid] = vec

    num_cache: dict[str, np.ndarray] = {}
    dt_cache: dict[str, list[dt.datetime | None]] = {}

    def _to_float_vec(key_label: str, raw_seq: Sequence[str | None]) -> np.ndarray:
        arr = np.full(max_len, np.nan, dtype=np.float64)
        for i, val in enumerate(raw_seq):
            if val is None or val == "":
                continue
            try:
                arr[i] = float(val)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Column {key_label} row {i + 1} is non-numeric ('{val}').") from exc
        return arr

    def _col_as_float(cid: str) -> np.ndarray:
        if cid not in num_cache:
            num_cache[cid] = _to_float_vec(cid, raw_vecs[cid])
        return num_cache[cid]

    def _col_as_dates(cid: str) -> list[dt.datetime | None]:
        if cid not in dt_cache:
            dt_cache[cid] = [_parse_datetime_cell(v, cid, i) for i, v in enumerate(raw_vecs[cid])]
        return dt_cache[cid]

    def _as_numeric(val: np.ndarray | float | str | list[str | None]) -> np.ndarray | float:
        if isinstance(val, (int, float, np.number, np.ndarray)):
            return val
        if isinstance(val, str):
            try:
                return float(val)
            except ValueError as exc:
                raise ValidationError(f"Expected numeric value, got string '{val}'.") from exc
        if isinstance(val, list):
            if len(val) == 2 and isinstance(val[0], str) and isinstance(val[1], list):
                return _col_as_float(val[0])
            return _to_float_vec("Expr", val)
        raise ValidationError("Expected numeric expression result.")

    def _as_text_vec(val: np.ndarray | float | str | list[str | None]) -> list[str | None]:
        if isinstance(val, str):
            return [val] * max_len
        if isinstance(val, (int, float, np.number)):
            return [None if not math.isfinite(float(val)) else str(round(float(val), 10))] * max_len
        if isinstance(val, np.ndarray):
            return [
                None if not math.isfinite(float(x)) else (str(int(x)) if float(x).is_integer() else str(round(float(x), 10)))
                for x in np.broadcast_to(val, (max_len,))
            ]
        if isinstance(val, list):
            return [None if v is None else str(v) for v in val]
        raise ValidationError("Expected text or column value.")

    def _as_date_vec(node_arg: ast.AST) -> list[dt.datetime | None]:
        if isinstance(node_arg, ast.Name) and node_arg.id.upper() in raw_vecs:
            return _col_as_dates(node_arg.id.upper())
        tv = _as_text_vec(_eval_any(node_arg))
        return [_parse_datetime_cell(v, "DateExpr", i) for i, v in enumerate(tv)]

    def _as_int_scalar(node_arg: ast.AST, fname: str, minimum: int | None = None) -> int:
        res = _eval_any(node_arg)
        if not isinstance(res, (int, float, np.number)):
            raise ValidationError(f"{fname}() requires an integer constant argument.")
        num = float(res)
        if not math.isfinite(num) or not num.is_integer():
            raise ValidationError(f"{fname}() requires an integer argument; got {res}.")
        ival = int(num)
        if minimum is not None and ival < minimum:
            raise ValidationError(f"{fname}() requires an integer >= {minimum}; got {ival}.")
        return ival

    def _eval_any(node: ast.AST) -> np.ndarray | float | str | list[str | None]:
        if isinstance(node, ast.Expression):
            return _eval_any(node.body)
        if isinstance(node, ast.Constant):
            if isinstance(node.value, bool):
                raise ValidationError("Boolean constants are not supported in expressions.")
            if isinstance(node.value, (int, float)):
                return float(node.value)
            if isinstance(node.value, str):
                return node.value
            raise ValidationError("Unsupported constant type in expression.")
        if isinstance(node, ast.Name):
            key = node.id.upper()
            if key in raw_vecs:
                return raw_vecs[key]
            raise ValidationError(f"Unknown identifier '{node.id}' in expression.")
        if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY_OPS:
            return _UNARY_OPS[type(node.op)](_as_numeric(_eval_any(node.operand)))
        if isinstance(node, ast.BinOp) and type(node.op) in _BIN_OPS:
            left = _as_numeric(_eval_any(node.left))
            right = _as_numeric(_eval_any(node.right))
            with np.errstate(divide="ignore", invalid="ignore"):
                return _BIN_OPS[type(node.op)](left, right)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            fname = node.func.id.upper()
            args = node.args

            # Lag / Lead / Diff functions
            if fname in ("LAG", "LEAD"):
                if not (1 <= len(args) <= 2):
                    raise ValidationError(f"{fname}(col, [k]) expects 1 or 2 arguments.")
                seq = _as_text_vec(_eval_any(args[0]))
                k = _as_int_scalar(args[1], fname, minimum=1) if len(args) == 2 else 1
                if fname == "LAG":
                    return ([None] * min(k, max_len)) + seq[: max(0, max_len - k)]
                return seq[min(k, max_len) :] + ([None] * min(k, max_len))

            if fname == "DIFF":
                if not (1 <= len(args) <= 2):
                    raise ValidationError("DIFF(col, [k]) expects 1 or 2 arguments.")
                arr = _as_numeric(_eval_any(args[0]))
                arr = np.broadcast_to(np.asarray(arr, dtype=np.float64), (max_len,))
                k = _as_int_scalar(args[1], fname, minimum=1) if len(args) == 2 else 1
                out = np.full(max_len, np.nan, dtype=np.float64)
                if k < max_len:
                    out[k:] = arr[k:] - arr[:-k]
                return out

            # Date / Time functions
            if fname in ("YEAR", "MONTH", "DAY", "WEEKDAY", "HOUR", "MINUTE"):
                if len(args) != 1:
                    raise ValidationError(f"{fname}(date_col) expects 1 argument.")
                dvec = _as_date_vec(args[0])
                out = np.full(max_len, np.nan, dtype=np.float64)
                for i, d in enumerate(dvec):
                    if d is None:
                        continue
                    if fname == "YEAR":
                        out[i] = float(d.year)
                    elif fname == "MONTH":
                        out[i] = float(d.month)
                    elif fname == "DAY":
                        out[i] = float(d.day)
                    elif fname == "WEEKDAY":
                        out[i] = float(d.isoweekday())
                    elif fname == "HOUR":
                        out[i] = float(d.hour)
                    else:
                        out[i] = float(d.minute)
                return out

            if fname == "DATEDIFF":
                if len(args) != 2:
                    raise ValidationError("DATEDIFF(date1, date2) expects 2 arguments.")
                d1 = _as_date_vec(args[0])
                d2 = _as_date_vec(args[1])
                out = np.full(max_len, np.nan, dtype=np.float64)
                for i, (a_dt, b_dt) in enumerate(zip(d1, d2)):
                    if a_dt is not None and b_dt is not None:
                        out[i] = (a_dt - b_dt).total_seconds() / 86400.0
                return out

            if fname == "DATEADD":
                if len(args) != 2:
                    raise ValidationError("DATEADD(date_col, days) expects 2 arguments.")
                dvec = _as_date_vec(args[0])
                days_arr = np.broadcast_to(np.asarray(_as_numeric(_eval_any(args[1])), dtype=np.float64), (max_len,))
                out_t: list[str | None] = []
                for d, delta_d in zip(dvec, days_arr):
                    if d is None or not math.isfinite(float(delta_d)):
                        out_t.append(None)
                        continue
                    shifted = d + dt.timedelta(days=float(delta_d))
                    if shifted.hour == 0 and shifted.minute == 0 and shifted.second == 0:
                        out_t.append(shifted.date().isoformat())
                    else:
                        out_t.append(shifted.isoformat(timespec="seconds"))
                return out_t

            # Text functions
            if fname in ("UPPER", "LOWER", "TRIM"):
                if len(args) != 1:
                    raise ValidationError(f"{fname}(text) expects 1 argument.")
                tv = _as_text_vec(_eval_any(args[0]))
                if fname == "UPPER":
                    return [None if v is None else v.upper() for v in tv]
                if fname == "LOWER":
                    return [None if v is None else v.lower() for v in tv]
                return [None if v is None else v.strip() for v in tv]

            if fname == "LEN":
                if len(args) != 1:
                    raise ValidationError("LEN(text) expects 1 argument.")
                tv = _as_text_vec(_eval_any(args[0]))
                return np.array([np.nan if v is None else float(len(v)) for v in tv], dtype=np.float64)

            if fname in ("LEFT", "RIGHT"):
                if len(args) != 2:
                    raise ValidationError(f"{fname}(text, n) expects 2 arguments.")
                tv = _as_text_vec(_eval_any(args[0]))
                k = _as_int_scalar(args[1], fname, minimum=0)
                if fname == "LEFT":
                    return [None if v is None else v[:k] for v in tv]
                return [None if v is None else ("" if k == 0 else v[-k:]) for v in tv]

            if fname == "MID":
                if len(args) != 3:
                    raise ValidationError("MID(text, start_pos, num_chars) expects 3 arguments.")
                tv = _as_text_vec(_eval_any(args[0]))
                start_1 = _as_int_scalar(args[1], fname, minimum=1)
                length = _as_int_scalar(args[2], fname, minimum=0)
                s_idx = start_1 - 1
                return [None if v is None else v[s_idx : s_idx + length] for v in tv]

            if fname == "CONCAT":
                if len(args) < 1:
                    raise ValidationError("CONCAT(a, b, ...) expects at least 1 argument.")
                vecs = [_as_text_vec(_eval_any(a)) for a in args]
                out_c: list[str | None] = []
                for i in range(max_len):
                    parts = [vec[i] for vec in vecs]
                    if any(pt is None for pt in parts):
                        out_c.append(None)
                    else:
                        out_c.append("".join(str(pt) for pt in parts))
                return out_c

            if fname == "REPLACE":
                if len(args) != 3:
                    raise ValidationError("REPLACE(text, old, new) expects 3 arguments.")
                tv = _as_text_vec(_eval_any(args[0]))
                old_s = _eval_any(args[1])
                new_s = _eval_any(args[2])
                if not isinstance(old_s, str) or not isinstance(new_s, str):
                    raise ValidationError("REPLACE(text, old, new) requires string literals for 'old' and 'new'.")
                return [None if v is None else v.replace(old_s, new_s) for v in tv]

            if fname == "FIND":
                if len(args) != 2:
                    raise ValidationError("FIND(find_text, within_text) expects 2 arguments.")
                sub_val = _eval_any(args[0])
                if not isinstance(sub_val, str):
                    raise ValidationError("FIND(find_text, within_text) requires string literal for 'find_text'.")
                tv = _as_text_vec(_eval_any(args[1]))
                out_f = np.full(max_len, np.nan, dtype=np.float64)
                for i, v in enumerate(tv):
                    if v is None:
                        continue
                    pos = v.find(sub_val)
                    out_f[i] = float(pos + 1) if pos >= 0 else 0.0
                return out_f

            # Numeric single-arg math / stats
            if len(args) != 1:
                raise ValidationError(f"Function '{fname}' expects 1 argument.")
            arg_val = _as_numeric(_eval_any(args[0]))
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

    res = _eval_any(tree)
    if isinstance(res, list):
        out_cells = ["*" if v is None else str(v) for v in res[:max_len]]
        # Check if all non-missing outputs are finite numeric strings
        all_num = True
        has_valid = False
        for c in out_cells:
            if c == "*":
                continue
            has_valid = True
            try:
                fv = float(c)
                if not math.isfinite(fv):
                    all_num = False
                    break
            except ValueError:
                all_num = False
                break
        col_type: Literal["numeric", "text"] = "numeric" if (has_valid and all_num) else "text"
        return out_cells, col_type

    out_arr = np.broadcast_to(np.asarray(res, dtype=np.float64), (max_len,))
    return ["*" if not math.isfinite(float(v)) else str(round(float(v), 10)) for v in out_arr], "numeric"


def evaluate_column_expression(
    expression: str,
    columns: Mapping[str, Sequence[Any]],
) -> list[str]:
    """Safely evaluate a Minitab-style column math, lag, date, or text expression using Python AST."""
    vals, _col_type = evaluate_column_expression_with_type(expression, columns)
    return vals


def transpose_columns(
    columns: Sequence[Sequence[Any]],
    col_names: Sequence[str] | None = None,
) -> dict[str, Any]:
    """Transpose rows and columns cleanly into new column arrays."""
    if not columns:
        raise ValidationError("Provide at least one column to transpose.")
    max_len = max((len(c) for c in columns), default=0)
    if max_len == 0:
        raise ValidationError("Columns have zero rows to transpose.")
    out_cols: list[list[str]] = []
    for r in range(max_len):
        row_vals = [str(col[r]) if r < len(col) and col[r] is not None else "" for col in columns]
        out_cols.append(row_vals)
    headers = [f"Row {r + 1}" for r in range(max_len)]
    if col_names:
        # Preserve original column names as a leading label column if provided
        return {"columns": [[str(n) for n in col_names], *out_cols], "names": ["Variable", *headers]}
    return {"columns": out_cols, "names": headers}


def rank_column(
    values: Sequence[Any],
    descending: bool = False,
) -> list[str]:
    """Compute Minitab-style average-tie ranks for numeric values (preserving '*' for missing)."""
    from scipy.stats import rankdata

    valid_idx: list[int] = []
    nums: list[float] = []
    for i, raw in enumerate(values):
        s = "" if raw is None else str(raw).strip()
        if not s or s in ("*", "NA", "N/A", "#N/A"):
            continue
        try:
            v = float(s)
            if math.isfinite(v):
                valid_idx.append(i)
                nums.append(-v if descending else v)
        except ValueError:
            raise ValidationError(f"Non-numeric value '{s}' at row {i + 1} cannot be ranked.")
    if not nums:
        raise ValidationError("No valid numeric values found to rank.")
    ranks = rankdata(nums, method="average")
    out = ["*" for _ in range(len(values))]
    for pos, r_val in zip(valid_idx, ranks):
        out[pos] = str(int(r_val) if float(r_val).is_integer() else round(float(r_val), 4))
    return out


def concatenate_columns(
    columns: Sequence[Sequence[Any]],
    separator: str = "",
) -> list[str]:
    """Concatenate multiple columns row-by-row with an optional separator."""
    if not columns:
        raise ValidationError("Select at least one column to concatenate.")
    max_len = max((len(c) for c in columns), default=0)
    out: list[str] = []
    for r in range(max_len):
        parts = [
            "" if r >= len(col) or col[r] is None or str(col[r]).strip() == "*" else str(col[r]).strip()
            for col in columns
        ]
        joined = separator.join(parts)
        out.append(joined)
    return out


def merge_worksheets(
    left_cols: Mapping[str, Sequence[Any]],
    right_cols: Mapping[str, Sequence[Any]],
    mode: str = "side_by_side",
    left_key: str | None = None,
    right_key: str | None = None,
) -> dict[str, list[str]]:
    """Merge two worksheets either side-by-side or by matching key values."""
    if not left_cols and not right_cols:
        raise ValidationError("Provide at least one worksheet with columns to merge.")
    if mode == "match":
        if not left_key or left_key not in left_cols or not right_key or right_key not in right_cols:
            raise ValidationError("Select valid matching key columns in both worksheets.")
        l_keys = [str(v).strip() for v in left_cols[left_key]]
        r_keys = [str(v).strip() for v in right_cols[right_key]]
        r_lookup: dict[str, int] = {}
        for idx, k in enumerate(r_keys):
            if k and k not in r_lookup:
                r_lookup[k] = idx
        merged: dict[str, list[str]] = {
            name: ["" if v is None else str(v) for v in vals] for name, vals in left_cols.items()
        }
        for r_name, r_vals in right_cols.items():
            if r_name == right_key:
                continue
            out_name = r_name if r_name not in merged else f"{r_name}_2"
            merged[out_name] = [
                "" if (k not in r_lookup or r_lookup[k] >= len(r_vals) or r_vals[r_lookup[k]] is None)
                else str(r_vals[r_lookup[k]])
                for k in l_keys
            ]
        return merged

    # Side-by-side merge
    max_len = max(
        max((len(v) for v in left_cols.values()), default=0),
        max((len(v) for v in right_cols.values()), default=0),
    )
    merged = {
        name: [("" if i >= len(vals) or vals[i] is None else str(vals[i])) for i in range(max_len)]
        for name, vals in left_cols.items()
    }
    for r_name, r_vals in right_cols.items():
        out_name = r_name if r_name not in merged else f"{r_name}_2"
        merged[out_name] = [("" if i >= len(r_vals) or r_vals[i] is None else str(r_vals[i])) for i in range(max_len)]
    return merged


def stack_worksheets(
    worksheets: Sequence[Mapping[str, Sequence[Any]]],
) -> dict[str, list[str]]:
    """Stack multiple worksheets vertically aligning by column name."""
    if not worksheets:
        raise ValidationError("Select at least one worksheet to stack.")
    all_names: list[str] = []
    for ws in worksheets:
        for name in ws.keys():
            if name not in all_names:
                all_names.append(name)
    out: dict[str, list[str]] = {name: [] for name in all_names}
    for ws in worksheets:
        n_rows = max((len(v) for v in ws.values()), default=0)
        for name in all_names:
            col = ws.get(name, [])
            for i in range(n_rows):
                out[name].append("" if i >= len(col) or col[i] is None else str(col[i]))
    return out


def extract_datetime_component(
    values: Sequence[Any],
    component: str = "year",
) -> list[str]:
    """Extract year/month/day/weekday/hour/minute from date/time strings."""
    out: list[str] = []
    comp = component.lower().strip()
    for i, raw in enumerate(values):
        s = "" if raw is None else str(raw).strip()
        if not s or s == "*":
            out.append("*")
            continue
        dt_val = _parse_datetime_cell(s, "Date/Time", i)
        if dt_val is None:
            out.append("*")
            continue
        if comp == "year":
            out.append(str(dt_val.year))
        elif comp == "month":
            out.append(str(dt_val.month))
        elif comp == "day":
            out.append(str(dt_val.day))
        elif comp == "weekday":
            out.append(dt_val.strftime("%A"))
        elif comp == "hour":
            out.append(str(dt_val.hour))
        elif comp == "minute":
            out.append(str(dt_val.minute))
        else:
            raise ValidationError(f"Unsupported Date/Time component '{component}'.")
    return out
