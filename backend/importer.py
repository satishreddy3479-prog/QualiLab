"""Robust multi-sheet Excel (.xlsx/.xls) and messy CSV/TSV/TXT import helpers."""

from __future__ import annotations

import csv
import datetime as dt
import io
import json
import math
import re
from pathlib import Path
from typing import Any, Mapping, Sequence

from stat_engine.core.validation import ValidationError, is_missing

_DATE_RE = re.compile(
    r"^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T ]\d{1,2}:\d{2}(?::\d{2})?)?|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})$"
)
_CURRENCY_RE = re.compile(r"^[\$\u20b9\u20ac\u00a3]\s*")


def _cell_to_str(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, float):
        if math.isnan(val) or math.isinf(val):
            return ""
        if val.is_integer():
            return str(int(val))
        return str(val)
    if isinstance(val, (dt.datetime, dt.date)) or type(val).__name__ == "Timestamp":
        if val is not None and type(val).__name__ == "NaTType":
            return ""
        if isinstance(val, dt.datetime) and val.hour == 0 and val.minute == 0 and val.second == 0:
            return val.date().isoformat()
        return val.isoformat()
    if is_missing(val):
        return ""
    return str(val)


def _try_clean_numeric_token(raw: str) -> str | None:
    """Parse human-formatted numeric tokens ($1,250.50, 45.2%, ₹500) to plain numeric strings."""
    s = raw.strip()
    if s == "" or s in {"*", "na", "NA", "n/a", "N/A", "#N/A", "NaN", "nan", "null", "NULL", "None"}:
        return ""
    pct = False
    if s.endswith("%"):
        pct = True
        s = s[:-1].strip()
    s = _CURRENCY_RE.sub("", s)
    s_no_comma = s.replace(",", "")
    try:
        num = float(s_no_comma)
    except ValueError:
        return None
    if not math.isfinite(num):
        return ""
    if pct:
        num = num / 100.0
    if num.is_integer() and "." not in s_no_comma and not pct:
        return str(int(num))
    return str(num)


def infer_column_type_from_cells(raw_vals: Sequence[Any]) -> str:
    non_empty = [v for v in raw_vals if not is_missing(v) and str(v).strip() != ""]
    if not non_empty:
        return "numeric"
    all_num = True
    all_date = True
    for val in non_empty:
        if isinstance(val, bool):
            return "text"
        if isinstance(val, (dt.datetime, dt.date)) or type(val).__name__ == "Timestamp":
            all_num = False
            continue
        s = str(val).strip()
        if not _DATE_RE.match(s):
            all_date = False
        if _try_clean_numeric_token(s) is None:
            all_num = False
        if not all_num and not all_date:
            return "text"
    if all_num:
        return "numeric"
    if all_date:
        return "date"
    return "text"


def _read_raw_grid(raw: bytes, filename: str, sheet_name: str | None = None) -> tuple[list[list[Any]], list[dict[str, Any]], str]:
    lower = (filename or "imported.csv").lower()
    if lower.endswith(".csv") or lower.endswith(".tsv") or lower.endswith(".txt"):
        sep = "\t" if lower.endswith(".tsv") else ","
        text = raw.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(text), delimiter=sep)
        grid = [row for row in reader]
        max_cols = max((len(r) for r in grid), default=0)
        sheets = [{"name": Path(filename or "Sheet1").stem or "Sheet1", "rows": len(grid), "cols": max_cols}]
        return grid, sheets, sheets[0]["name"]

    if lower.endswith(".xlsx") or lower.endswith(".xls"):
        import pandas as pd

        xl = pd.ExcelFile(io.BytesIO(raw))
        sheet_names = list(xl.sheet_names)
        if not sheet_names:
            raise ValidationError("Workbook contains no sheets.")
        target = sheet_name if (sheet_name and sheet_name in sheet_names) else sheet_names[0]
        sheets_meta: list[dict[str, Any]] = []
        grids: dict[str, list[list[Any]]] = {}
        for sname in sheet_names:
            df = pd.read_excel(xl, sheet_name=sname, header=None, keep_default_na=False)
            g = df.values.tolist()
            grids[sname] = g
            n_cols = max((len(r) for r in g), default=0)
            sheets_meta.append({"name": str(sname), "rows": len(g), "cols": n_cols})
        return grids[target], sheets_meta, str(target)

    raise ValidationError(
        "Unsupported file format. Use .csv, .tsv, .txt, .xlsx, or .xls."
    )


def parse_grid_to_columns(
    grid: list[list[Any]],
    header_row: int = 1,
    data_start_row: int = 2,
    type_overrides: Mapping[str, str] | None = None,
    max_data_rows: int | None = None,
) -> list[dict[str, Any]]:
    if not grid:
        return []
    n_cols = max((len(r) for r in grid), default=0)
    if n_cols == 0:
        return []

    hdr_idx = header_row - 1 if header_row >= 1 else -1
    if 0 <= hdr_idx < len(grid):
        raw_headers = [
            _cell_to_str(grid[hdr_idx][c] if c < len(grid[hdr_idx]) else "").strip()
            for c in range(n_cols)
        ]
    else:
        raw_headers = ["" for _ in range(n_cols)]

    start_idx = max(0, data_start_row - 1)
    if hdr_idx >= 0 and start_idx <= hdr_idx:
        start_idx = hdr_idx + 1

    data_slice = grid[start_idx:]
    if max_data_rows is not None:
        data_slice = data_slice[:max_data_rows]

    columns: list[dict[str, Any]] = []
    for c_idx in range(n_cols):
        raw_col_vals = [row[c_idx] if c_idx < len(row) else "" for row in data_slice]
        override = (type_overrides or {}).get(str(c_idx))
        col_type = override if override in ("numeric", "text", "date") else infer_column_type_from_cells(raw_col_vals)

        out_vals: list[Any] = []
        for rv in raw_col_vals:
            if col_type == "numeric":
                cleaned_str = _cell_to_str(rv)
                if cleaned_str == "":
                    out_vals.append("")
                else:
                    tok = _try_clean_numeric_token(cleaned_str)
                    if tok is None:
                        out_vals.append(cleaned_str)
                    elif tok == "":
                        out_vals.append("")
                    else:
                        try:
                            num = float(tok)
                            out_vals.append(int(num) if num.is_integer() and "." not in tok else num)
                        except ValueError:
                            out_vals.append(cleaned_str)
            else:
                out_vals.append(_cell_to_str(rv))

        col_name = raw_headers[c_idx] or f"C{c_idx + 1}"
        columns.append(
            {
                "id": f"C{c_idx + 1}",
                "name": col_name,
                "type": col_type,
                "values": out_vals,
            }
        )
    return columns


def inspect_uploaded_file(
    raw: bytes,
    filename: str,
    sheet_name: str | None = None,
    header_row: int = 1,
    data_start_row: int = 2,
    type_overrides: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    grid, sheets, active_sheet = _read_raw_grid(raw, filename, sheet_name=sheet_name)
    raw_preview = [[_cell_to_str(v) for v in row[:20]] for row in grid[:25]]
    preview_cols = parse_grid_to_columns(
        grid,
        header_row=header_row,
        data_start_row=data_start_row,
        type_overrides=type_overrides,
        max_data_rows=10,
    )
    return {
        "filename": filename,
        "sheets": sheets,
        "active_sheet": active_sheet,
        "raw_rows": raw_preview,
        "preview_columns": preview_cols,
    }


def import_uploaded_file(
    raw: bytes,
    filename: str,
    sheet_name: str | None = None,
    import_all_sheets: bool = False,
    header_row: int = 1,
    data_start_row: int = 2,
    type_overrides_json: str | None = None,
) -> dict[str, Any]:
    overrides: dict[str, str] = {}
    if type_overrides_json:
        try:
            loaded = json.loads(type_overrides_json)
            if isinstance(loaded, dict):
                overrides = {str(k): str(v) for k, v in loaded.items()}
        except ValueError:
            pass

    lower = (filename or "imported.csv").lower()
    if (lower.endswith(".xlsx") or lower.endswith(".xls")) and import_all_sheets:
        import pandas as pd

        xl = pd.ExcelFile(io.BytesIO(raw))
        worksheets = []
        for sname in xl.sheet_names:
            df = pd.read_excel(xl, sheet_name=sname, header=None, keep_default_na=False)
            cols = parse_grid_to_columns(
                df.values.tolist(),
                header_row=header_row,
                data_start_row=data_start_row,
                type_overrides=None,
            )
            worksheets.append({"worksheet_name": str(sname), "columns": cols})
        first = worksheets[0] if worksheets else {"worksheet_name": Path(filename).stem, "columns": []}
        return {
            "worksheet_name": first["worksheet_name"],
            "columns": first["columns"],
            "worksheets": worksheets,
        }

    grid, _sheets, active_sheet = _read_raw_grid(raw, filename, sheet_name=sheet_name)
    cols = parse_grid_to_columns(
        grid,
        header_row=header_row,
        data_start_row=data_start_row,
        type_overrides=overrides,
    )
    ws_name = active_sheet if lower.endswith((".xlsx", ".xls")) else Path(filename or "Worksheet").stem
    return {
        "worksheet_name": ws_name,
        "columns": cols,
        "worksheets": [{"worksheet_name": ws_name, "columns": cols}],
    }


def multi_level_sort_columns(
    columns: Sequence[Sequence[Any]],
    sort_keys: Sequence[tuple[int, bool]],
    subset_col_indices: Sequence[int] | None = None,
) -> list[list[str]]:
    if not columns:
        return []
    if not sort_keys:
        raise ValidationError("Provide at least one sort key column.")
    for col_idx, _ in sort_keys:
        if col_idx < 0 or col_idx >= len(columns):
            raise ValidationError(f"Invalid sort column index {col_idx}.")

    target_set = set(subset_col_indices) if subset_col_indices else set(range(len(columns)))
    max_len = max((len(c) for c in columns), default=0)
    if max_len == 0:
        return [list(str(v) for v in c) for c in columns]

    indices = list(range(max_len))
    # Python's Timsort is stable, so apply sort keys from least significant to most significant
    for col_idx, descending in reversed(sort_keys):
        key_col = columns[col_idx]
        non_missing = [i for i in indices if i < len(key_col) and not is_missing(key_col[i]) and str(key_col[i]).strip() != ""]
        missing = [i for i in indices if not (i < len(key_col) and not is_missing(key_col[i]) and str(key_col[i]).strip() != "")]

        def _row_val(i: int) -> tuple[int, float | str]:
            raw = str(key_col[i]).strip()
            tok = _try_clean_numeric_token(raw)
            if tok not in (None, ""):
                return (0, float(tok))
            return (1, raw.lower())

        non_missing.sort(key=_row_val, reverse=descending)
        indices = non_missing + missing

    out: list[list[str]] = []
    for c_idx, col in enumerate(columns):
        if c_idx in target_set:
            out.append([str(col[i]) if i < len(col) else "" for i in indices])
        else:
            out.append([str(col[i]) if i < len(col) else "" for i in range(max_len)])
    return out


def subset_worksheet_rows(
    columns: Sequence[Sequence[Any]],
    condition_col_index: int,
    op: str,
    target_value: str = "",
) -> list[list[str]]:
    if not columns or condition_col_index < 0 or condition_col_index >= len(columns):
        raise ValidationError("Invalid condition column index.")
    max_len = max((len(c) for c in columns), default=0)
    cond_col = columns[condition_col_index]

    kept_rows: list[int] = []
    target_num = _try_clean_numeric_token(target_value)
    target_f = float(target_num) if target_num not in (None, "") else None

    for i in range(max_len):
        raw = cond_col[i] if i < len(cond_col) else ""
        missing = is_missing(raw) or str(raw).strip() == ""
        if op == "not_missing":
            if not missing:
                kept_rows.append(i)
            continue
        if missing:
            continue
        s = str(raw).strip()
        row_num_tok = _try_clean_numeric_token(s)
        row_f = float(row_num_tok) if row_num_tok not in (None, "") else None

        if op == "gt" and row_f is not None and target_f is not None and row_f > target_f:
            kept_rows.append(i)
        elif op == "lt" and row_f is not None and target_f is not None and row_f < target_f:
            kept_rows.append(i)
        elif op == "eq":
            if row_f is not None and target_f is not None:
                if math.isclose(row_f, target_f, rel_tol=1e-9, abs_tol=1e-12):
                    kept_rows.append(i)
            elif s.lower() == target_value.strip().lower():
                kept_rows.append(i)
        elif op == "neq":
            if row_f is not None and target_f is not None:
                if not math.isclose(row_f, target_f, rel_tol=1e-9, abs_tol=1e-12):
                    kept_rows.append(i)
            elif s.lower() != target_value.strip().lower():
                kept_rows.append(i)
        elif op == "contains":
            if target_value.strip().lower() in s.lower():
                kept_rows.append(i)

    return [[str(col[i]) if i < len(col) else "" for i in kept_rows] for col in columns]


def split_worksheet_by_group(
    columns: Sequence[Sequence[Any]],
    group_col_index: int,
) -> dict[str, list[list[str]]]:
    if not columns or group_col_index < 0 or group_col_index >= len(columns):
        raise ValidationError("Invalid grouping column index.")
    max_len = max((len(c) for c in columns), default=0)
    grp_col = columns[group_col_index]
    groups: dict[str, list[int]] = {}
    for i in range(max_len):
        raw = grp_col[i] if i < len(grp_col) else ""
        if is_missing(raw) or str(raw).strip() == "":
            continue
        key = str(raw).strip()
        groups.setdefault(key, []).append(i)
    if not groups:
        raise ValidationError("Grouping column contains no non-missing values.")
    return {
        g: [[str(col[i]) if i < len(col) else "" for i in row_ids] for col in columns]
        for g, row_ids in groups.items()
    }


def _fmt_interval_rule(rule: tuple[float | None, float | None, bool, bool, str]) -> str:
    lo, hi, lo_inc, hi_inc, _ = rule
    lb = "[" if lo_inc and lo is not None else "("
    rb = "]" if hi_inc and hi is not None else ")"
    ls = "-inf" if lo is None else f"{lo:g}"
    hs = "+inf" if hi is None else f"{hi:g}"
    return f"{lb}{ls}, {hs}{rb}"


def _intervals_overlap(
    r1: tuple[float | None, float | None, bool, bool, str],
    r2: tuple[float | None, float | None, bool, bool, str],
) -> bool:
    """Return True iff two numeric intervals share at least one real number."""
    lo1, hi1, lo1_inc, hi1_inc, _ = r1
    lo2, hi2, lo2_inc, hi2_inc, _ = r2
    # Effective lower = max(lo1, lo2)
    if lo1 is None and lo2 is None:
        eff_lo, eff_lo_inc = None, False
    elif lo1 is None:
        eff_lo, eff_lo_inc = lo2, lo2_inc
    elif lo2 is None:
        eff_lo, eff_lo_inc = lo1, lo1_inc
    elif lo1 > lo2:
        eff_lo, eff_lo_inc = lo1, lo1_inc
    elif lo2 > lo1:
        eff_lo, eff_lo_inc = lo2, lo2_inc
    else:
        eff_lo, eff_lo_inc = lo1, (lo1_inc and lo2_inc)

    # Effective upper = min(hi1, hi2)
    if hi1 is None and hi2 is None:
        eff_hi, eff_hi_inc = None, False
    elif hi1 is None:
        eff_hi, eff_hi_inc = hi2, hi2_inc
    elif hi2 is None:
        eff_hi, eff_hi_inc = hi1, hi1_inc
    elif hi1 < hi2:
        eff_hi, eff_hi_inc = hi1, hi1_inc
    elif hi2 < hi1:
        eff_hi, eff_hi_inc = hi2, hi2_inc
    else:
        eff_hi, eff_hi_inc = hi1, (hi1_inc and hi2_inc)

    if eff_lo is None or eff_hi is None:
        return True
    if eff_lo < eff_hi:
        return True
    if eff_lo > eff_hi:
        return False
    return eff_lo_inc and eff_hi_inc


def recode_values_with_meta(
    values: Sequence[Any],
    mappings: Sequence[tuple[str, str]] = (),
    interval_rules: Sequence[Mapping[str, Any]] = (),
    missing_to: str | None = None,
    default_to: str | None = None,
) -> tuple[list[str], str, list[str]]:
    """Recode individual values and/or numeric interval ranges with consistent missing & mixed-text handling.

    Missing policy:
      1. Explicit non-empty mappings in `mappings` match before generic missing normalization (except blank '').
      2. Unmapped missing tokens ('*', 'NA', 'N/A', 'NaN', 'null', 'none') map to `missing_to` if provided,
         else to mappings['*'] if defined, else normalize to canonical '*' (blank '' stays '' unless missing_to is set).
    Mixed-text policy under interval rules:
      - Non-missing, unmapped non-numeric text values are mapped to `default_to` if provided, otherwise source value is preserved.
    """
    exact_map = {src.strip().lower(): dst for src, dst in mappings if src.strip() != ""}

    validated_intervals: list[tuple[float | None, float | None, bool, bool, str]] = []
    for rule in interval_rules:
        raw_lo = rule.get("lower")
        raw_hi = rule.get("upper")
        lo: float | None = float(raw_lo) if raw_lo is not None and str(raw_lo).strip() != "" else None
        hi: float | None = float(raw_hi) if raw_hi is not None and str(raw_hi).strip() != "" else None
        lo_inc = bool(rule.get("lower_inclusive", True))
        hi_inc = bool(rule.get("upper_inclusive", True))
        to_val = str(rule.get("to_val", "")).strip()
        if lo is not None and not math.isfinite(lo):
            raise ValidationError("Interval lower bound must be finite.")
        if hi is not None and not math.isfinite(hi):
            raise ValidationError("Interval upper bound must be finite.")
        if lo is None and hi is None:
            raise ValidationError("Interval rule requires at least one endpoint (lower or upper).")
        if lo is not None and hi is not None:
            if lo > hi:
                raise ValidationError(f"Interval lower bound ({lo}) cannot exceed upper bound ({hi}).")
            if lo == hi and not (lo_inc and hi_inc):
                raise ValidationError(f"Empty degenerate interval with equal endpoints ({lo}) must be inclusive on both ends.")
        if to_val == "":
            raise ValidationError("Each interval recode rule requires a non-empty target value.")
        validated_intervals.append((lo, hi, lo_inc, hi_inc, to_val))

    overlap_warnings: list[str] = []
    for i in range(len(validated_intervals)):
        for j in range(i + 1, len(validated_intervals)):
            if _intervals_overlap(validated_intervals[i], validated_intervals[j]):
                overlap_warnings.append(
                    f"Interval rule {i + 1} {_fmt_interval_rule(validated_intervals[i])} overlaps with "
                    f"rule {j + 1} {_fmt_interval_rule(validated_intervals[j])}; top-to-bottom priority applies (rule {i + 1} wins)."
                )

    has_missing_to = missing_to is not None and str(missing_to).strip() != ""
    missing_dst = str(missing_to).strip() if has_missing_to else ""
    has_default_to = default_to is not None and str(default_to).strip() != ""
    default_dst = str(default_to).strip() if has_default_to else ""

    out: list[str] = []
    for raw in values:
        s = "" if raw is None else str(raw).strip()
        if s != "" and s.lower() in exact_map:
            out.append(exact_map[s.lower()])
            continue

        if is_missing(raw):
            if has_missing_to:
                out.append(missing_dst)
            elif "*" in exact_map:
                out.append(exact_map["*"])
            else:
                out.append("" if s == "" else "*")
            continue

        matched_interval = False
        if validated_intervals:
            try:
                num = float(s)
            except ValueError:
                # Documented mixed-text policy: do not crash mid-column; apply default_to or preserve source
                out.append(default_dst if has_default_to else s)
                continue
            if not math.isfinite(num):
                out.append(missing_dst if has_missing_to else "*")
                continue
            for lo, hi, lo_inc, hi_inc, dst in validated_intervals:
                ok_lo = True if lo is None else (num >= lo if lo_inc else num > lo)
                ok_hi = True if hi is None else (num <= hi if hi_inc else num < hi)
                if ok_lo and ok_hi:
                    out.append(dst)
                    matched_interval = True
                    break

        if not matched_interval:
            out.append(default_dst if has_default_to else s)

    # Trim trailing blank padding cleanly while preserving explicit missing tokens '*'
    end = len(out)
    while end > 0 and out[end - 1] == "":
        end -= 1
    trimmed = out[:end]
    inferred = infer_column_type_from_cells(trimmed)
    return trimmed, inferred, overlap_warnings


def recode_values(
    values: Sequence[Any],
    mappings: Sequence[tuple[str, str]] = (),
    interval_rules: Sequence[Mapping[str, Any]] = (),
    missing_to: str | None = None,
    default_to: str | None = None,
) -> tuple[list[str], str]:
    """Recode individual values and/or numeric interval ranges with explicit boundary and missing handling."""
    trimmed, inferred, _warnings = recode_values_with_meta(
        values,
        mappings=mappings,
        interval_rules=interval_rules,
        missing_to=missing_to,
        default_to=default_to,
    )
    return trimmed, inferred
